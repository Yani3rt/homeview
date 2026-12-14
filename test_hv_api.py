"""hv_api: timers and remote commands, against a temp data folder (no server, no devices)."""
import io, json, re, tempfile, time, unittest
from pathlib import Path
from unittest import mock
import hv_api as HV
from testutil import temp_config


class FakeHandler:
    def __init__(self, body=b'', headers=None):
        self.rfile = io.BytesIO(body); self.headers = headers or {}; self.out = None; self.code = None; self.err = None
    def _json(self, obj, code=200): self.out, self.code = obj, code
    def send_error(self, code): self.err = code


class HVTest(unittest.TestCase):
    def setUp(self):
        self.cm = temp_config(); self.dir = self.cm.__enter__()
    def tearDown(self): self.cm.__exit__(None, None, None)

    def post(self, route, obj, origin='http://frame:8806', host='frame:8806'):
        b = json.dumps(obj).encode()
        h = FakeHandler(b, {'Content-Length': str(len(b)), 'Origin': origin, 'Host': host})
        self.assertTrue(HV.dispatch_post(h, route)); return h

    def test_timer_start_and_cancel(self):
        h = self.post('/api/hv/timer', {'action': 'start', 'label': 'Soup', 'seconds': 900})
        t = h.out['timer']; self.assertAlmostEqual(t['ends'] - time.time(), 900, delta=2)
        self.assertEqual([x['label'] for x in HV.state_doc()['timers']], ['Soup'])
        self.post('/api/hv/timer', {'action': 'cancel', 'id': t['id']})
        self.assertEqual(HV.state_doc()['timers'], [])

    def test_timer_limits(self):
        self.assertEqual(self.post('/api/hv/timer', {'action': 'start', 'seconds': 2}).code, 400)
        for _ in range(HV.MAX_TIMERS):
            self.post('/api/hv/timer', {'action': 'start', 'seconds': 60})
        self.assertEqual(self.post('/api/hv/timer', {'action': 'start', 'seconds': 60}).code, 400)

    def test_finished_timer_kept_one_minute(self):
        HV._save({'timers': [{'id': 'a', 'label': 'x', 'total': 5, 'ends': time.time() - 30},
                             {'id': 'b', 'label': 'y', 'total': 5, 'ends': time.time() - 90}], 'command': None, 'seq': 0})
        self.assertEqual([t['id'] for t in HV.state_doc()['timers']], ['a'])

    def change(self, action, timer):
        return self.post('/api/hv/timer', {'action': action, 'id': timer['id']})

    @mock.patch('hv_api.time.time')
    def test_pause_survives_reload_and_extends_before_and_after_resume(self, clock):
        clock.return_value = 1000
        t = HV.start_timer('Pasta', 720)['timer']
        clock.return_value = 1226.25
        frozen = self.change('pause', t).out['timer']
        self.assertIsNone(frozen['ends'])
        self.assertEqual(frozen['remaining'], 493.75)
        clock.return_value = 9000
        self.assertEqual(HV.state_doc()['timers'], [frozen])
        self.assertEqual(json.loads(HV._state_file().read_text())['timers'], [frozen])
        more = self.change('extend', t).out['timer']
        self.assertEqual((more['ends'], more['remaining'], more['total']), (None, 553.75, 780))
        resumed = self.change('resume', t).out['timer']
        self.assertNotIn('remaining', resumed)
        self.assertEqual(resumed['ends'], 9553.75)
        clock.return_value += 8
        more = self.change('extend', t).out['timer']
        self.assertEqual((more['ends'], more['total']), (9613.75, 840))
        clock.return_value = 9673.74
        self.assertEqual(HV.state_doc()['timers'], [more])
        clock.return_value = 9673.75
        self.assertEqual(HV.state_doc()['timers'], [])

    @mock.patch('hv_api.time.time')
    def test_invalid_transitions_do_not_write(self, clock):
        clock.return_value = 100
        t = HV.start_timer('Eggs', 60)['timer']
        def reject(action, timer=t):
            before = HV._state_file().read_bytes()
            self.assertEqual(self.change(action, timer).code, 400)
            self.assertEqual(HV._state_file().read_bytes(), before)
        reject('resume')
        for action in ('pause', 'extend', 'resume', 'cancel'):
            reject(action, {'id': 'missing'})
            self.assertEqual(self.post('/api/hv/timer', {'action': action}).code, 400)
        self.assertEqual(self.change('pause', t).code, 200)
        reject('pause')
        self.assertEqual(self.change('resume', t).code, 200)
        clock.return_value = 160
        for action in ('pause', 'extend', 'resume'):
            reject(action)
        self.assertEqual(self.change('cancel', t).out['removed'], 1)
        self.assertEqual(HV.state_doc()['timers'], [])

    def test_paused_timers_use_slots_and_obey_six_hour_limit(self):
        t = HV.start_timer('Slow cook', 6*3600-60)['timer']
        self.assertEqual(self.change('extend', t).out['timer']['total'], 6*3600)
        self.assertEqual(self.change('extend', t).code, 400)
        self.change('pause', t)
        frozen = HV.state_doc()['timers'][0]
        self.assertEqual(self.change('extend', t).code, 400)
        self.assertEqual(HV.state_doc()['timers'], [frozen])
        for _ in range(HV.MAX_TIMERS-1):
            self.change('pause', HV.start_timer('Other', 90)['timer'])
        with self.assertRaises(ValueError):
            HV.start_timer('One too many', 60)
        self.assertEqual(self.change('cancel', t).out['removed'], 1)
        HV.start_timer('Replacement', 60)
        self.assertEqual(len(HV.state_doc()['timers']), HV.MAX_TIMERS)

    def test_command_rejects_unknown_screen(self):
        self.assertEqual(self.post('/api/hv/command', {'action': 'open', 'screen': 'settings'}).code, 400)
        c1 = self.post('/api/hv/command', {'action': 'open', 'screen': 'dinner'}).out['command']
        c2 = self.post('/api/hv/command', {'action': 'open', 'screen': 'standby'}).out['command']
        self.assertEqual(c2['seq'], c1['seq'] + 1)

    def test_command_opens_home(self):
        self.assertEqual(self.post('/api/hv/command', {'action': 'open', 'screen': 'home'}).out['command']['screen'], 'home')

    def test_every_command_screen_has_a_frame_page(self):
        js = (Path(__file__).parent / 'frame/hv/hv.js').read_text()
        pages = dict(re.findall(r"(\w+):'(/frame/hv/[^']*)'", re.search(r'HV\.SCREENS=\{(.*?)\};', js, re.S).group(1)))
        for screen in HV.SCREENS:
            self.assertIn(screen, pages)
        self.assertEqual(pages['home'], '/frame/hv/')

    def test_browser_write_needs_same_origin(self):
        self.assertEqual(self.post('/api/hv/command', {'action': 'open', 'screen': 'dinner'}, origin='http://evil').code, 403)

    def test_alexa_routes_are_gone(self):
        self.assertFalse(HV.dispatch_post(FakeHandler(b'{}', {'Content-Length': '2'}), '/api/hv/alexa/pasta-timer'))
        self.assertFalse(HV.dispatch_get(FakeHandler(), '/api/hv/alexa/pasta-timer'))

    def test_state_lives_in_the_data_dir(self):
        self.post('/api/hv/timer', {'action': 'start', 'label': 'Tea', 'seconds': 240})
        self.assertTrue((self.dir / 'data' / 'hv_state.json').exists())

    def test_wallpapers_list_and_serve(self):
        W = self.dir / 'walls'; W.mkdir()
        (W / 'Amber-Glow.jpg').write_bytes(b'jpg'); (W / 'notes.txt').write_text('x'); (W / '.hidden.png').write_bytes(b'p')
        self.assertEqual([w['id'] for w in HV.wallpapers_doc()['wallpapers']], ['Amber-Glow.jpg'])
        self.assertEqual(HV.wallpapers_doc()['wallpapers'][0]['name'], 'Amber Glow')
        sent = []
        class H(FakeHandler):
            def send_response(self, c): sent.append(c)
            def send_header(self, *a): pass
            def end_headers(self): pass
        h = H(); h.wfile = io.BytesIO()
        self.assertTrue(HV.dispatch_get(h, '/frame/hv/wallpapers/Amber-Glow.jpg')); self.assertEqual(sent, [200])
        self.assertFalse(HV.dispatch_get(FakeHandler(), '/frame/hv/wallpapers/../hv_api.py'))
        self.assertFalse(HV.dispatch_get(FakeHandler(), '/frame/hv/wallpapers/notes.txt'))

    def test_other_routes_not_claimed(self):
        self.assertFalse(HV.dispatch_post(FakeHandler(), '/api/frame/light'))
        self.assertFalse(HV.dispatch_get(FakeHandler(), '/api/frame'))


if __name__ == '__main__':
    unittest.main()
