/* Home's ink cat. One short activity at a time, with a quiet perch between them.
   Tap to boop it, hold still to pet it, or pick it up and let go: it always lands on its paws. */
(function(){
  'use strict';
  // It plays even under reduced motion: one small SVG, frames only while held or falling.
  var cat=document.getElementById('ink-cat'),art=cat.querySelector('svg'),sky=cat.parentNode,
      bug=document.getElementById('ink-firefly');
  var HOME=[10,86],WALLS=[4,96];      // vw: where it roams, and how far a throw can carry it
  var GRAVITY=4200,PICKUP=8,PET=450;  // px/s², px of travel before a lift, ms of stillness before petting
  var LENGTH={play:3000,purr:3600,stretch:2800,groom:3600,yawn:1700,tilt:2400,crouch:1100,
    land:400,shake:800,love:2000,startle:700};
  var IDLE=['walk','walk','run','jump','play','purr','sleep','stretch','groom','yawn','pounce','tilt','chase'];
  var timer,frame,then,x=28,y=0,turn=0,spin=0,last,hand,flight;

  function clamp(v,lo,hi){return Math.min(hi,Math.max(lo,v));}
  function vw(px){return px/window.innerWidth*100;}
  function px(v){return v/100*window.innerWidth;}
  function any(list){return list[Math.floor(Math.random()*list.length)];}

  function place(){
    cat.style.transform='translate('+x+'vw,'+(-y)+'px)';
    cat.style.setProperty('--turn',turn+'deg');
  }
  function face(direction){if(direction)cat.style.setProperty('--facing',direction<0?-1:1);}
  function show(pose,ms,next){
    clearTimeout(timer);
    cat.dataset.pose=pose;
    timer=setTimeout(next||perch,ms);
  }
  function perch(){
    if(!document.hidden)return show('sit',2500+Math.random()*5000,act);
    clearTimeout(timer);
    cat.dataset.pose='sleep';
  }

  // Gait period and ground covered per cycle. A jump only covers ground while airborne.
  var GAIT={walk:[600,3],run:[320,4]};
  function glide(ms,delay){
    cat.style.transitionDuration=ms+'ms';
    cat.style.transitionDelay=(delay||0)+'ms';
  }
  function travel(pose,to,next){
    to=clamp(to,HOME[0],HOME[1]);
    var gait=GAIT[pose],cycles=gait?Math.max(1,Math.round(Math.abs(to-x)/gait[1])):1,
        ms=gait?cycles*gait[0]:780;
    face(to-x);
    cat.style.setProperty('--strides',cycles);
    if(gait)glide(ms);else glide(560,110);
    x=to;
    place();
    show(pose,ms,next);
  }
  // Head toward the open side. Stay clear of the dinner orb on the right.
  function wander(pose,distance){travel(pose,x+(x<48?1:-1)*distance);}

  function act(){
    var pick=last=any(IDLE.filter(function(p){return p!==(last||'sleep');}));
    if(pick==='walk')wander('walk',8+Math.random()*14);
    else if(pick==='run')wander('run',18+Math.random()*20);
    else if(pick==='jump')wander('jump',9+Math.random()*8);
    else if(pick==='pounce'){
      face(x<48?1:-1);
      show('crouch',LENGTH.crouch,function(){wander('jump',7+Math.random()*6);});
    }
    else if(pick==='chase')chase();
    else show(pick,pick==='sleep'?12000+Math.random()*18000:LENGTH[pick]);
  }

  /* The firefly: it lands just out of reach, slips away at the top of every pounce, and the cat
     gives chase along the dock until the firefly drifts up and away. */
  function glow(at,high,ms,delay,lit){
    bug.style.transitionDuration=ms+'ms,'+(lit?500:ms)+'ms';
    bug.style.transitionDelay=(delay||0)+'ms,0ms';
    bug.style.transform='translate('+at+'vw,'+(-high)+'vh)';
    if(lit)bug.dataset.lit='';else delete bug.dataset.lit;
  }
  function chase(){
    var d=x<48?1:-1,at=x+d*6,rounds=2+Math.floor(Math.random()*3);
    face(d);
    glow(at,5,0,0,true);
    show('tilt',900,stalk);
    function stalk(){
      var next=x+d*(10+Math.random()*5);
      if(!rounds--||next<HOME[0]||next>HOME[1])return away();
      glow(at=next,4.5,1300,0,true);
      face(d);
      show('crouch',LENGTH.crouch,pounce);
    }
    function pounce(){
      var landing=at-d*1.5;  // head under the firefly at the top of the leap
      glow(at=clamp(at+d*(10+Math.random()*6),4,96),7.5+Math.random()*3,650,330,true);
      travel('jump',landing,dash);
    }
    function dash(){
      var to=at-d*4;
      travel(Math.abs(to-x)>6?'run':'walk',to,stalk);
    }
    function away(){
      glow(at+d*5,30,1800,0,false);
      show('tilt',LENGTH.tilt);
    }
  }

  /* Touch */
  function halt(){
    clearTimeout(timer);
    if('lit' in bug.dataset){  // grabbed or interrupted: the firefly fades where it is
      bug.style.transitionDuration='0ms,400ms';
      delete bug.dataset.lit;
    }
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    flight=null;
  }
  function velocity(trail,t){
    var a=trail[0],b=trail[trail.length-1],span=(b[0]-a[0])/1000;
    if(span<.01||t-b[0]>80)return [0,0];
    return [(b[1]-a[1])/span,(b[2]-a[2])/span];
  }
  function lift(){
    hand.moved=true;
    clearTimeout(timer);
    cat.dataset.pose='held';
    spin=0;
    loop();
  }
  function pickUp(e){
    if(hand||e.button>0)return;
    e.preventDefault();
    e.stopPropagation();
    try{art.setPointerCapture(e.pointerId);}catch(err){}
    var box=cat.getBoundingClientRect(),room=sky.getBoundingClientRect(),was=cat.dataset.pose;
    halt();
    // Freeze it wherever it is, mid-stride or mid-air.
    x=vw(box.left-room.left);
    y=Math.max(0,room.bottom-box.bottom);
    glide(0);
    place();
    hand={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-box.left,dy:box.bottom-e.clientY,
      trail:[[performance.now(),e.clientX,e.clientY]],was:was};
    if(y>0)return lift();
    if(was!=='sleep')cat.dataset.pose='sit';
    timer=setTimeout(function(){hand.petting=true;cat.dataset.pose='pet';},PET);
  }
  function drag(e){
    if(!hand||e.pointerId!==hand.id)return;
    e.preventDefault();
    var t=performance.now(),trail=hand.trail;
    trail.push([t,e.clientX,e.clientY]);
    while(trail.length>2&&t-trail[0][0]>100)trail.shift();
    if(!hand.moved){
      // A petting hand wanders a little; only a deliberate pull lifts it.
      if(Math.hypot(e.clientX-hand.x,e.clientY-hand.y)<(hand.petting?PICKUP*4:PICKUP))return;
      hand.petting=false;
      lift();
    }
    var room=sky.getBoundingClientRect(),h=cat.offsetHeight;
    x=clamp(vw(e.clientX-hand.dx-room.left),WALLS[0],WALLS[1]);
    // Held by the scruff it dangles long, so keep its toes off the dock.
    y=clamp(room.bottom-e.clientY-hand.dy,h*.35,room.height-h);
    place();
  }
  function letGo(e){
    if(!hand||e.pointerId!==hand.id)return;
    var held=hand,v=e.type==='pointerup'?velocity(held.trail,performance.now()):[0,0];
    hand=null;
    clearTimeout(timer);
    if(held.petting)return show('love',LENGTH.love);
    if(held.moved||y>0)return drop(v[0],v[1]);
    if(held.was==='sleep')return show('yawn',LENGTH.yawn,function(){show('stretch',LENGTH.stretch);});
    var boop=any(['love','startle','tilt']);
    show(boop,LENGTH[boop]);
  }
  function drop(vx,vy){
    flight={vx:clamp(vx,-2600,2600),vy:clamp(-vy,-1500,2200)};
    spin=flight.vx*.3;
    cat.dataset.pose='fall';
    loop();
  }
  function touchdown(){
    show('land',LENGTH.land,function(){
      var shrug=any(['shake','groom','tilt']);
      show(shrug,LENGTH[shrug],function(){
        if(x<HOME[0]||x>HOME[1])travel('walk',x);  // stroll back in from the edge
        else perch();
      });
    });
  }

  /* Frames run only while it's in a hand or in the air. */
  function loop(){if(!frame){then=0;frame=requestAnimationFrame(tick);}}
  function tick(t){
    var dt=then?Math.min(.05,(t-then)/1000):1/60;
    then=t;
    frame=0;
    if(hand&&hand.moved)swing(dt,t);
    else if(flight)fly(dt);
    else return;
    place();
    if(hand||flight)frame=requestAnimationFrame(tick);
  }
  // A loose pendulum: it trails behind the finger and wobbles back to rest.
  function swing(dt,t){
    var target=clamp(-velocity(hand.trail,t)[0]*.03,-40,40);
    spin+=(140*(target-turn)-10*spin)*dt;
    turn+=spin*dt;
  }
  function fly(dt){
    var f=flight,room=sky.getBoundingClientRect(),top=room.height-cat.offsetHeight,
        at=px(x)+f.vx*dt,lo=px(WALLS[0]),hi=px(WALLS[1]);
    if(at<lo||at>hi){at=clamp(at,lo,hi);f.vx*=-.4;spin*=-.5;}  // bonk off the edge
    x=vw(at);
    f.vy-=GRAVITY*dt;
    y+=f.vy*dt;
    if(y>top){y=top;f.vy=Math.min(f.vy,0);}
    if(y<=0&&f.vy<=0){
      y=turn=spin=0;
      flight=null;
      return touchdown();
    }
    // Righting reflex: however it tumbles, it squares up before touchdown.
    var left=(f.vy+Math.sqrt(f.vy*f.vy+2*GRAVITY*y))/GRAVITY;
    spin*=left<.35?.8:Math.exp(-3*dt);
    turn+=spin*dt;
    var upright=Math.round(turn/360)*360;
    turn=upright+(turn-upright)*Math.max(0,1-dt/(left*.45));
  }

  art.addEventListener('pointerdown',pickUp);
  art.addEventListener('pointermove',drag);
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(n){art.addEventListener(n,letGo);});
  ['click','contextmenu'].forEach(function(n){
    art.addEventListener(n,function(e){e.preventDefault();e.stopPropagation();});
  });

  function resume(){
    halt();
    hand=null;
    cat.hidden=document.hidden;
    y=turn=spin=0;
    glide(0);
    place();
    perch();
  }
  document.addEventListener('visibilitychange',resume);
  resume();
})();
