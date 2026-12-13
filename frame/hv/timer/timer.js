/* Solarium kitchen timer. The face and SVG stay mounted through countdowns. */
(function(){
  'use strict';
  function el(id){return document.getElementById(id);}
  function text(node,value){if(node.textContent!==value)node.textContent=value;}
  var dock=HV.solariumShell({active:'timer',title:'Home',showBrand:false});
  var quick=(HV.cfg.timers||[]).slice(0,4),presets=[1,3,5,10,15,20,30,45,60];
  // Remember this frame's choice only for this navigation entry. A fresh visit
  // from the launcher should still open the earliest deadline.
  var selected=history.state&&history.state.timer,adding=false,minutes=5,busy=false;
  var wake,layout='',lastArc='',lastMinutes=0;
  var icons={
    pause:'M7 3v18M17 3v18',resume:'M6 3l14 9-14 9z',
    extend:'M21 9a9.2 9.2 0 1 0 .2 5M21 3v6h-6',
    cancel:'M4 4h16v16H4z',add:'M12 2v20M2 12h20',back:'M15 3l-9 9 9 9',
    less:'M4 12h16',more:'M4 12h16M12 4v16',start:'M6 3l14 9-14 9z'
  };
  function action(key,label,disabled){
    return '<button data-action="'+key+'"'+(disabled?' disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>'+label+'</button>';
  }
  // Two paths for the entire scale, rather than repainting individual ticks.
  function scale(){
    var major='',minor='';
    for(var i=0;i<60;i++){
      var a=i*Math.PI/30,x=Math.sin(a),y=-Math.cos(a),r=i%5?275:263,end=i%5?286:292;
      var line='M'+(300+r*x).toFixed(2)+' '+(300+r*y).toFixed(2)+'L'+(300+end*x).toFixed(2)+' '+(300+end*y).toFixed(2);
      if(i%5)minor+=line;else major+=line;
    }
    el('minor').setAttribute('d',minor);el('major').setAttribute('d',major);
  }
  function duration(s){
    if(s<60)return s+' sec';
    if(s%60)return Math.floor(s/60)+' min '+s%60+' sec';
    return s%3600===0?s/3600+' hr':s/60+' min';
  }
  function face(label,digits,sub,fraction,state){
    text(el('label'),label);text(el('digits'),digits);text(el('duration'),sub);
    el('label').classList.toggle('long',label.length>13);
    el('digits').classList.toggle('hours',digits.length>5);
    var dial=el('face').parentNode;
    if(dial.dataset.state!==state)dial.dataset.state=state;
    var arc=(Math.min(1,Math.max(0,fraction))*100).toFixed(4);
    if(lastArc===arc)return;
    lastArc=arc;
    el('arc').setAttribute('stroke-dasharray',arc+' 100');
    el('hand').style.transform='rotate('+(arc*3.6)+'deg)';
  }
  function format(left){
    var s=HV.mmss(left);
    return s.length===4?'0'+s:s;
  }
  function picker(count){
    var key='pick:'+count;
    if(layout===key&&lastMinutes===minutes)return;
    lastMinutes=minutes;
    if(layout!==key){
      layout=key;
      el('left').innerHTML=quick.map(function(t,i){
        return '<button class="quick" data-quick="'+i+'"><span>'+HV.esc(t.label)+'</span><small>'+duration(t.seconds)+'</small></button>';
      }).join('');
      el('right').innerHTML='<div class="presets">'+presets.map(function(m){
        return '<button data-min="'+m+'" aria-label="'+m+' minutes">'+m+'</button>';
      }).join('')+'</div>';
      dock.innerHTML=action('less','−1 min')+action('more','+1 min')+action('start','Start')+(count?action('back','Back'):'');
    }
    Array.prototype.forEach.call(el('right').querySelectorAll('button'),function(b){
      b.setAttribute('aria-pressed',+b.dataset.min===minutes);
    });
    dock.querySelector('[data-action=less]').disabled=minutes===1;
    dock.querySelector('[data-action=more]').disabled=minutes===360;
    face('New timer',format(minutes*60),duration(minutes*60),((minutes-1)%60+1)/60,'pick');
  }
  // One turn is an hour. Track the change in angle across twelve o'clock
  // so a continuous drag can set any duration up to six hours.
  var surface=el('face'),drag=null;
  function dialPosition(e){
    var rect=surface.getBoundingClientRect();
    var x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
    if(Math.hypot(x,y)<rect.width*.25)return null;
    return (Math.atan2(x,-y)*30/Math.PI+60)%60;
  }
  function choose(value){
    minutes=Math.max(1,Math.min(360,Math.round(value)));
    render();
  }
  surface.onpointerdown=function(e){
    if(busy||!e.isPrimary||e.button!==0||surface.parentNode.dataset.state!=='pick')return;
    var pos=dialPosition(e);
    if(pos===null)return;
    surface.setPointerCapture(e.pointerId);
    var mark=Math.round(pos)||60;
    // Allow a fingertip to grab the sun slightly off center without a jump.
    var distance=Math.abs(minutes%60-pos);
    if(Math.min(distance,60-distance)>1.5)choose(Math.floor((minutes-1)/60)*60+mark);
    drag={id:e.pointerId,pos:pos,value:minutes};
  };
  surface.onpointermove=function(e){
    if(!drag||drag.id!==e.pointerId||busy)return;
    var pos=dialPosition(e);
    if(pos===null)return;
    var delta=(pos-drag.pos+90)%60-30;
    drag.pos=pos;
    drag.value=Math.max(1,Math.min(360,drag.value+delta));
    if(Math.round(drag.value)!==minutes)choose(drag.value);
  };
  surface.onlostpointercapture=function(){drag=null;};
  function active(main,timers){
    drag=null;
    var info=HV.timerInfo(main),others=timers.filter(function(t){return t!==main;});
    var full=timers.length>=6||HV.timerInfo(timers[0]).done;
    var key=[main.id,info.status,main.total,full].concat(others.map(function(t){return t.id;})).join(':');
    if(layout!==key){
      layout=key;
      var sides=['',''];
      others.forEach(function(t,i){
        sides[i%2]+='<button class="other" id="side-'+HV.esc(t.id)+'" data-id="'+HV.esc(t.id)+'"><span>'+HV.esc(t.label)+'</span><small></small></button>';
      });
      el('left').innerHTML=sides[0];el('right').innerHTML=sides[1];
      var controls=info.done?'':(info.paused?action('resume','Resume'):action('pause','Pause'))+
        action('extend','+1 min',main.total+60>21600);
      dock.innerHTML=controls+action('cancel',info.done?'Dismiss':'Stop')+action('add','New timer',full);
      dock.dataset.timer=main.id;
    }
    others.forEach(function(t){
      var b=el('side-'+t.id),s=HV.timerInfo(t);
      text(b.lastChild,(s.paused?'Paused · ':'')+s.text);
      b.classList.toggle('done',s.done);
    });
    face(main.label,info.done?'Done':format(info.left),(info.paused?'Paused · ':'')+duration(main.total),
      Math.ceil(info.left)/main.total,info.done?'done':info.paused?'paused':'run');
  }
  function render(){
    clearTimeout(wake);
    if(document.hidden)return;
    var timers=HV.timers(),main=timers.filter(function(t){return t.id===selected;})[0]||timers[0];
    if(timers.length>=6||!timers.length)adding=false;
    // A completed timer stays visible even while choosing another duration.
    if(adding&&HV.timerInfo(timers[0]).done){
      adding=false;main=timers[0];
    }
    if(!main||adding){picker(timers.length);return;}
    selected=main.id;
    if(!history.state||history.state.timer!==selected)history.replaceState({timer:selected},'');
    active(main,timers);
    // Sleep until the next whole digit, even for fractional start times.
    var delay=Infinity;
    timers.forEach(function(t){
      var ms=HV.timerInfo(t).left*1000;
      if(t.ends!=null&&ms>0)delay=Math.min(delay,ms%1000||1000);
    });
    if(isFinite(delay))wake=setTimeout(render,Math.ceil(delay)+5);
  }
  function send(payload){
    busy=true;
    HV.post('/api/hv/timer',payload).then(function(d){
      if(payload.action==='start')selected=d.timer.id;
      adding=false;
    },function(e){HV.toast(e.message);}).then(HV.refreshState).then(function(ok){
      busy=false;
      if(!ok)HV.toast('Could not refresh timers');
    });
  }
  function tap(e){
    var b=e.target.closest('button');
    if(!b||busy||b.disabled)return;
    var data=b.dataset,k=data.action;
    if(data.quick!=null){
      var q=quick[+data.quick];send({action:'start',label:q.label,seconds:q.seconds});return;
    }
    if(k==='start'){send({action:'start',label:'Timer',seconds:minutes*60});return;}
    if(k==='cancel'||k==='pause'||k==='resume'||k==='extend'){send({action:k,id:dock.dataset.timer});return;}
    if(data.id)selected=data.id;
    else if(data.min)minutes=+data.min;
    else if(k==='less')minutes--;
    else if(k==='more')minutes++;
    else if(k==='add'||k==='back')adding=k==='add';
    else return;
    render();
  }
  scale();
  el('left').onclick=el('right').onclick=dock.onclick=tap;
  document.addEventListener('visibilitychange',render);
  HV.on(render);
})();
