/* Brief, one-shot visits. Keep the next arrival across trips away from Home. */
(function(){
  'use strict';
  var sky=document.querySelector('.sky'),ambient=sky.querySelector('.ambient');
  var visitor=ambient.querySelector('.visitor'),motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  var key='hv-next-visitor',timer;
  var art={
    gull:'<svg viewBox="0 0 64 22" fill="currentColor">'+
      '<path d="M0 2Q18 0 32 14L32 20Q20 7 0 2M32 14Q44 1 64 0Q44 6 32 20"/></svg>',
    pelican:'<svg viewBox="0 0 116 48" fill="currentColor">'+
      '<path opacity=".76" d="M48 29Q40 15 14 8L31 9Q54 10 65 28Z"/>'+
      '<path d="M3 31l13-1Q35 21 57 26L70 19Q75 14 83 20L115 28Q102 31 82 26L76 28Q75 37 61 37Q38 41 20 34L3 35Z"/>'+
      '<path fill="#e6c294" d="M82 21L115 28Q100 30 82 25Z"/>'+
      '<path class="pinion" d="M65 31Q46 8 36 7L4 1L15 6L2 5L15 10L3 9L17 14L8 14L31 18Q38 26 40 33Z"/></svg>',
    sail:'<svg viewBox="0 0 64 70">'+
      '<path fill="#fff0ce" d="M33 3Q28 23 8 46L33 50Z"/>'+
      '<path fill="#f5cc9a" d="M36 11L54 47L36 49Z"/>'+
      '<path stroke="#504642" stroke-width="1.4" d="M34 2V54"/>'+
      '<path fill="#2c3541" d="M7 53Q34 56 59 51L51 59H15Z"/>'+
      '<path stroke="#fff4d0" opacity=".65" d="M0 59H56M22 62H46M29 66H40"/></svg>',
    meteor:''
  };

  function clear(){
    visitor.removeAttribute('data-kind');
    visitor.textContent='';
  }
  function finish(e){if(e.target===visitor)clear();}
  visitor.addEventListener('animationend',finish);
  visitor.addEventListener('animationcancel',finish);

  function arrive(){
    if(motion.matches||document.hidden)return;
    var scene=sky.dataset.scene,choices=[];
    if(scene==='night'||scene==='cold-night')choices=['meteor'];
    else if(ambient.hasAttribute('data-day')){
      if(scene==='sunny'||scene==='cold')choices=['sail','pelican','gull'];
      if(scene==='cloud')choices=['pelican','gull'];
    }
    if(!choices.length||sky.querySelector('.previous-sky')){
      timer=setTimeout(arrive,60000);
      return;
    }
    if(choices.length>1&&choices.indexOf(last.kind)>=0)choices.splice(choices.indexOf(last.kind),1);
    var kind=choices[Math.floor(Math.random()*choices.length)];
    visitor.innerHTML=art[kind];
    visitor.classList.toggle('westbound',kind!=='meteor'&&Math.random()<.5);
    if(kind==='meteor')visitor.style.left=(43+Math.random()*26)+'%';
    else visitor.style.left='0';
    visitor.dataset.kind=kind;
    var wait=600000+Math.random()*600000;
    last={kind:kind,at:Date.now()+wait};
    try{sessionStorage.setItem(key,JSON.stringify(last));}catch(e){}
    timer=setTimeout(arrive,wait);
  }

  var last={};
  function resume(){
    clearTimeout(timer);
    clear();
    if(motion.matches||document.hidden)return;
    try{last=JSON.parse(sessionStorage.getItem(key))||{};}catch(e){}
    var delay=last.at-Date.now();
    // Even a one-minute standby setting leaves time for the first pass.
    timer=setTimeout(arrive,delay>0&&delay<=1200000?delay:16000+Math.random()*16000);
  }
  document.addEventListener('visibilitychange',resume);
  motion.addEventListener('change',resume);
  resume();
})();
