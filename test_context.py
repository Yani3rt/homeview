"""Run Home's real dock logic with a small in-memory DOM and a fixed local clock."""
import json
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).parent
RUNNER = r"""
global.window = global;
require('./frame/hv/solarium.js');
require('./frame/hv/launch/context.js');
const nodes = {};
let quiet = false;
global.document = {
    getElementById(id) {
        return nodes[id] || (nodes[id] = {getAttribute(k) {return this[k];}});
    },
    body: {classList: {toggle(name, value) {quiet = value;}}}
};
const local = d => ({
    y:d.getFullYear(), mo:d.getMonth()+1, d:d.getDate(), h:d.getHours(), dow:d.getDay()
});
global.HV = {
    esc:s => s.replaceAll('&','&amp;'), calColor:() => '#abc',
    local, pad:n => String(n).padStart(2,'0'),
    hm:d => (local(d).h%12 || 12)+':'+HV.pad(d.getMinutes()),
    ampm:d => local(d).h < 12 ? 'AM' : 'PM',
    DAYS:'Sun Mon Tue Wed Thu Fri Sat'.split(' '),
    MONTHS:'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '),
    isHoliday:k => k === 'holidays',
    packHit:title => ({PE:{item:'Gym clothes'}, Closed:{item:'No school',off:true}})[title],
    SCREENS:{calendar:'/calendar/', shopping:'/shopping/', dinner:'/dinner/', meals:'/meals/'}
};
const cases = JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(({now,data,failed}) => {
    Solarium.homeContext(data,failed || {},Date.parse(now));
    return {
        today:nodes['today-events']?.hidden?'':nodes['today-events']?.innerHTML || '',
        scheduleLink:nodes['today-events']?.href, tomorrowLabel:nodes['tomorrow-label']?.hidden===false,
        quiet, label:nodes['next-day'].textContent, event:nodes['next-events'].textContent,
        link:nodes['upcoming-link'].href, more:nodes['next-more'].hidden?'':nodes['next-more'].textContent,
        action:nodes['context-link'].hidden?null:[nodes['context-title'].textContent,
            nodes['context-value'].textContent,nodes['context-link'].href]
    };
})));
"""


