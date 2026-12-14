"""Exercise the Home cat's schedule and touch play without waiting through naps."""
from pathlib import Path
import shutil
import subprocess
import unittest

# A fake page: one timer, one animation frame, and a cat whose box follows its transform.
HARNESS = r"""
const assert = require('node:assert/strict');
const W = 1000, GROUND = 700, H = 60;
const handlers = {};
const art = {addEventListener(n, fn){handlers[n] = fn;}, setPointerCapture(){}};
const cat = {
    dataset: {}, hidden: false, offsetHeight: H,
    style: {setProperty(k, v){this[k] = v;}},
    querySelector: () => art,
    parentNode: {getBoundingClientRect: () => ({left: 0, bottom: GROUND, height: GROUND, width: W})},
    getBoundingClientRect(){
        const [x, y] = where();
        return {left: x / 100 * W, bottom: GROUND - y};
    },
};
function where(){
    const m = /translate\(([-\d.e]+)vw,([-\d.e]+)px\)/.exec(cat.style.transform);
    return [parseFloat(m[1]), -parseFloat(m[2]) || 0];
}
const turn = () => parseFloat(cat.style['--turn']);
global.window = {innerWidth: W};
const bug = {dataset: {}, style: {}};
const lit = () => 'lit' in bug.dataset;
const bugAt = () => parseFloat(/translate\(([-\d.e]+)vw/.exec(bug.style.transform)[1]);
global.document = {getElementById: id => id === 'ink-firefly' ? bug : cat,
    addEventListener(n, fn){this.change = fn;}};
let clock = 0;
global.performance = {now: () => clock};
let timer, frame, seed = 42;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
global.setTimeout = (fn, ms) => {
    assert.ok(!timer && ms > 0);
    timer = fn;
    return fn;
};
global.clearTimeout = fn => {if(fn === timer) timer = null;};
global.requestAnimationFrame = fn => (frame = fn);
global.cancelAnimationFrame = fn => {if(fn === frame) frame = null;};
function step(){
    const fn = timer;
    timer = null;
    fn();
    return cat.dataset.pose;
}
function tick(){
    const fn = frame;
    frame = null;
    clock += 16;
    fn(clock);
}
function pointer(type, x, y){
    handlers[type]({type, pointerId: 1, button: 0, clientX: x, clientY: y,
        preventDefault(){}, stopPropagation(){}});
}
// Finger on the cat's middle.
function grab(){
    const [x, y] = where();
    const at = [x / 100 * W, GROUND - y - H / 2];
    pointer('pointerdown', ...at);
    return at;
}
require('./frame/hv/launch/cat.js');
"""


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class CatTest(unittest.TestCase):
    def run_node(self, script):
        subprocess.run(['node', '-e', HARNESS + script], check=True, cwd=Path(__file__).parent)

    def test_roaming_and_rest(self):
        self.run_node(r"""
const seen = new Set(), counts = {};
let last;
for(let i = 0; i < 600; i++){
    let pose = step();
    if(pose === 'tilt' && lit()){
        chase();
        pose = 'chase';
    }
    else if(pose === 'crouch'){
        assert.equal(step(), 'jump');  // a pounce ends in a leap
        pose = 'pounce';
    }
    assert.notEqual(pose, last);
    seen.add(pose);
    last = pose;
    const [x, y] = where();
    assert.ok(x >= 10 && x <= 86 && y === 0);
    if(pose === 'jump' || pose === 'pounce') assert.equal(cat.style.transitionDelay, '110ms');
    else if(pose === 'walk' || pose === 'run') assert.equal(cat.style.transitionDelay, '0ms');
    counts[pose] = (counts[pose] || 0) + 1;
    if(pose !== 'chase') assert.equal(step(), 'sit');
}
assert.ok(counts.walk > counts.run);
assert.deepEqual(seen, new Set(['walk', 'run', 'jump', 'play', 'purr', 'sleep',
    'stretch', 'groom', 'yawn', 'pounce', 'tilt', 'chase']));
assert.ok(counts.chase >= 10);

// One chase, start to finish: tilt at the firefly, then crouch, pounce and dash after it
// along the dock, until it drifts up out of reach. Always just ahead, never behind.
function chase(){
    const d = bugAt() > where()[0] ? 1 : -1;
    let pose, rounds = 0;
    while((pose = step()) === 'crouch'){
        rounds++;
        assert.ok(lit());
        assert.ok((bugAt() - where()[0]) * d > 0);
        const before = bugAt();
        assert.equal(step(), 'jump');
        assert.equal(bug.style.transitionDelay, '330ms,0ms');  // slips away at the top of the leap
        assert.ok((bugAt() - before) * d > 0);
        assert.ok(['run', 'walk'].includes(step()));
        assert.ok((bugAt() - where()[0]) * d > 0);
        const [x, y] = where();
        assert.ok(x >= 10 && x <= 86 && y === 0);
    }
    assert.ok(rounds <= 4);
    assert.equal(pose, 'tilt');  // watches it drift off
    assert.ok(!lit());
    assert.equal(step(), 'sit');
}
""")

    def test_thrown_cat_lands_on_its_paws(self):
        self.run_node(r"""
for(const fling of [[40, -30], [-55, -10], [70, 20], [0, 0]]){
    let [fx, fy] = grab();
    for(let i = 0; i < 25; i++){  // up and across, swinging
        clock += 16;
        pointer('pointermove', fx += 6, fy -= 14);
        if(frame) tick();
    }
    assert.equal(cat.dataset.pose, 'held');
    assert.ok(where()[1] >= H * .35);  // dangling feet stay off the dock
    assert.notEqual(turn(), 0);        // it swings behind the finger
    for(let i = 0; i < 4; i++){clock += 16; pointer('pointermove', fx += fling[0], fy += fling[1]);}
    pointer('pointerup', fx, fy);
    assert.equal(cat.dataset.pose, 'fall');
    let previous, frames = 0;
    while(cat.dataset.pose === 'fall'){
        previous = turn();
        tick();
        const [x, y] = where();
        assert.ok(y >= 0 && x >= 4 && x <= 96);
        assert.ok(++frames < 500);
    }
    const tilt = ((previous % 360) + 540) % 360 - 180;
    assert.ok(Math.abs(tilt) < 5, 'upright before touchdown, was ' + tilt);
    assert.equal(cat.dataset.pose, 'land');
    assert.deepEqual([where()[1], turn()], [0, 0]);
    assert.equal(frame, null);
    assert.ok(['shake', 'groom', 'tilt'].includes(step()));
    // From the edge it strolls back home; otherwise it settles.
    const pose = step();
    assert.ok(pose === 'sit' || pose === 'walk');
    if(pose === 'walk') assert.equal(step(), 'sit');
    const [x] = where();
    assert.ok(x >= 10 && x <= 86);
}
""")

    def test_grabbing_mid_chase_scares_off_the_firefly(self):
        self.run_node(r"""
while(!(step() === 'crouch' && lit()));
const at = bug.style.transform;
grab();
assert.ok(!lit());
assert.equal(bug.style.transform, at);  // fades in place
assert.equal(bug.style.transitionDuration, '0ms,400ms');
""")

    def test_boop_pet_and_wake(self):
        self.run_node(r"""
const boops = new Set();
for(let i = 0; i < 12; i++){
    const at = grab();
    pointer('pointerup', ...at);
    boops.add(cat.dataset.pose);
    assert.equal(step(), 'sit');
}
assert.deepEqual(boops, new Set(['love', 'startle', 'tilt']));

let at = grab();
assert.equal(step(), 'pet');           // held still
pointer('pointermove', at[0] + 12, at[1]);
assert.equal(cat.dataset.pose, 'pet');  // a little wander keeps petting
pointer('pointerup', ...at);
assert.equal(cat.dataset.pose, 'love');

while(step() !== 'sleep');
at = grab();
assert.equal(cat.dataset.pose, 'sleep');
pointer('pointerup', ...at);
assert.equal(cat.dataset.pose, 'yawn');
assert.equal(step(), 'stretch');
assert.equal(step(), 'sit');
""")

    def test_hidden_page_rests(self):
        self.run_node(r"""
step();
document.hidden = true;
document.change();
assert.equal(cat.hidden, true);
assert.equal(cat.dataset.pose, 'sleep');
assert.equal(timer, null);
document.hidden = false;
document.change();
assert.equal(cat.hidden, false);
assert.equal(cat.dataset.pose, 'sit');
assert.ok(timer);
""")

    def test_plays_through_reduced_motion(self):
        # Reduced motion is set on the frames for speed; the cat is cheap enough to stay lively.
        root = Path(__file__).parent / 'frame/hv'
        self.assertNotIn('matchMedia', (root / 'launch/cat.js').read_text())
        self.assertNotIn('prefers-reduced-motion', (root / 'launch/cat.css').read_text())
        for rule in (root / 'hv.css').read_text().split('@media')[1:]:
            if rule.lstrip().startswith('(prefers-reduced-motion:reduce)'):
                self.assertIn(':not(#ink-cat,#ink-cat *)', rule.split('}')[0])


if __name__ == '__main__':
    unittest.main()
