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
class SkyTest(unittest.TestCase):
    def test_current_weather(self):
        self.assertEqual(run('[0,1,2,3,45,48,51,61,71,80,85,86,95,99].map(code=>S.skyScene({code}))'),
                         ['sunny','sunny','cloud','cloud','cloud','cloud','rain','rain',
                          'cold','rain','cold','cold','storm','storm'])

    def test_cold_threshold(self):
        self.assertEqual(run('[69.9,70,71,null].map(temp_f=>S.skyScene({temp_f},"F"))'),
                         ['cold','sunny','sunny','sunny'])
        self.assertEqual(run('[21,21.2].map(temp_f=>S.skyScene({temp_f},"C"))'),
                         ['cold','sunny'])

    def test_cold_weather_priority(self):
        self.assertEqual(run('[0,3,61,95].map(code=>S.skyScene({code,temp_f:65,is_day:0}))'),
                         ['cold-night','cold-night','rain','storm'])
        self.assertEqual(run('[69,70].map(temp_f=>S.skyScene({code:0,temp_f,is_day:0}))'),
                         ['cold-night','night'])
        self.assertEqual(run('S.skyScene({code:3,temp_f:65,is_day:1})'), 'cold')
        self.assertEqual(run('S.skyScene(null)'), 'sunny')

    def test_now_moon_switches_at_local_sunset_and_sunrise(self):
        result = run("""(() => {
          const layer = {style:{setProperty(){}},toggleAttribute(k,v){layer[k]=v;}};
          const sky = {querySelector:()=>layer};
          const w = {sunrise:'2026-12-13T07:02',sunset:'2026-12-13T17:40'};
          return [[7,1],[7,2],[17,39],[17,40],[23,59],[0,0]].map(([h,mi])=>{
            S.lightSky(sky,w,{h,mi});
            return layer['data-night'];
          });
        })()""")
        self.assertEqual(result, [True, False, False, True, True, True])

    def test_light_follows_local_sun_and_restores_today_after_forecast(self):
        result = run("""(() => {
          const sky = {dataset:{scene:'night'}, querySelector:()=>layer};
          const layer = {style:{setProperty(k,v){layer[k]=+v;}},
                         toggleAttribute(k,v){layer[k]=v;}};
          const w = {sunrise:'2026-12-13T07:02',sunset:'2026-12-13T17:40'};
          const events = {};
          window.addEventListener = (name,fn)=>events[name]=fn;
          global.sessionStorage = {setItem(k,v){this[k]=v},getItem(k){return this[k]}};
          S.shareSky(sky,true);
          S.lightSky(sky,w,{h:7,mi:2});
          const dawn = layer['data-dawn'] && layer['--rose']>.9;
          S.lightSky(sky,w,{h:17,mi:12});
          const gold = layer['--gold'];
          S.lightSky(sky,w,{h:17,mi:59});
          const evening = layer['--violet'];
          S.lightSky(sky,w,{h:17,mi:59},true);
          const forecast = layer['data-day'] && !layer['--violet'];
          events.pagehide();
          S.shareSky(sky);
          return [dawn,gold,evening,forecast,layer['--violet'],layer['data-day']];
        })()""")
        self.assertEqual(result, [True, 1, 1, True, 1, False])

    def test_sky_round_trip(self):
        result = run('''(() => {
          const events = {}, home = '/frame/hv/', weather = home+'weather/';
          window.addEventListener = (name, fn) => events[name] = fn;
          global.sessionStorage = {setItem(k,v){this[k]=v},getItem(k){return this[k]},removeItem(k){delete this[k]}};
          global.location = {pathname:home};
          const start = S.shareSky({dataset:{}});
          S.applySky(start,{code:0});
          function roundTrip(forecast){
            events.pagehide();
            location.pathname = weather;
            const view = {dataset:{}};
            const live = S.shareSky(view,true);
            S.applySky(live,{code:0});
            if(forecast)S.applySky(view.dataset,{code:95});
            events.pagehide();
            location.pathname = home;
            const back = S.shareSky({dataset:{}});
            return [view.dataset.scene,back.scene,back.sunny===start.sunny];
          }
          return [roundTrip(false),roundTrip(true)];
        })()''')
        self.assertEqual(result, [['sunny','sunny',True],['storm','sunny',True]])

    def test_sky_survives_other_screens_until_current_weather_arrives(self):
        result = run('''(() => {
          const events = {}, saved = {};
          window.addEventListener = (name, fn) => events[name] = fn;
          global.sessionStorage = {setItem(k,v){saved[k]=v},getItem(k){return saved[k]}};
          const home = S.shareSky({dataset:{scene:'sunny',sunny:'palm'}});
          events.pagehide();
          Date.now = () => 600000 + new Date().getTime();
          const back = S.shareSky({dataset:{}});
          const initial = {...back};
          S.applySky(back,{code:0});
          const unchanged = back.sunny;
          S.applySky(back,{code:61});
          return [initial,unchanged,back];
        })()''')
        self.assertEqual(result, [{'scene':'sunny','sunny':'palm'},'palm',{'scene':'rain'}])

    def test_rain_timing(self):
        self.assertEqual(run('["rain","stop","start"].map(state=>S.skyScene({code:2,nowcast:{state,mins:15}}))'),
                         ['rain','rain','cloud'])
        self.assertEqual(run('S.skyScene({code:0,nowcast:{state:"rain"}},"F",true)'), 'sunny')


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

    def test_timeline_excludes_all_day_from_markers_and_next(self):
        now = '2026-05-14T22:00-04:00'
        end = '2026-05-15T04:00-04:00'
        events = [
            {'start': '2026-05-14T00:00-04:00', 'end': '2026-05-15T00:00-04:00',
             'title': 'Active all day', 'all_day': True},
            {'start': '2026-05-15T00:00-04:00', 'end': '2026-05-16T00:00-04:00',
             'title': 'School closed', 'all_day': True},
            {'start': '2026-05-15T09:00-04:00', 'title': 'Dentist'},
        ]
        result = run(f'S.timeline(Date.parse("{now}"),Date.parse("{end}"),{json.dumps(events)})')
        self.assertEqual(result['markers'], [])
        self.assertEqual(result['overflow'], [])
        self.assertEqual(result['next']['title'], 'Dentist')

        only_all_day = [e for e in events if e.get('all_day')]
        empty = run(f'S.timeline(Date.parse("{now}"),Date.parse("{end}"),{json.dumps(only_all_day)})')
        self.assertEqual(empty, {'markers': [], 'overflow': [], 'next': None})

    def test_timeline_six_hour_options_place_five_and_cluster_close_events(self):
        events = [
            {'start': 20, 'title': 'A'},
            {'start': 50, 'title': 'Too close'},     # gap = 30/360 = 0.083 < 0.18 -> overflow
            {'start': 90, 'title': 'B'},             # gap = 70/360 = 0.194 >= 0.18
            {'start': 160, 'title': 'C'},            # gap = 70/360 = 0.194 >= 0.18
            {'start': 230, 'title': 'D'},            # gap = 70/360 = 0.194 >= 0.18
            {'start': 300, 'title': 'E'},            # gap = 70/360 = 0.194 >= 0.18 (5th marker)
            {'start': 360, 'title': 'Sixth'},        # exceeds max=5 -> overflow
            {'start': 420, 'title': 'Later'},
        ]
        result = run(f'S.timeline(0,360,{json.dumps(events)},{{max:5,gap:0.18}})')
        self.assertEqual([m['event']['title'] for m in result['markers']], ['A', 'B', 'C', 'D', 'E'])
        self.assertEqual([e['title'] for e in result['overflow']], ['Too close', 'Sixth'])
        self.assertEqual(result['next']['title'], 'Later')

    def test_timeline_past_window_tracks_recent_and_ongoing_timed_events(self):
        opts = '{max:5,gap:0.19,pastMs:60}'
        recent_only = [
            {'start': -90, 'end': -65, 'title': 'Too old'},
            {'start': -30, 'end': -10, 'title': 'Recent finished'},
            {'start': -10, 'end': 30, 'title': 'Holiday', 'all_day': True},
        ]
        res = run(f'S.timeline(0,360,{json.dumps(recent_only)},{opts})')
        self.assertEqual(len(res['past']), 1)
        self.assertEqual(res['past'][0]['event']['title'], 'Recent finished')
        self.assertEqual(res['past'][0]['fraction'], -0.5)
        self.assertFalse(res['past'][0]['ongoing'])

        too_old_and_all_day = [
            {'start': -90, 'end': -65, 'title': 'Too old'},
            {'start': -20, 'end': 40, 'title': 'All day', 'all_day': True},
        ]
        res_empty = run(f'S.timeline(0,360,{json.dumps(too_old_and_all_day)},{opts})')
        self.assertEqual(res_empty['past'], [])

        with_ongoing = [
            {'start': -15, 'end': -5, 'title': 'More recent finished'},
            {'start': -120, 'end': 30, 'title': 'Long ongoing'},
            {'start': -5, 'end': 60, 'title': 'All day ongoing', 'all_day': True},
        ]
        res_ongoing = run(f'S.timeline(0,360,{json.dumps(with_ongoing)},{opts})')
        self.assertEqual(len(res_ongoing['past']), 1)
        self.assertEqual(res_ongoing['past'][0]['event']['title'], 'Long ongoing')
        self.assertEqual(res_ongoing['past'][0]['fraction'], -1)
        self.assertTrue(res_ongoing['past'][0]['ongoing'])

    def test_horizon_uses_symmetric_wave_with_configurable_glow(self):
        self.assertIsNone(run('S.homePoint === undefined ? null : S.homePoint'))
        svg = run('S.horizon(S.point, 22)')
        default_svg = run('S.horizon()')
        # Same symmetric path geometry as the default Solarium.point wave.
        self.assertEqual(svg.split('<path ')[1:], default_svg.split('<path ')[1:])
        for stop in ('offset="1%"', 'offset="22%"', 'offset="36%"', 'offset="46%"'):
            self.assertIn(stop, svg)
        for stop in ('offset="29%"', 'offset="50%"', 'offset="64%"', 'offset="74%"'):
            self.assertIn(stop, default_svg)

    def test_absolute_instants_across_midnight_and_fall_back(self):
        for start, middle, end in [('2026-05-14T23:30-04:00', '2026-05-15T00:00-04:00', '2026-05-15T00:30-04:00'),
                                   ('2026-11-01T01:00-04:00', '2026-11-01T01:00-05:00', '2026-11-01T02:00-05:00')]:
            self.assertEqual(run(f'S.timeline(Date.parse("{start}"),Date.parse("{end}"),'
                                 f'[{{start:"{middle}"}}]).markers[0].fraction'), .5)

    def test_horizon_weather_uses_quarters_before_hourly_and_clips_to_six_hours(self):
        w = {'hours24': [{'t': '2026-05-14T17:00', 'code': 61}, {'t': '2026-05-14T18:00', 'code': 95},
                         {'t': '2026-05-14T23:00', 'code': 80}],
             'min15': [{'t': '2026-05-14T17:15', 'mm': 0.09}, {'t': '2026-05-14T17:30', 'mm': 0.1}],
             'sunrise': '2026-05-14T06:57', 'sunset': '2026-05-14T19:50'}
        result = run(f'S.horizonWeather({json.dumps(w)},"2026-05-14T17:07")')
        self.assertEqual(result['rain'], [{'start': 0, 'end': 8, 'level': 1},
                                          {'start': 23, 'end': 53, 'level': 1},
                                          {'start': 53, 'end': 113, 'level': 3},
                                          {'start': 353, 'end': 360, 'level': 1}])
        self.assertEqual(result['sun'], {'minute': 163, 'time': '19:50', 'rise': False})

    def test_rain_density_follows_amounts_and_falls_back_to_hourly_codes(self):
        w = {'hours24': [{'t': '2026-12-15T16:00', 'code': 65},
                         {'t': '2026-12-15T17:00', 'code': 63}],
             'min15': [{'t': f'2026-12-15T16:{i*15:02}', 'mm': mm}
                       for i, mm in enumerate([0, 0.2, 1.9, 9.4])]}
        rain = run(f'S.horizonWeather({json.dumps(w)},"2026-12-15T16:00").rain')
        self.assertEqual([(r['start'], r['end'], r['level']) for r in rain],
                         [(15, 30, 1), (30, 45, 2), (45, 60, 3), (60, 120, 2)])

    def test_solar_readout_looks_beyond_track_and_switches_after_sunset(self):
        w = {'sunset': '2026-12-15T17:41', 'next_sunrise': '2026-12-16T07:04'}
        self.assertEqual(run(f'S.horizonWeather({json.dumps(w)},"2026-12-15T10:00").sun'),
                         {'minute': 461, 'time': '17:41', 'rise': False})
        self.assertEqual(run(f'S.horizonWeather({json.dumps(w)},"2026-12-15T17:42").sun'),
                         {'minute': 802, 'time': '07:04', 'rise': True})

    def test_horizon_sunrise_and_missing_forecast(self):
        self.assertEqual(run('S.horizonWeather({},"2026-05-15T06:30")'), {'rain': [], 'sun': None})
        w = {'next_sunrise': '2026-05-15T06:57', 'sunrise': '2026-05-14T06:58'}
        self.assertEqual(run(f'S.horizonWeather({json.dumps(w)},"2026-05-15T06:30").sun'),
                         {'minute': 27, 'time': '06:57', 'rise': True})

    def test_sparse_forecast_uses_home_wall_hours_across_midnight(self):
        hours = [{'t': '2026-05-15T01:00', 'temp_f': 0}, {'t': '2026-05-14T23:00', 'temp_f': 69},
                 {'t': '2026-05-15T00:00', 'temp_f': None}, {'t': '2026-05-15T05:00', 'temp_f': 64}]
        slots = run(f'S.forecast("2026-05-14T23:00", {json.dumps(hours)}, null)')
        self.assertEqual(slots['hours'], [{'slot': 2, 'hour': hours[0]}, {'slot': 6, 'hour': hours[3]}])
        self.assertIsNone(slots['rain'])
        self.assertIsNone(run('S.forecast("2026-05-14T23:00", [], {state:"start"}).rain'))
        self.assertEqual(run('S.forecast("2026-05-14T23:00", [], {state:"start",mins:35}).rain'), 35)

    def test_full_hourly_window_uses_current_hour_rain_not_daily_chance(self):
        slots = run('S.forecast("2026-05-14T00:00", [' +
                    '{"t":"2026-05-14T00:00","temp_f":60,"precip_pct":0},' +
                    '{"t":"2026-05-14T23:00","temp_f":61,"precip_pct":70},' +
                    '{"t":"2026-05-15T00:00","temp_f":60}], null)')
        self.assertEqual(slots['currentRain'], 0)
        self.assertEqual([x['slot'] for x in slots['hours']], [23])
        self.assertIsNone(run('S.forecast("2026-05-14T12:00", [], null).currentRain'))

    def test_tide_marker_uses_home_wall_time_and_skips_past_events(self):
        tides = {'enabled': True,
                 'curve': [{'t': '2026-05-14T23:00', 'ft': .4}, {'t': '2026-05-15T01:00', 'ft': .5}],
                 'events': [{'t': '2026-05-14T23:30', 'ft': .6, 'type': 'H'},
                            {'t': '2026-05-15T00:30', 'ft': -.1, 'type': 'L'}]}
        result = run('S.tide(' + json.dumps(tides) + ', "2026-05-14T23:45")')
        self.assertEqual(result['event'], tides['events'][1])
        self.assertAlmostEqual(result['x'], .75)
        self.assertEqual(result['y'], 1)
        self.assertIsNone(run('S.tide(' + json.dumps(tides) + ', "2026-05-15T01:10")'))
        self.assertIsNone(run('S.tide({enabled:false}, "2026-05-15T00:00")'))
        self.assertIsNone(run('S.tide(null, "2026-05-15T00:00")'))

    def test_dense_agenda_keeps_overlaps_and_overnight_events(self):
        events = [{'start': 10, 'end': 45}, {'start': 35}, {'start': 25}, {'start': 25}, {'start': 5, 'end': 8}]
        agenda = run('S.agenda(' + json.dumps(events) + ',20)')
        self.assertTrue(agenda['dense'])
        self.assertEqual([e['start'] for e in agenda['items']], [10, 25, 25, 35])
        self.assertTrue(run('S.agenda([{start:25},{start:25}],20).dense'))
        self.assertFalse(run('S.agenda([{start:21},{start:30}],20).dense'))
        self.assertEqual(run('S.agenda([{start:10,all_day:true}],20).items'), [{'start':10,'all_day':True}])

    def test_next_day_skips_today_and_orders_all_day_before_timed(self):
        events = [
            {'start': '2026-12-11T10:00:00-05:00', 'end': '2026-12-11T11:00:00-05:00', 'title': 'Yesterday'},
            {'start': '2026-12-12T00:00:00-05:00', 'end': '2026-12-13T00:00:00-05:00', 'title': 'Today all day', 'all_day': True},
            {'start': '2026-12-12T18:00:00-05:00', 'end': '2026-12-12T19:00:00-05:00', 'title': 'Today dinner'},
            {'start': '2026-12-14T15:30:00-05:00', 'end': '2026-12-14T16:30:00-05:00', 'title': 'Soccer'},
            {'start': '2026-12-14T09:00:00-05:00', 'end': '2026-12-14T10:00:00-05:00', 'title': 'Dentist'},
            {'start': '2026-12-14T00:00:00-05:00', 'end': '2026-12-15T00:00:00-05:00', 'title': 'School closed', 'all_day': True},
            {'start': '2026-12-16T08:00:00-05:00', 'title': 'Later week'},
        ]
        result = run(f'S.nextDay("2026-12-12",{json.dumps(events)})')
        self.assertEqual(result['offset'], 2)
        self.assertEqual((result['y'], result['mo'], result['d'], result['dow']), (2026, 12, 14, 1))
        self.assertEqual([e['title'] for e in result['items']], ['School closed', 'Dentist', 'Soccer'])

    def test_next_day_includes_multiday_all_day_continuing_tomorrow(self):
        events = [
            {'start': '2026-12-10T00:00:00-05:00', 'end': '2026-12-14T00:00:00-05:00',
             'title': 'Family trip', 'all_day': True},
            {'start': '2026-12-15T10:00:00-05:00', 'title': 'Later'},
        ]
        result = run(f'S.nextDay("2026-12-12",{json.dumps(events)})')
        self.assertEqual(result['offset'], 1)
        self.assertEqual((result['y'], result['mo'], result['d'], result['dow']), (2026, 12, 13, 0))
        self.assertEqual([e['title'] for e in result['items']], ['Family trip'])

    def test_next_day_timed_event_ending_at_midnight_does_not_spill_into_tomorrow(self):
        # Default UTC toKey
        utc_events = [
            {'start': '2026-12-12T22:00:00Z', 'end': '2026-12-13T00:00:00Z', 'title': 'Late movie'},
        ]
        self.assertIsNone(run(f'S.nextDay("2026-12-12",{json.dumps(utc_events)})'))

        # Timezone-aware dayOf mapper (UTC-5): midnight local is 05:00Z next day
        local_events = [
            {'start': '2026-12-12T22:00:00-05:00', 'end': '2026-12-13T00:00:00-05:00', 'title': 'Late movie'},
            {'start': '2026-12-15T10:00:00-05:00', 'end': '2026-12-15T11:00:00-05:00', 'title': 'Dentist'},
        ]
        day_of = 'function(v){var d=v instanceof Date?v:new Date(v);return new Date(d.getTime()-5*36e5).toISOString().slice(0,10);}'
        result = run(f'S.nextDay("2026-12-12",{json.dumps(local_events)},{day_of})')
        self.assertEqual(result['offset'], 3)
        self.assertEqual([e['title'] for e in result['items']], ['Dentist'])

    def test_next_day_returns_null_when_no_future_events_and_handles_dst(self):
        self.assertIsNone(run('S.nextDay("2026-12-12",[])'))
        self.assertIsNone(run('S.nextDay("2026-12-12",[{start:"2026-12-12T09:00:00Z"},{start:"invalid"}])'))
        # Fall-back 25h DST day (2026-11-01 -> 2026-11-02) stays offset 1
        dst_events = [{'start': '2026-11-02T09:00:00-05:00', 'title': 'Post-DST'}]
        dst = run(f'S.nextDay("2026-11-01",{json.dumps(dst_events)})')
        self.assertEqual(dst['offset'], 1)
        self.assertEqual((dst['y'], dst['mo'], dst['d'], dst['dow']), (2026, 11, 2, 1))

    def test_next_day_include_today_all_day_prioritizes_active_all_day_only(self):
        events = [
            {'start': '2026-12-12T10:00:00Z', 'title': 'Timed today'},
            {'start': '2026-12-12T00:00:00Z', 'end': '2026-12-13T00:00:00Z', 'all_day': True, 'title': 'Spirit Week'},
            {'start': '2026-12-14T10:00:00Z', 'title': 'Monday timed'},
        ]
        today = run(f'S.nextDay("2026-12-12",{json.dumps(events)},null,{{includeTodayAllDay:true}})')
        self.assertEqual(today['offset'], 0)
        self.assertEqual([e['title'] for e in today['items']], ['Spirit Week'])
        # Without an all-day event today, timed-today is still skipped in favor of Monday
        only_timed_today = [events[0], events[2]]
        future = run(f'S.nextDay("2026-12-12",{json.dumps(only_timed_today)},null,{{includeTodayAllDay:true}})')
        self.assertEqual(future['offset'], 2)
        self.assertEqual([e['title'] for e in future['items']], ['Monday timed'])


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
