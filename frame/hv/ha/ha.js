/* Solarium · Home Assistant. Section markers are the only room boundaries. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  var dock=HV.solariumShell({active:'ha',title:'Smart Home'}),esc=HV.esc;
  var rooms=[],current=0,thermostat='',entities={},pending={},timer,request=0;
  var sheet=$('sheet'),dragging=false;
  var P={
    lamp:'<path d="M5 9l3-7h8l3 7H5zm7 0v13m-4 0h8"/>',
    pendant:'<path d="M12 1v7M4 14a8.3 8.3 0 0 1 16 0zM12 17v4m-5-4-2 3m12-3 2 3"/>',
    moon:'<path d="M10 2a10 10 0 1 0 12 13A9 9 0 0 1 10 2Z"/>',
    movie:'<path d="M2 10h20v11H2zM2 10 1 6l20-4 1 4zM6 5l4 3m4-5 4 3"/>',
    power:'<path d="M12 1v11M7 4a10 10 0 1 0 10 0"/>',
    up:'<path d="M1 12h22M12 1v22"/>',dn:'<path d="M1 12h22"/>',
    bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>',
    plug:'<path d="M8 3v5M16 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
    fan:'<path d="M11 11C6-1 18-1 13 11M13.4 11.7C26 12 20 23 12.6 13.4M11.4 13.4C4 23-2 12 10.6 11.7"/>',
    therm:'<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
    play:'<path d="M8 5.5v13l10.5-6.5z"/>',
    auto:'<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20v-4.5h4.5"/>',
    gauge:'<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l3.5-4.5"/>',
    door:'<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M4 21h16"/><circle cx="14.5" cy="12.5" r=".8"/>',
    motion:'<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6 3 3v3M8.5 12l2.5-4.5 4 1.5 2 3M11 7.5L8 9.5"/>',
    drop:'<path d="M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z"/>',
    bolt:'<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
    dots:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 15.5v.5"/>'
  };
  function svg(n){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(P[n]||P.dots)+'</svg>';}
  function icon(it){
    var d=it.domain,dc=it.dc||'';
    if(d==='light')return /lamp/i.test(it.name)?'lamp':/ceiling|pendant/i.test(it.name)?'pendant':'bulb';
    if(d==='fan')return 'fan';if(d==='switch'||d==='input_boolean')return 'plug';
    if(d==='climate')return 'therm';if(d==='scene')return /movie|cinema/i.test(it.name)?'movie':/night|evening/i.test(it.name)?'moon':/off/i.test(it.name)?'power':'play';
    if(it.kind==='run')return 'play';if(d==='automation')return 'auto';
    if(/door|window|opening|garage/.test(dc))return 'door';if(/motion|occupancy|presence/.test(dc))return 'motion';
    if(/moisture|humidity/.test(dc))return 'drop';if(/temperature/.test(dc))return 'therm';if(/power|energy|current|voltage/.test(dc))return 'bolt';
    return d==='sensor'?'gauge':'dots';
  }
  function mode(m){return {heat_cool:'Auto',auto:'Auto',heat:'Heat',cool:'Cool',dry:'Dry',fan_only:'Fan',off:'Off'}[m]||String(m||'').replace(/_/g,' ');}
  function deg(v){return v==null?'—':v+'°';}
  function scale(){
    var ticks='';
    for(var i=-30;i<=30;i++){
      var a=i*Math.PI/40,x=Math.sin(a),y=-Math.cos(a),len=i%5?7:13;
      ticks+='M'+(300+(280-len)*x).toFixed(2)+' '+(300+(280-len)*y).toFixed(2)+'l'+(2*len*x).toFixed(2)+' '+(2*len*y).toFixed(2);
    }
    $('ticks').setAttribute('d',ticks);
  }
  function fill(node,html){
    if(node.lastMarkup===html)return;
    node.lastMarkup=html;node.innerHTML=html;
  }
  function group(d){
    var room={name:d.title,items:[]};
    rooms=[room];entities={};
    d.items.forEach(function(it){
      if(it.kind==='section'){room={name:it.name,items:[]};rooms.push(room);}
      else{room.items.push(it);entities[it.id]=it;}
    });
    rooms=rooms.filter(function(r){return r.items.length;});
    if(!rooms[current])current=0;
  }
  function face(label,reading,controls,ratio,modeButton){
    $('dial').hidden=false;
    $('hand').hidden=ratio==null;
    if(ratio!=null)$('hand').style.transform='rotate('+(270*Math.max(0,Math.min(1,ratio))-135)+'deg)';
    fill($('face'),'<div class="label">'+esc(label)+'</div><div class="reading'+(reading.length>3?' wide':'')+'">'+
      esc(reading)+'</div><div class="set">'+controls+'</div>'+(modeButton||''));
  }
  function climate(it){
    var v=it.set,controls='',pick='';
    if(v!=null){
      controls='<button data-act="dn" aria-label="Lower"'+(it.min!=null&&v<=it.min?' disabled':'')+'>'+svg('dn')+'</button>'+
        'Set to '+deg(v)+'<button data-act="up" aria-label="Raise"'+(it.max!=null&&v>=it.max?' disabled':'')+'>'+svg('up')+'</button>';
    }else if(it.low!=null&&it.high!=null)controls=deg(it.low)+' – '+deg(it.high);
    if(it.modes.length)pick='<button class="mode" data-act="mode" aria-label="Mode: '+esc(mode(it.mode))+'">'+esc(mode(it.mode))+' ⌄</button>';
    else if(!controls)controls=esc(mode(it.mode));
    var target=v==null?it.cur:v;
    var ratio=target!=null&&it.max!=null&&it.min!=null&&it.max>it.min?(target-it.min)/(it.max-it.min):null;
    $('face').dataset.id=it.id;
    face(it.name,deg(it.cur),controls,ratio,pick);
  }
  function row(it){
    var symbol=svg(icon(it)),text='<span class="label">'+esc(it.name)+'</span>',control,slider='';
    if(!it.avail)control='<div class="device unavailable">'+text+'<span class="value">'+esc(it.state)+'</span></div>';
    else if(it.kind==='toggle'||it.kind==='automation'){
      control='<button class="device" role="switch" aria-checked="'+it.on+'" data-act="switch">'+text+'<i class="switch"><i></i></i></button>';
      if(it.dimmable){
        symbol='<button class="dim" data-act="dim" aria-label="'+esc(it.name)+' brightness">'+symbol+'</button>';
        if(it.on&&it.pct!=null)slider='<label class="brightness"><input aria-label="'+esc(it.name)+' brightness" type="range" min="1" max="100" value="'+it.pct+'"><output>'+it.pct+'%</output></label>';
      }
    }else if(it.kind==='run')control='<button class="device" data-act="run">'+text+'<span class="value">Run</span></button>';
    else if(it.kind==='climate')control='<button class="device" data-act="select">'+text+'<span class="value">'+deg(it.cur)+' ›</span></button>';
    else control='<div class="device">'+text+'<span class="value">'+esc(it.state)+'</span></div>';
    return '<div class="row" data-id="'+esc(it.id)+'">'+symbol+'<div class="controls">'+control+slider+'</div></div>';
  }
  function scene(it){
    return '<button data-id="'+esc(it.id)+'" data-act="run"'+(it.avail?'':' disabled')+'>'+svg(icon(it))+esc(it.name)+(it.avail?'':' · Unavailable')+'</button>';
  }
  function draw(){
    var room=rooms[current];if(!room||dragging)return;
    var items=room.items.map(function(it){
      return pending[it.id]?Object.assign({},it,pending[it.id].patch):it;
    });
    var climates=items.filter(function(it){return it.kind==='climate'&&it.avail;});
    var ac=climates.filter(function(it){return it.id===thermostat;})[0]||climates[0];
    var switches=items.filter(function(it){return it.kind==='toggle'&&it.avail;});
    if(ac)climate(ac);
    else if(switches.length){
      var on=switches.filter(function(it){return it.on;}).length;
      face('Devices on',String(on),'of '+switches.length,on/switches.length);
    }else $('dial').hidden=true;
    var rows='',scenes='',count=0;
    items.forEach(function(it){
      if(it.domain==='scene'&&it.kind==='run')scenes+=scene(it);
      else if(it!==ac){rows+=row(it);count++;}
    });
    if(!rows&&ac)rows='<div class="device">'+esc(ac.name)+'<span class="value">'+esc(mode(ac.action||ac.mode))+'</span></div>';
    $('room').classList.toggle('alone',!rows);
    $('prev').hidden=$('next').hidden=rooms.length<2;
    if($('name').textContent!==room.name)$('name').textContent=room.name;
    $('name').classList.toggle('long',room.name.length>12);
    $('list').classList.toggle('dense',count>3);
    fill($('list'),rows);
    if(!scenes&&rooms.length>1){
      scenes=rooms.map(function(r,i){
        return '<button data-room="'+i+'" aria-pressed="'+(i===current)+'">'+esc(r.name)+'</button>';
      }).join('');
    }else if(scenes)scenes='<span>Scenes</span>'+scenes;
    fill(dock,scenes);
  }
  function move(delta){
    current=(current+delta+rooms.length)%rooms.length;
    thermostat='';dragging=false;draw();
    $('list').scrollTop=0;
    var selected=dock.querySelector('[aria-pressed=true]');
    if(selected)selected.scrollIntoView({inline:'nearest',block:'nearest'});
    else dock.scrollLeft=0;
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('room').animate([{opacity:.5,transform:'translateX('+delta*12+'px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'});
    }
  }
  $('prev').onclick=function(){move(-1);};
  $('next').onclick=function(){move(1);};

  // Pin every delayed write to its originating entity. A later poll confirms
  // the actual property changed, not just that a dimmed light is still on.
  function send(it,action,value,patch,delay){
    var id=it.id,old=pending[id];
    if(old&&old.sending){
      $('list').lastMarkup=null;draw();HV.toast('Waiting for '+it.name);return;
    }
    if(old)clearTimeout(old.wait);
    var p=pending[id]={patch:patch||{}};
    draw();
    function commit(){
      if(!entities[id]||!entities[id].avail){delete pending[id];draw();HV.toast(it.name+': unavailable');return;}
      p.sending=true;
      HV.post('/api/ha/action',{entity:id,action:action,value:value}).then(function(){
        if(!patch){delete pending[id];HV.toast(it.name+': sent');}
        else{p.sending=false;p.until=Date.now()+6000;}
        schedule(450);
      },function(e){delete pending[id];draw();HV.toast(e.message);});
    }
    if(delay)p.wait=setTimeout(commit,delay);else commit();
  }
  function reconcile(){
    Object.keys(pending).forEach(function(id){
      var p=pending[id],it=entities[id];
      if(!p.until)return;
      if(it&&Object.keys(p.patch).every(function(k){return it[k]===p.patch[k];}))delete pending[id];
      else if(Date.now()>=p.until){delete pending[id];HV.toast((it?it.name:id)+': change not confirmed');}
    });
  }
  function nudge(it,dir){
    var val=pending[it.id]?pending[it.id].patch.set:it.set;
    if(val==null)return;
    var target=Math.round((val+dir*it.step)*10)/10;
    if(it.min!=null)target=Math.max(target,it.min);
    if(it.max!=null)target=Math.min(target,it.max);
    send(it,'temp',target,{set:target},1200);
  }
  function dim(it,pct){send(it,'brightness',pct,{on:true,pct:pct});}
  function options(it,brightness){
    var choices=brightness?[10,25,50,75,100,0]:it.modes;
    sheet.innerHTML='<header><h2 id="title">'+esc(it.name)+'</h2><button>Close</button></header><section>'+
      choices.map(function(v,i){
        var label=brightness?(v?v+'%':'Off'):mode(v),on=brightness?(it.on?it.pct===v:!v):it.mode===v;
        return '<button data-option="'+i+'" aria-pressed="'+on+'">'+esc(label)+'</button>';
      }).join('')+'</section>';
    sheet.onclick=function(e){
      var b=e.target.closest('button');if(!b)return;
      sheet.close();
      var x=entities[it.id],v=choices[b.dataset.option];
      if(!x||!x.avail||v==null)return;
      if(!brightness)send(x,'mode',v,{mode:v});
      else if(v)dim(x,v);
      else send(x,'off',null,{on:false});
    };
    sheet.showModal();
  }
  $('home').onclick=dock.onclick=function(e){
    var shortcut=e.target.closest('[data-room]');
    if(shortcut){move(+shortcut.dataset.room-current);return;}
    var b=e.target.closest('[data-act]');if(!b)return;
    var it=entities[b.closest('[data-id]').dataset.id],a=b.dataset.act;
    if(!it||!it.avail)return;
    if(a==='select'){thermostat=it.id;draw();}
    if(a==='up'||a==='dn')nudge(it,a==='up'?1:-1);
    if(a==='mode'||a==='dim')options(it,a==='dim');
    if(a==='run')send(it,'run');
    if(a==='switch'){
      var on=b.getAttribute('aria-checked')!=='true';
      send(it,it.kind==='automation'?(on?'enable':'disable'):(on?'on':'off'),null,{on:on});
      var button=$('list').querySelector('[data-id="'+it.id+'"] .device');
      button.classList.add('changed');
    }
  };
  $('list').onpointerdown=function(e){dragging=e.target.type==='range';};
  window.addEventListener('pointerup',function(){dragging=false;});
  $('list').oninput=function(e){e.target.nextElementSibling.textContent=e.target.value+'%';};
  $('list').onchange=function(e){
    dragging=false;
    var it=entities[e.target.closest('[data-id]').dataset.id];
    if(it&&it.avail&&it.dimmable)dim(it,+e.target.value);
  };
  $('list').onpointercancel=function(){dragging=false;draw();};

  function schedule(ms){clearTimeout(timer);if(!document.hidden)timer=setTimeout(poll,ms);}
  function notice(text){
    dragging=false;rooms=[];entities={};$('home').hidden=true;fill(dock,'');
    $('notice').hidden=false;$('notice').textContent=text;
    sheet.close();
  }
  function poll(){
    clearTimeout(timer);
    var seq=++request;
    HVJson('/api/ha/state').then(function(d){
      if(seq!==request)return;
      if(!d.enabled||d.error){notice(d.error||'Smart Home is not set up');return;}
      group(d);
      if(!rooms.length){notice('No devices configured');return;}
      $('notice').hidden=true;$('home').hidden=false;
      reconcile();draw();
    },function(){if(seq===request)notice('Home Assistant is not responding');})
      .then(function(){if(seq===request)schedule(3000);});
  }
  document.addEventListener('visibilitychange',function(){
    if(document.hidden){clearTimeout(timer);request++;dragging=false;}else poll();
  });
  scale();poll();
})();
