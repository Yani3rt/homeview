"""Exercise the Home visitor schedule without waiting for real idle intervals."""
from pathlib import Path
import shutil
import subprocess
import unittest


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class VisitorTest(unittest.TestCase):
    def test_arrivals(self):
        subprocess.run(['node', '-e', r"""
const assert = require('node:assert/strict');
const code = require('fs').readFileSync('./frame/hv/launch/visitors.js','utf8');
let saved, timer, now = 1000000, daylight = true;
const motion = {matches:false, addEventListener(name,fn){this.change = fn;}};
const visitor = {
    style:{}, dataset:{}, classList:{toggle(){}}, addEventListener(){},
    removeAttribute(){delete this.dataset.kind;}
};
const ambient = {querySelector:()=>visitor, hasAttribute:()=>daylight};
const sky = {dataset:{scene:'sunny'}, querySelector:q=>q==='.ambient'?ambient:null};
const doc = {querySelector:()=>sky, addEventListener(name,fn){this.change = fn;}};
const storage = {getItem:()=>saved, setItem:(k,v)=>{saved=v;}};
function open(){
    require('node:vm').runInNewContext(code,{
        window:{matchMedia:()=>motion},document:doc,sessionStorage:storage,
        setTimeout:(fn,ms)=>{timer={fn,ms};},clearTimeout:()=>{timer=null;},
        Date:{now:()=>now},Math:{random:()=>0.25,floor:Math.floor}
    });
}
function visit(){now+=timer.ms;timer.fn();return visitor.dataset.kind;}
open();
assert.ok(timer.ms>=16000 && timer.ms<=32000);
assert.equal(visit(),'sail');
assert.equal(timer.ms,750000);
now+=34000;
open();
assert.equal(timer.ms,716000);
assert.equal(visit(),'pelican');
sky.dataset.scene='cloud';
assert.equal(visit(),'gull');
daylight=false;
doc.change();
for(const scene of ['cloud','rain','storm']){
    sky.dataset.scene=scene;
    assert.equal(visit(),undefined);
}
sky.dataset.scene='night';
assert.equal(visit(),'meteor');
motion.matches=true;
motion.change();
assert.equal(visitor.dataset.kind,undefined);
assert.equal(timer,null);
motion.matches=false;
motion.change();
doc.hidden=true;
doc.change();
assert.equal(timer,null);
"""], check=True, cwd=Path(__file__).parent)
