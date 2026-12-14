/* One short activity at a time, with a quiet perch between them. */
(function(){
  'use strict';
  var cat=document.getElementById('ink-cat'),motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  var timer,x=28,last;

  function perch(){
    cat.dataset.pose='sit';
    timer=setTimeout(act,2500+Math.random()*5000);
  }

  function act(){
    var choices=['run','jump','play','purr','sleep'];
    choices.splice(choices.indexOf(last||'sleep'),1);
    var pose=choices[Math.floor(Math.random()*choices.length)];
    var duration={play:3000,purr:3600}[pose];
    if(pose==='sleep')duration=12000+Math.random()*18000;
    if(pose==='run'||pose==='jump'){
      // Head toward the open side. Stay clear of the dinner orb on the right.
      var direction=x<48?1:-1;
      var distance=pose==='jump'?9+Math.random()*8:18+Math.random()*20;
      var strides=Math.round(distance/4);
      duration=pose==='jump'?780:strides*300;
      x+=direction*distance;
      cat.style.setProperty('--facing',direction);
      cat.style.setProperty('--strides',strides);
      cat.style.transitionDuration=duration+'ms';
      cat.style.transform='translateX('+x+'vw)';
    }
    cat.dataset.pose=last=pose;
    timer=setTimeout(perch,duration);
  }

  function resume(){
    clearTimeout(timer);
    cat.hidden=document.hidden;
    cat.style.transitionDuration='0s';
    cat.style.transform='translateX('+x+'vw)';
    if(motion.matches||cat.hidden)cat.dataset.pose='sleep';
    else perch();
  }
  document.addEventListener('visibilitychange',resume);
  motion.addEventListener('change',resume);
  resume();
})();