def render(data, *times, failed=None):
    cases = [{'now': t, 'data': data, 'failed': failed} for t in times]
    return json.loads(subprocess.check_output(
        ['node', '-e', "process.env.TZ='America/New_York';" + RUNNER],
        cwd=ROOT, input=json.dumps(cases), text=True))


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class HomeContextTest(unittest.TestCase):
    def test_home_schedule_switches_at_local_dayparts(self):
        data = {'frame': {'calendar_events': [
            {'title': 'Tomorrow', 'start': '2026-12-15T05:00:00Z'},
            {'title': 'Coffee & tea', 'start': '2026-12-14T13:00:00Z', 'end': '2026-12-14T14:00:00Z'},
            {'title': 'Overnight', 'start': '2026-12-13T23:00:00-05:00', 'end': '2026-12-14T06:00:00Z'},
            {'title': 'Yesterday', 'start': '2026-12-13', 'end': '2026-12-14', 'all_day': True},
            {'title': 'Holiday', 'cal': 'holidays', 'start': '2026-12-14', 'all_day': True},
        ]}}
        early, morning, late, afternoon, evening, night, empty = render(
            data, '2026-12-14T04:59', '2026-12-14T05:00', '2026-12-14T14:59',
            '2026-12-14T15:00', '2026-12-14T22:59', '2026-12-14T23:00', '2026-12-15T15:00')
        self.assertEqual(early['today'], '')
        self.assertEqual(morning['scheduleLink'], '/calendar/?open=0')
        self.assertFalse(morning['tomorrowLabel'])
        html = late['today']
        self.assertEqual(morning['today'], html)
        self.assertLess(html.index('Holiday'), html.index('Overnight'))
        self.assertLess(html.index('Overnight'), html.index('Coffee &amp; tea'))
        self.assertIn('8:00 AM', html)
        self.assertNotIn('Yesterday', html)
        self.assertNotIn('Tomorrow', html)
        self.assertEqual(afternoon['scheduleLink'], '/calendar/?open=1')
        self.assertTrue(afternoon['tomorrowLabel'])
        self.assertIn('Tomorrow', afternoon['today'])
        self.assertNotIn('Coffee', afternoon['today'])
        self.assertEqual(afternoon['today'], evening['today'])
        self.assertEqual(night['today'], '')
        self.assertFalse(night['tomorrowLabel'])
        self.assertEqual(empty['today'], '')

    def test_dayparts_and_midnight(self):
        data = {'frame': {'calendar_events': [
            {'title': 'PE', 'start': '2026-12-14', 'all_day': True},
            {'title': 'Practice', 'start': '2026-12-14T15:00:00-05:00'},
            {'title': 'Dinner out', 'start': '2026-12-14T19:00:00-05:00'},
            {'title': 'Spirit Week', 'start': '2026-12-15T00:00:00-05:00', 'all_day': True},
            {'title': 'Appointment', 'start': '2026-12-15T08:00:00-05:00'},
        ]}, 'shop': {'left': 1, 'items': [{'name': 'Eggs', 'checked': True}, {'name': 'Milk', 'qty': 2}]},
            'plan': {'tonight': {'name': 'Fish tacos'}}}
        am, pm, eve, night, early, next_am = render(
            data, '2026-12-14T06:00', '2026-12-14T12:00', '2026-12-14T17:00',
            '2026-12-14T21:00', '2026-12-15T00:00', '2026-12-15T06:00')
        self.assertEqual(am['action'], ['School', 'Gym clothes', '/calendar/?open=0'])
        self.assertEqual(pm['event'], '3:00 PM Practice')
        self.assertEqual(pm['action'], ['Shopping · 1', 'Milk (2)', '/shopping/'])
        self.assertEqual(eve['action'], ['Dinner', 'Fish tacos', '/dinner/'])
        self.assertEqual(eve['event'], '8:00 AM Appointment')
        self.assertEqual(eve['more'], '+1')
        self.assertEqual(eve['link'], '/calendar/?open=1')
        for sample in [night, early]:
            self.assertTrue(sample['quiet'])
            self.assertIsNone(sample['action'])
            self.assertEqual(sample['event'], eve['event'])
            self.assertEqual(sample['more'], '')
        self.assertEqual(night['label'], 'Tomorrow')
        self.assertEqual(early['label'], 'Today')
        self.assertEqual(early['link'], '/calendar/?open=0')
        self.assertFalse(next_am['quiet'])
        self.assertEqual(next_am['action'], pm['action'])

    def test_school_closure_and_exclusive_ends(self):
        data = {'frame': {'calendar_events': [
            {'title': 'Holiday', 'cal': 'holidays', 'start': '2026-12-14T09:00:00-05:00'},
            {'title': 'PE', 'start': '2026-12-14T00:00:00-05:00', 'all_day': True},
            {'title': 'Closed', 'start': '2026-12-13T00:00:00-05:00',
             'end': '2026-12-15T00:00:00-05:00', 'all_day': True},
            {'title': 'Old event', 'start': '2026-12-14T07:00:00-05:00'},
        ]}, 'plan': {}}
        am, eve = render(data, '2026-12-14T08:00', '2026-12-14T18:00')
        self.assertEqual(am['action'][1], 'No school')
        self.assertEqual(am['more'], '+1')
        self.assertEqual(eve['event'], 'Nothing planned')
        self.assertEqual(eve['action'], ['Dinner', 'Plan dinner', '/meals/'])

    def test_utc_instants_are_grouped_in_home_timezone(self):
        data = {'frame': {'calendar_events': [
            {'title': 'Before bed', 'start': '2026-12-15T02:12:00Z'},
            {'title': 'Morning', 'start': '2026-12-15T13:00:00Z'},
        ]}}
        night, = render(data, '2026-12-14T21:00')
        self.assertEqual(night['event'], '8:00 AM Morning')
        self.assertEqual(night['label'], 'Tomorrow')

    def test_unavailable_sources(self):
        missing, = render({}, '2026-12-14T12:00', failed={'frame': True, 'shop': True})
        self.assertEqual(missing['event'], 'Unavailable')
        self.assertEqual(missing['action'][1], 'Unavailable')
