"""Exercise the Home cat's schedule without waiting through naps."""
from pathlib import Path
import shutil
import subprocess
import unittest


@unittest.skipUnless(shutil.which('node'), 'requires Node')
class CatTest(unittest.TestCase):
    def test_roaming_and_rest(self):
        subprocess.run(['node', '-e', r"""
const assert = require('node:assert/strict');
const cat = {dataset:{}, style:{setProperty(name,value){this[name]=value;}}};
const motion = {matches:false, addEventListener(name,fn){this.change=fn;}};
global.window = {matchMedia:()=>motion};
global.document = {getElementById:()=>cat, addEventListener(name,fn){this.change=fn;}};
let timer, seed=42;
Math.random = () => (seed=seed*16807%2147483647)/2147483647;
global.setTimeout = (fn,ms) => {
    assert.ok(!timer && ms>0);
    timer=fn;
    return fn;
};
global.clearTimeout = fn => {if(fn===timer)timer=null;};
function step(){
    const fn=timer;
    timer=null;
    fn();
    return cat.dataset.pose;
}
require('./frame/hv/launch/cat.js');
const seen=new Set();
let last;
for(let i=0;i<500;i++){
    const pose=step();
    assert.notEqual(pose,last);
    seen.add(pose);
    last=pose;
    const x=parseFloat(cat.style.transform.split('(')[1]);
    assert.ok(x>=10 && x<=86);
    assert.equal(step(),'sit');
}
assert.deepEqual(seen,new Set(['run','jump','play','purr','sleep']));
step();
motion.matches=true;
motion.change();
assert.equal(cat.dataset.pose,'sleep');
assert.equal(timer,null);
document.hidden=true;
document.change();
motion.matches=false;
motion.change();
assert.equal(timer,null);
document.hidden=false;
document.change();
assert.equal(cat.dataset.pose,'sit');
assert.ok(timer);
"""], check=True, cwd=Path(__file__).parent)
