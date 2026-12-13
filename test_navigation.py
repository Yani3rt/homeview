"""Exercise native navigation handoff and back/forward restores without a browser."""
from pathlib import Path
import shutil
import subprocess
import unittest


@unittest.skipUnless(shutil.which("node"), "requires Node")
class NavigationTest(unittest.TestCase):
    def test_home_arrivals(self):
        subprocess.run(["node", "-e", r"""
const assert = require('node:assert/strict');
const code = require('fs').readFileSync('frame/hv/navigation.js','utf8');
const base = 'http://localhost:8806/frame/hv/';
let saved = null, now = 1000;
const sessionStorage = {
  setItem(key,value){saved=value;}, getItem(){return saved;}, removeItem(){saved=null;}
};
function page(route, reduced=false, referrer=''){
  const handlers={}, dataset={};
  function on(name,fn){ handlers[name]=fn; }
  const document={
    referrer,documentElement:{dataset},addEventListener:on,
    querySelector:()=>({getBoundingClientRect:()=>({left:100,top:50,width:40,height:40})}),
    createElement:()=>({style:{setProperty(k,v){this[k]=v;}},setAttribute(){}}),
    body:{appendChild(el){handlers.marker=el;}}
  };
  require('node:vm').runInNewContext(code,{
    document,window:{matchMedia:()=>({matches:reduced}),addEventListener:on},
    location:new URL(base+route),sessionStorage,Date:{now:()=>now},setTimeout(){}
  });
  return {handlers,dataset};
}
function click(route,id='',extra={}){
  const link=Object.assign(new URL(base+route),{
    id,hasAttribute:()=>false,getBoundingClientRect:()=>({left:240,top:510,width:80,height:80})
  });
  // Providing no preventDefault ensures navigation is never intercepted.
  page('').handlers.click({target:{closest:()=>link},...extra});
}
click('calendar/','now');
const cal=page('calendar/');
cal.handlers.DOMContentLoaded();
assert.equal(cal.handlers.marker.className,'landing-sun moon');
assert.equal(cal.handlers.marker.style['--dx'],'160px');
assert.equal(cal.handlers.marker.style['--dy'],'480px');
assert.equal(saved,null);
click('calendar/','now');
assert.equal(page('calendar/?open=1').handlers.DOMContentLoaded,undefined);
click('weather/?storm=1');
const weather=page('weather/?storm=1');
assert.equal(weather.dataset.arrival,'weather');
weather.handlers.animationend({animationName:'expand-weather'});
assert.equal(weather.dataset.arrival,undefined);
click('shopping/?days=14');
assert.equal(page('shopping/?days=14').dataset.arrival,'shopping');
click('shopping/');
now+=6000;
assert.equal(page('shopping/').dataset.arrival,undefined);
click('shopping/','',{ctrlKey:true});
assert.equal(saved,null);
click('shopping/');
assert.equal(page('shopping/',true).dataset.arrival,undefined);
const home=page('',false,base+'calendar/');
assert.equal(home.dataset.arrival,'home');
home.handlers.pagehide();
assert.equal(home.dataset.arrival,undefined);
home.handlers.pageshow({persisted:true});
assert.equal(home.dataset.arrival,'home');
"""], cwd=Path(__file__).parent, check=True)
