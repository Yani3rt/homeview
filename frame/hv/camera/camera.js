/* The WebView decodes MJPEG natively. A decoded image and a healthy server
   report for this selection are both required before showing Live. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  HV.solariumHeader({active:'camera',title:'Camera',showBrand:false});
  var picture=$('picture'),buttons=$('cameras'),clock=document.querySelector('.sol-head time');
  clock.parentNode.appendChild($('connection'));
  $('connection').appendChild(clock);
  var cams=HV.cfg.cameras||[],wanted=new URLSearchParams(location.search).get('cam');
  function find(id){return cams.filter(function(c){return c.id===id;})[0];}
  var current=find(wanted)||find(HV.cfg.camera_default)||cams[0];
  // Stable per page: status polls reuse one conditional-cache entry per camera.
  var viewer=Math.random().toString(36).slice(2);
  function params(){return '?cam='+encodeURIComponent(current.id)+'&viewer='+viewer;}
  var feed,opened,decoded=false,timer,request,active=false;

  function status(text,live){
    picture.disabled=!live;
    if($('status').textContent!==text)$('status').textContent=text;
    $('status').classList.toggle('live',!!live);
  }
  function release(){
    if(!feed)return;
    feed.onload=feed.onerror=null;
    feed.removeAttribute('src');
    feed.remove();feed=null;decoded=false;
  }
  function stream(){
    release();
    opened=Date.now();
    feed=new Image();feed.alt='';
    feed.onload=function(){
      if(decoded)return;
      decoded=true;poll();
    };
    feed.onerror=function(){
      release();status('Reconnecting');
    };
    picture.appendChild(feed);
    feed.src='/api/camera/stream.mjpg'+params()+'&t='+opened;
  }
  function stop(){
    active=false;clearTimeout(timer);
    if(request){request.abort();request=null;}
    release();status('Connecting');
  }
  function start(){
    if(!current||document.hidden||active)return;
    active=true;stream();poll();
  }
  function poll(){
    if(!active||request)return;
    clearTimeout(timer);
    var controller=request=new AbortController();
    var limit=setTimeout(function(){controller.abort();},4500);
    HVJson('/api/camera/status'+params()+'&watch=1',controller.signal).then(function(s){
      if(controller!==request)return;
      if(!s.enabled||s.id!==current.id){release();status('Camera unavailable');return;}
      if(s.live&&s.viewers>0&&decoded){status('Live',true);return;}
      status(s.error?'Camera unavailable':s.live||decoded?'Reconnecting':'Connecting');
      if(!feed||(decoded&&Date.now()-opened>5000)||Date.now()-opened>12000)stream();
    },function(){
      if(controller===request)status('Server unavailable');
    }).then(function(){
      clearTimeout(limit);
      if(controller!==request)return;
      request=null;timer=setTimeout(poll,3000);
    });
  }
  function revealSelection(){
    buttons.querySelector('[aria-pressed="true"]').scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function select(cam){
    stop();current=cam;
    for(var i=0;i<cams.length;i++)buttons.children[i].setAttribute('aria-pressed',String(cams[i]===cam));
    revealSelection();
    start();
  }
  picture.onclick=function(){
    var fit=picture.classList.toggle('fit');
    picture.setAttribute('aria-label',(fit?'Fill':'Fit')+' camera picture');
  };
  cams.forEach(function(cam){
    var b=document.createElement('button');
    b.textContent=cam.name;
    b.onclick=function(){if(current!==cam||picture.disabled)select(cam);};
    buttons.appendChild(b);
  });
  if(!current){status('No camera configured');return;}
  select(current);
  // A custom font can change the width of every preceding camera name.
  document.fonts.ready.then(revealSelection);
  document.addEventListener('visibilitychange',function(){if(document.hidden)stop();else start();});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',start);
})();
