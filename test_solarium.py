"""Horizon geometry and ordering, using the same Node runner pattern as test_sched."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / 'frame/hv/solarium.js'


def run(expression):
    js = ('global.window={};require(' + json.dumps(str(SCRIPT)) +
          ');var S=window.Solarium;console.log(JSON.stringify(' + expression + '));')
    return json.loads(subprocess.run(['node', '-e', js], check=True, capture_output=True, text=True).stdout)


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class HorizonTest(unittest.TestCase):
    def test_symmetric_arc_with_level_ends(self):
        points = run('[0, .25, .5, .75, 1].map(S.point)')
        self.assertEqual([p['x'] for p in points], [0, .25, .5, .75, 1])
        self.assertEqual([round(p['y'], 3) for p in points], [1, .5, 0, .5, 1])

    def test_timeline_filters_and_orders_without_losing_overflow(self):
        events = [{'start': 60, 'title': 'Last'}, {'start': -1}, {'start': 15, 'title': 'A' * 200},
                  {'start': 15, 'title': 'Same'}, {'start': 20}, {'start': 70}, {'start': 'invalid'},
                  {'start': 40, 'all_day': True}, {'start': 35}]
        result = run('S.timeline(0,60,' + json.dumps(events) + ')')
        self.assertEqual([m['fraction'] for m in result['markers']], [.25, 35/60, 1])
        self.assertEqual(result['markers'][0]['event']['title'], 'A' * 200)
        self.assertEqual([e['start'] for e in result['overflow']], [15, 20])
        self.assertEqual(result['next']['start'], 70)

    def test_empty_window_and_empty_agenda(self):
        self.assertEqual(run('S.timeline(0,60,[])'), {'markers': [], 'overflow': [], 'next': None})
        self.assertEqual(run('S.timeline(0,60,[{start:61}]).next.start'), 61)

    def test_absolute_instants_across_midnight_and_fall_back(self):
        for start, middle, end in [('2026-05-14T23:30-04:00', '2026-05-15T00:00-04:00', '2026-05-15T00:30-04:00'),
                                   ('2026-11-01T01:00-04:00', '2026-11-01T01:00-05:00', '2026-11-01T02:00-05:00')]:
            self.assertEqual(run(f'S.timeline(Date.parse("{start}"),Date.parse("{end}"),'
                                 f'[{{start:"{middle}"}}]).markers[0].fraction'), .5)

    def test_sparse_forecast_uses_home_wall_hours_across_midnight(self):
        hours = [{'t': '2026-05-15T01:00', 'temp_f': 0}, {'t': '2026-05-14T23:00', 'temp_f': 69},
                 {'t': '2026-05-15T00:00', 'temp_f': None}, {'t': '2026-05-15T05:00', 'temp_f': 64}]
        slots = run(f'S.forecast("2026-05-14T23:00", {json.dumps(hours)}, null)')
        self.assertEqual(slots['hours'], [{'slot': 2, 'hour': hours[0]}])
        self.assertIsNone(slots['rain'])
        self.assertIsNone(run('S.forecast("2026-05-14T23:00", [], {state:"start"}).rain'))
        self.assertEqual(run('S.forecast("2026-05-14T23:00", [], {state:"start",mins:35}).rain'), 35)

    def test_dense_agenda_keeps_overlaps_and_overnight_events(self):
        events = [{'start': 10, 'end': 45}, {'start': 35}, {'start': 25}, {'start': 25}, {'start': 5, 'end': 8}]
        agenda = run('S.agenda(' + json.dumps(events) + ',20)')
        self.assertTrue(agenda['dense'])
        self.assertEqual([e['start'] for e in agenda['items']], [10, 25, 25, 35])
        self.assertTrue(run('S.agenda([{start:25},{start:25}],20).dense'))
        self.assertFalse(run('S.agenda([{start:21},{start:30}],20).dense'))
        self.assertEqual(run('S.agenda([{start:10,all_day:true}],20).items'), [{'start':10,'all_day':True}])


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class SharedTimerTest(unittest.TestCase):
    def read(self, timers, server_now=100, local_now=100):
        # Run the real shared WebView helpers without starting polls or idle timers.
        js = """
            global.window=global;
            global.location={search:''};
            if (!global.navigator) global.navigator={userAgent:''};
            global.document={addEventListener:function(){}};
            global.setInterval=function(){};
            global.HVJson=function(){return new Promise(function(){});};
            require(%s);
            HV.state={timers:%s,now:%s};
            HV.now=function(){return new Date(%s*1000);};
            console.log(JSON.stringify(HV.timers().map(function(t){
                var info=HV.timerInfo(t);
                return [t.id,info.left,info.paused,info.done];
            })));
        """ % (json.dumps(str(SCRIPT.with_name('hv.js'))), json.dumps(timers), server_now, local_now)
        result = subprocess.run(['node', '-e', js], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_deadlines_first_and_paused_last(self):
        timers = [{'id':'a', 'ends':None, 'remaining':3.5}, {'id':'b', 'ends':120},
                  {'id':'c', 'ends':99}, {'id':'d', 'ends':105}]
        self.assertEqual(self.read(timers), [['c',0,False,True], ['d',5,False,False],
                                             ['b',20,False,False], ['a',3.5,True,False]])

    def test_no_false_alarm_between_polls(self):
        # The timer may have been paused or extended on another frame after this poll.
        self.assertEqual(self.read([{'id':'a', 'ends':101}], local_now=102), [['a',0,False,False]])
        self.assertEqual(self.read([{'id':'a', 'ends':None, 'remaining':0.2}], 500, 502),
                         [['a',0.2,True,False]])


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class FrameSettingsTest(unittest.TestCase):
    def test_idle_and_standby_share_validated_per_frame_preferences(self):
        js = """
            global.window=global;
            global.location={search:''};
            if (!global.navigator) global.navigator={userAgent:''};
            global.document={addEventListener:function(){}};
            global.setInterval=function(){};
            global.HVJson=function(){return new Promise(function(){});};
            let saved={mode:'photos',minutes:5,slide:15,face:120,shade:70,tall:'pair'};
            global.localStorage={getItem:k=>k==='hv-idle'?JSON.stringify(saved):null,
                                 setItem:(k,v)=>{if(k==='hv-idle')saved=JSON.parse(v);}};
            require(%s);
            const initial=HV.idleCfg;
            const before=JSON.stringify(initial);
            HV.saveIdle({mode:'off',minutes:7,shade:60,face:42,tall:'stretch'});
            console.log(JSON.stringify([JSON.parse(before),saved,HV.idleCfg]));
        """ % json.dumps(str(SCRIPT.with_name('hv.js')))
        old, saved, active = json.loads(subprocess.check_output(['node', '-e', js], text=True))
        self.assertEqual(old, dict(mode='photos', minutes=5, slide=15, face=120, shade=0, tall='pair'))
        self.assertEqual(saved, dict(mode='off', minutes=3, slide=15, face=30, shade=60, tall='both'))
        self.assertEqual(active, saved)

    def test_next_sunrise_uses_home_time_and_ignores_missing_or_past_values(self):
        weather = "{sunrise:'2026-05-14T06:38',next_sunrise:'2026-05-15T06:37'}"
        self.assertEqual(run("S.nextSunrise(" + weather + ",'2026-05-14T22:42')"), '2026-05-15T06:37')
        self.assertEqual(run("S.nextSunrise(" + weather + ",'2026-05-14T06:37')"), '2026-05-14T06:38')
        self.assertIsNone(run("S.nextSunrise(" + weather + ",'2026-05-15T06:37')"))
        self.assertIsNone(run("S.nextSunrise({},'2026-05-15T04:30')"))
