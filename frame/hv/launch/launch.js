/* Solarium. The sun is fixed at Now; the right-hand side shows the next six hours. */
(function(){
  'use strict';
  var HOUR=3600000, d={}, failed={}, lastMinute=-1, lastAgenda='', timerSpace=Infinity, tickId;
  // Leave a clear zone around Now (22%) and Tonight (92%). Past (-1h) maps across 5.2%..17%;
  // the next six hours occupy 30%..84%, leaving room before the Tonight dinner icon.
  function future(fraction){return .30+.54*fraction;}
  function past(fraction){return .17+.118*fraction;}
  function $(id){return document.getElementById(id);}
  function text(id,value){
    var node=$(id);
    if(node.textContent!==value)node.textContent=value;
  }
  function key(t){return t.y+'-'+HV.pad(t.mo)+'-'+HV.pad(t.d);}
  function at(ms){var date=new Date(ms);return HV.hm(date)+' '+HV.ampm(date);}
  function status(name){return failed[name]?'Unavailable':'Loading…';}

  HV.solariumShell({active:'launcher',more:$('more')}).appendChild($('summaries').content);
  var satellite=$('satellite-map'),view=$('satellite-view'),photo=view.querySelector('img');
  var stage=$('map-stage'),maps=satellite.querySelectorAll('[data-map]');
  var play=$('play-loop'),playing,loopTimer,refreshId,request,drag,mapIndex;
  var scans=[],position=0;
  function scheduleFrame(){
    clearTimeout(loopTimer);
    if(!playing||scans.length<2)return;
    loopTimer=setTimeout(function(){
      position=(position+1)%scans.length;
      showFrame();
    },position===scans.length-1?1400:350);
  }
  function showFrame(){
    clearTimeout(loopTimer);
    if(!scans.length)return;
    var stamp=scans[position];
    photo.onload=function(){
      view.hidden=false;
      text('satellite-status',at(stamp*1000)+' · '+(position+1)+' / '+scans.length);
      scheduleFrame();
    };
    photo.onerror=function(){
      view.hidden=true;
      text('satellite-status','Satellite unavailable');
      clearTimeout(refreshId);
      refreshId=setTimeout(loadScans,15000);
    };
    photo.src='/api/satellite-'+maps[mapIndex].dataset.map+'/'+stamp+'.jpg';
  }
  function loadScans(){
    clearTimeout(refreshId);
    if(request)request.abort();
    request=new AbortController();
    var signal=request.signal;
    fetch('/api/satellite-loop',{signal:signal}).then(function(r){
      if(!r.ok)throw Error('No satellite loop');
      return r.json();
    }).then(function(times){
      if(signal.aborted)return;
      if(!times.length)throw Error('Loop building');
      var current=times.indexOf(scans[position]);
      scans=times;
      position=current<0?times.length-1:current;
      showFrame();
      refreshId=setTimeout(loadScans,600000);
    }).catch(function(){
      if(signal.aborted)return;
      if(!scans.length)text('satellite-status','Satellite unavailable');
      refreshId=setTimeout(loadScans,30000);
    });
  }
  function setPlaying(value){
    playing=value;
    play.textContent=value?'Ⅱ Pause':'▶ Play';
    scheduleFrame();
  }
  play.onclick=function(){setPlaying(!playing);};
  function clearMap(){
    clearTimeout(refreshId);
    clearTimeout(loopTimer);
    photo.onload=photo.onerror=null;
    if(request)request.abort();
    photo.removeAttribute('src');
    view.hidden=true;
    scans=[];
    drag=null;
  }
  function selectMap(index){
    mapIndex=index;
    maps.forEach(function(button,i){button.setAttribute('aria-pressed',i===mapIndex);});
    stage.classList.toggle('wide',index===1);
    photo.alt=maps[index].textContent+' · NOAA GOES East satellite';
    view.hidden=true;
    text('satellite-status','Loading satellite…');
    showFrame();
  }
  maps.forEach(function(button,i){
    button.onclick=function(){if(i!==mapIndex)selectMap(i);};
  });
  stage.onpointerdown=function(e){
    if(!e.isPrimary||e.button!==0)return;
    stage.setPointerCapture(e.pointerId);
    drag=e;
  };
  stage.onpointercancel=function(){drag=null;};
  stage.onpointerup=function(e){
    if(!drag||drag.pointerId!==e.pointerId)return;
    var dx=e.clientX-drag.clientX,dy=e.clientY-drag.clientY;
    drag=null;
    if(Math.abs(dx)<45||Math.abs(dx)<1.4*Math.abs(dy))return;
    selectMap(1-mapIndex);
  };
  $('satellite').onclick=function(){
    satellite.showModal();
    setPlaying(true);
    selectMap(0);
    loadScans();
  };
  satellite.onclose=clearMap;

  $('track').innerHTML=Solarium.horizon(Solarium.point,22);
  var nowPoint=Solarium.point(.22),tonightPoint=Solarium.point(.92);
  $('now').style.left=100*nowPoint.x+'%';
  $('now').style.top=100*nowPoint.y+'%';
  $('tonight').style.left=100*tonightPoint.x+'%';
  $('tonight').style.top=100*tonightPoint.y+'%';
  $('photo').onerror=function(){this.hidden=true;};
  $('photo').onload=function(){this.hidden=false;};

  function dinner(){
    var meal=d.plan&&d.plan.tonight,src=meal&&meal.thumb,link=$('tonight');
    if(src&&/themealdb/.test(src))src+='/medium';
    if(!src){$('photo').hidden=true;$('photo').removeAttribute('src');}
    else if($('photo').getAttribute('src')!==src){
      $('photo').hidden=true;$('photo').src=src;
    }
    link.href=meal?HV.SCREENS.dinner:HV.SCREENS.meals;
    link.setAttribute('aria-label',meal?'Tonight: '+meal.name:'Plan dinner');
  }
  function refreshDock(){
    Solarium.homeContext(d,failed,HV.now().getTime());
  }

  function condition(c){
    if(c==null)return '';
    if(c<=1)return 'Clear';
    if(c===2)return 'Partly Cloudy';
    if(c===3)return 'Cloudy';
    if(c===45||c===48)return 'Fog';
    if((c>=71&&c<=77)||c===85||c===86)return 'Snow';
    if(c>=95)return 'Storms';
    return c>=51&&c<=57?'Drizzle':'Rain';
  }
  function indoor(w){
    var items=d.ha&&d.ha.items||[],celsius=HV.cfg.temp_unit==='C';
    for(var i=0;i<items.length;i++){
      var x=items[i];
      if(x.avail===false||x.kind!=='sensor'||!(x.dc==='temperature'||/temp/i.test(x.id)))continue;
      var n=parseFloat(x.state);
      if(!isFinite(n))continue;
      if(celsius&&/F/.test(x.state))n=(n-32)*5/9;
      if(!celsius&&/C/.test(x.state))n=n*9/5+32;
      var rain=w.nowcast,wet=rain&&rain.state!=='dry'||w.code>=51;
      var cooler=!wet&&w.temp_f>=(celsius?15.6:60)&&w.temp_f<=n-(celsius?1.67:3);
      return {text:'Indoor '+Math.round(n)+'°',cooler:cooler};
    }
    return null;
  }
  var sky=document.querySelector('.sky');
  function weather(){
    var w=d.frame&&d.frame.weather,ready=w&&w.temp_f!=null;
    text('temp',ready?Math.round(w.temp_f)+'°':'–°');
    var range=[];
    if(ready&&w.hi_f!=null)range.push('H '+Math.round(Math.max(w.temp_f,w.hi_f))+'°');
    if(ready&&w.lo_f!=null)range.push('L '+Math.round(Math.min(w.temp_f,w.lo_f))+'°');
    text('conditions',ready?[condition(w.code),range.join('  ')].filter(Boolean).join(' · '):
      failed.frame||d.frame?'Forecast unavailable':'Weather');
    var ind=ready?indoor(w):null;
    var stale=d.frame&&(d.frame.stale||(d.frame.warnings||[]).length);
    var next={scene:sky.dataset.scene,sunny:sky.dataset.sunny};
    Solarium.applySky(next,w,HV.cfg.temp_unit,stale);
    Solarium.showSky(sky,next);
    if(w)Solarium.lightSky(sky,w,HV.local());
    var showCooler=!!(ready&&!stale&&ind&&ind.cooler);
    var indoorText=ready&&stale?'Last known forecast':ind&&!showCooler?ind.text:'';
    text('indoor',indoorText);
    $('indoor').hidden=!indoorText;
    $('cooler').hidden=!showCooler;
    forecastTrack(!stale&&w);
  }

  $('solar-time').prepend($('solar').querySelector('svg').cloneNode(true));
  var lastTrack='';
  function forecastTrack(w){
    var t=HV.local(),wall=key(t)+'T'+HV.pad(t.h)+':'+HV.pad(t.mi);
    var forecast=Solarium.horizonWeather(w||{},wall),sun=forecast.sun,rain=forecast.rain;
    var solar=$('solar'),note=$('rain'),n=w&&w.nowcast;
    var signature=JSON.stringify([forecast,n,rain.length?wall:null]);
    if(signature===lastTrack)return;
    lastTrack=signature;
    var detail=$('solar-time');
    detail.hidden=!sun;
    solar.hidden=!sun||sun.minute>360;
    var sunX=solar.hidden?null:future(sun.minute/360);
    if(sun){
      var hour=+sun.time.slice(0,2),time=((hour%12)||12)+sun.time.slice(2)+(hour<12?' AM':' PM');
      var label=(sun.rise?'Sunrise ':'Sunset ')+time;
      detail.classList.toggle('setting',!sun.rise);
      detail.setAttribute('aria-label',label);
      detail.querySelector('span').textContent=time;
      if(!solar.hidden){
        solar.style.left=100*sunX+'%';
        solar.style.top=100*Solarium.point(sunX).y+'%';
        solar.classList.toggle('setting',!sun.rise);
        solar.setAttribute('aria-label',label);
      }
    }
    // Label the start of each clock hour that contains forecast rain.
    var hours='';
    if(rain.length){
      for(var i=1;i<=6;i++){
        var minute=60*i-t.mi;
        if(!rain.some(function(r){return r.start<minute+60&&r.end>minute;}))continue;
        var h=(t.h+i)%24;
        var point=Solarium.point(future(minute/360));
        var nearSun=sunX!==null&&Math.abs(point.x-sunX)<.033;
        hours+='<span class="'+(nearSun?'near-sun':'')+'" style="left:'+100*point.x+'%;top:'+100*point.y+'%">'+
          (h%12||12)+'<small>'+(h<12?'AM':'PM')+'</small></span>';
      }
    }
    $('rain-hours').classList.toggle('wet',rain.length>0);
    $('rain-hours').innerHTML=hours;
    function duration(minutes){
      var h=Math.floor(minutes/60),m=minutes%60;
      return h?h+'h'+(m?' '+m+'m':''):m+'m';
    }
    var caption='';
    if(n&&n.state==='start')caption=n.mins>0?'Rain in '+duration(n.mins):'Rain starting now';
    if(n&&n.state==='stop')caption='Rain easing in '+duration(n.mins);
    if(n&&n.state==='rain')caption='Raining now';
    if(!caption&&rain.length){
      var mins=rain[0].start;
      caption=mins?'Rain in '+duration(mins):'Rain expected';
    }
    note.hidden=!caption;
    if(caption){
      // Keep the caption centered on the first shower across intensity changes.
      var end=rain.length?rain[0].end:0;
      for(var i=1;i<rain.length&&rain[i].start===end;i++)end=rain[i].end;
      var x=rain.length?future((rain[0].start+end)/720):.4;
      x=Math.max(.37,Math.min(.77,x));
      note.style.left=100*x+'%';
      // Clear the low side of the curve across the countdown's width.
      var edge=x<.5?Math.max(.3,x-.08):Math.min(.84,x+.08);
      note.style.top=100*Solarium.point(edge).y+'%';
      note.querySelector('span').textContent=caption;
    }
    var line=$('track').querySelector('svg'),old=$('wet');
    if(old)old.remove();
    if(!rain.length)return;
    // Follow the arc with Weather's fine, fading strokes. Reuse one SVG streak.
    var marks='';
    rain.forEach(function(r){
      var start=future(r.start/360),width=future(r.end/360)-start;
      var spacing=[0,10,6.5,4.5][r.level];
      var count=Math.max(1,Math.round(1000*width/spacing));
      for(var i=0;i<count;i++){
        var x=start+(i+.5)*width/count;
        marks+='<use href="#rain-streak" x="'+(1000*x).toFixed(1)+'" y="'+
          (13+100*Solarium.point(x).y).toFixed(1)+'"/>';
      }
    });
    line.insertAdjacentHTML('beforeend','<g id="wet"><defs>'+
      '<linearGradient id="rain-fade" x2="0" y2="1">'+
      '<stop stop-color="#c4e2ff" stop-opacity="0"/><stop offset=".2" stop-color="#c4e2ff" stop-opacity=".48"/><stop offset="1" stop-color="#c4e2ff" stop-opacity="0"/>'+
      '</linearGradient><path id="rain-streak" d="M0 0l-11 32" stroke="url(#rain-fade)" vector-effect="non-scaling-stroke"/>'+
      '</defs>'+marks+'</g>');
  }

  function onTimeline(e,now,todayKey){
    if(HV.isHoliday(e.cal)||e.all_day||!e.start)return false;
    var s=new Date(e.start),ms=s.getTime();
    if(!isFinite(ms))return false;
    // The six-hour track can cross midnight. Keep later-today previews too.
    if(ms>=now-HOUR&&ms<=now+6*HOUR)return true;
    if(ms>now&&key(HV.local(s))===todayKey)return true;
    if(ms<=now&&e.end){
      var en=new Date(e.end).getTime();
      if(isFinite(en)&&en>now)return true;
    }
    return false;
  }

  var lastPositions={};
  function agenda(now){
    var all=d.frame&&d.frame.calendar_events||[];
    var todayKey=key(HV.local(new Date(now)));
    var events=all.filter(function(e){return onTimeline(e,now,todayKey);});
    var span=Solarium.timeline(now,now+6*HOUR,events,{max:5,gap:0.19,pastMs:HOUR});
    // Reserve extra space for timer labels near an imminent event.
    timerSpace=span.markers.length?span.markers[0].fraction:Infinity;
    placeTimer();
    var html='',esc=HV.esc,positions={};
    (span.past||[]).forEach(function(mark){
      var x=past(mark.fraction),p=Solarium.point(x);
      var dot=Math.max(0,Math.min(100,(x-.052)/.13*100));
      var e=mark.event,start=new Date(e.start),end=e.end?new Date(e.end):null;
      var when=mark.ongoing
        ?'Now'+(end&&!isNaN(end.getTime())?' · until '+HV.hm(end)+(HV.ampm(end)!==HV.ampm()?' '+HV.ampm(end):''):'')
        :HV.hm(start)+(HV.ampm(start)!==HV.ampm()?' '+HV.ampm(start):'');
      html+='<a href="'+HV.SCREENS.calendar+'" class="event past'+(mark.ongoing?' ongoing':'')+
        '" style="top:'+100*p.y+'%;--dot:'+dot.toFixed(2)+'%"><b>'+when+'</b><span>'+esc(e.title)+'</span></a>';
    });
    span.markers.forEach(function(mark,i){
      var x=future(mark.fraction),p=Solarium.point(x),following=span.markers[i+1];
      var width=Math.min(.20,(following?future(following.fraction):.88)-x);
      var e=mark.event,start=new Date(e.start),mins=Math.ceil((start.getTime()-now)/60000);
      var pack=HV.packHit(e.title);
      if(pack&&e.title.toLowerCase().indexOf(pack.item.toLowerCase())!==-1)pack=null;
      var label=e.title;
      var when=HV.hm(start)+(HV.ampm(start)!==HV.ampm()?' '+HV.ampm(start):'');
      if(i===0&&mins<60){
        if(width<.15&&when.length<=5)when+=' · in '+mins+'m';
        else label+=' (in '+mins+'m)';
      }
      positions[e.start]={x:x,y:p.y};
      // Lift labels on the rising side so their right edge clears the arc.
      var lift=x<.5?17.2*(p.y-Solarium.point(Math.min(.5,x+width)).y):0;
      var soon=start.getTime()-now<15*60000;
      html+='<a href="'+HV.SCREENS.calendar+'" data-start="'+esc(e.start)+'" class="event'+(i===0?' next':'')+(soon?' soon':'')+
        '" style="--lift:'+lift.toFixed(2)+'vh;width:'+100*width+'%;left:'+100*x+'%;top:'+100*p.y+'%">'+
        '<b>'+when+'</b><span>'+esc(label)+'</span>'+(pack?'<small>'+esc(pack.item)+'</small>':'')+'</a>';
    });
    if(!span.markers.length){
      var next=span.next,start=next&&new Date(next.start);
      var missing=d.frame&&(d.frame.calendars||[]).some(function(cal){return cal.status!=='ok';});
      if(next){
        html+='<a class="later" href="'+HV.SCREENS.calendar+'"><b>'+esc(HV.dayWord(start,true)+' · '+at(start))+'</b><span>'+esc(next.title)+'</span></a>';
      }else if(!d.frame||missing){
        html+='<a class="later" href="'+HV.SCREENS.calendar+'"><b>Calendar</b><span>'+esc(d.frame?'Some calendars unavailable':status('frame'))+'</span></a>';
      }
    }
    if(span.overflow.length)html+='<a class="more" href="'+HV.SCREENS.calendar+'">+'+span.overflow.length+' more</a>';
    if(html!==lastAgenda){
      $('events').innerHTML=html;
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        $('events').querySelectorAll('[data-start]').forEach(function(el){
          var before=lastPositions[el.dataset.start],after=positions[el.dataset.start];
          if(!before||before.x===after.x||Math.abs(before.x-after.x)>.025)return;
          var dx=100*(before.x-after.x),dy=17.2*(before.y-after.y);
          el.animate([{transform:'translate('+dx+'vw,calc(-100% + '+dy+'vh))'},
            {transform:'translate(0,-100%)'}],{duration:900,easing:'ease-in-out'});
        });
      }
      lastPositions=positions;
      lastAgenda=html;
    }
    Solarium.homeContext(d,failed,now);
  }
  function clock(date){
    var t=HV.local(date);
    text('time',HV.hm(date));
    text('date',[HV.DAYS[t.dow]+' '+t.d+' '+HV.MONTHS[t.mo-1],HV.cfg.place].filter(Boolean).join(' · '));
  }
  function placeTimer(){
    var timers=HV.state.timers||[];
    $('now').classList.toggle('left',timerSpace<.12||timers.length>1||
      (timers.length===1&&((timers[0].label||'').length>5||timers[0].total>=3600)));
  }
  function tick(){
    clearTimeout(tickId);
    if(document.hidden)return;
    var now=HV.now(),ms=now.getTime(),minute=Math.floor(ms/60000);
    if(lastMinute!==minute){
      lastMinute=minute;
      clock(now);
      agenda(ms);
      // Switch the marker on the local minute boundary between forecast polls.
      if(d.frame&&d.frame.weather)Solarium.lightSky(sky,d.frame.weather,HV.local(now));
    }
    var timers=HV.timers(),first=timers[0],info=first&&HV.timerInfo(first);
    // Wake at the next displayed change, not every animation frame. HV.on
    // immediately reschedules this when a remote command changes the timer.
    var remaining=first&&!info.paused&&info.left*1000;
    var delay=remaining>0?(remaining%1000||1000):60000-ms%60000;
    tickId=setTimeout(tick,Math.ceil(delay)+5);
    var el=$('now'),left=first&&Math.ceil(info.left);
    if(!first&&!el.hasAttribute('data-running'))return;
    el.toggleAttribute('data-running',!!first);
    el.classList.toggle('done',!!first&&info.done);
    if(!first){el.removeAttribute('aria-describedby');$('progress').style.strokeDasharray='none';return;}
    if(!el.hasAttribute('aria-describedby'))el.setAttribute('aria-describedby','countdown');
    var time=HV.mmss(left);
    text('timer-name',first.label||'Timer');
    text('timer-extra',timers.length>1?' +'+(timers.length-1):'');
    text('remaining',info.done?'Done':info.paused?'Paused':time.length===4?'0'+time:time);
    $('progress').style.strokeDasharray=Math.max(0,Math.min(100,left/first.total*100))+' 100';
  }
  function sevColor(s){return /Extreme|Severe/.test(s)?'red':'orange';}
  // Include the weekday only for alerts ending on a different day.
  function untilDay(x){var t=HV.local(x);return key(t)===key(HV.local())?'':HV.DAYS[t.dow].slice(0,3)+' ';}
  function alertList(){
    var out=[];
    ((d.alerts&&d.alerts.alerts)||[]).forEach(function(a){var until=a.ends||a.expires,ud=until?new Date(until):null;
      out.push({kind:'alert',a:a,color:sevColor(a.severity),title:a.event,when:ud&&!isNaN(ud)?'Until '+untilDay(ud)+at(ud.getTime()):(a.severity||'Alert'),sub:a.areas||''});});
    ((d.storms&&d.storms.storms)||[]).forEach(function(s){if(!s.near)return;
      out.push({kind:'storm',s:s,color:/Hurricane/i.test(s.label)?'red':'orange',title:s.label+' '+s.name,when:(s.cat?s.cat+' \u00b7 ':'')+s.wind_mph+' mph',sub:s.dist_mi+' mi '+(s.dir||'')+' of home'});});
    // most urgent first: red before orange, alerts before storms (the server sorts alerts by severity already)
    return out.filter(function(x){return x.color==='red';}).concat(out.filter(function(x){return x.color!=='red';}));
  }
  var sheet=$('alert-details');
  sheet.onclick=function(e){if(e.target===sheet||e.target.closest('.hv-alert-close'))closeAlerts();};
  function para(t){   /* NWS text: "* WHAT...Minor flooding." blocks; single newlines are line wraps */
    return HV.esc(t).split(/\n\s*\n/).map(function(p){
      p=p.replace(/\n/g,' ').replace(/^\* ?([A-Z][A-Z ]+)\.\.\./,function(m,k){return '<b>'+k.charAt(0)+k.slice(1).toLowerCase()+':</b> ';});
      return '<p>'+p+'</p>';}).join('');
  }
  function closeAlerts(){if(sheet.open)sheet.close();}
  function openAlerts(){
    var L=alertList();if(!L.length)return;
    var h='';
    L.forEach(function(x){
      if(x.kind==='alert'){var a=x.a;
        h+='<section><div class="hv-alert-tag '+x.color+'">'+HV.esc(a.severity||'Alert')+'</div><h2>'+HV.esc(a.event)+'</h2>'+
          '<div class="hv-alert-meta">'+HV.esc(x.when)+(a.areas?' \u00b7 '+HV.esc(a.areas):'')+'</div>'+
          (a.headline?'<p class="hv-alert-head">'+HV.esc(a.headline.charAt(0)+a.headline.slice(1).toLowerCase())+'</p>':'')+
          para(a.description||'')+(a.instruction?'<p class="hv-alert-do">'+HV.esc(a.instruction)+'</p>':'')+'</section>';
      }else{var s=x.s;
        h+='<section><div class="hv-alert-tag '+x.color+'">Near home</div><h2>'+HV.esc(x.title)+'</h2>'+
          '<div class="hv-alert-meta">'+HV.esc(x.when)+' \u00b7 '+HV.esc(x.sub)+'</div>'+
          '<img class="sol-cone" src="/api/storms/cone/'+encodeURIComponent(s.id)+'.jpg" alt="Forecast cone"></section>';
      }
    });
    sheet.innerHTML='<button class="hv-alert-close">Close</button>'+h;
    sheet.scrollTop=0;
    sheet.showModal();
  }
  var SLEEP='input_boolean.sleepmode',sleepArm=0;
  function sleepItem(){var r=null;((d.ha&&d.ha.items)||[]).forEach(function(x){if(x.id===SLEEP)r=x;});return r;}
  function sleepWindow(){var t=HV.local();return (t.h===21&&t.mi>=30)||t.h>=22||t.h<3;}
  // Sleep Mode (9:30 PM - 3:00 AM): toggles a Home Assistant input_boolean; turning it on asks for a second tap
  function toggleSleep(){
    var it=sleepItem();if(!it||!sleepWindow()||it.avail===false)return;
    if(!it.on&&Date.now()-sleepArm>4000){sleepArm=Date.now();text('sleep','Tap again to confirm');setTimeout(sleepStatus,4000);return;}
    sleepArm=0;menu.close();var want=!it.on;it.on=want;sleepStatus();
    HV.post('/api/ha/action',{entity:SLEEP,action:want?'on':'off'}).then(function(){HV.toast(want?'Sleep mode on. Good night':'Sleep mode off');
      setTimeout(function(){HVJson('/api/ha/state').then(function(x){d.ha=x;sleepStatus();},function(){});},800);},
      function(e){it.on=!want;sleepStatus();HV.toast(e.message);});
  }
  function sleepStatus(){
    var it=sleepItem();
    $('sleep').hidden=!(it&&it.avail!==false&&sleepWindow());
    text('sleep',it&&it.on?'End Sleep mode':'Sleep mode');
  }

  var menu=$('menu');
  $('more').onclick=function(){
    $('kids').href=HV.SCREENS.standby+'?face='+(HV.local().h>=15?'kitty':'kittyam')+'&return=60';
    sleepArm=0;sleepStatus();menu.showModal();
  };
  menu.onclick=function(e){if(e.target===menu)menu.close();};
  $('sleep').onclick=toggleSleep;
  $('alert').onclick=openAlerts;
  function warnings(){
    var list=alertList(),storm=d.storms&&d.storms.storms&&d.storms.storms[0];
    $('alert').hidden=!list.length;
    if(list.length){
      $('alert').className=list[0].color;
      text('alert',list[0].title+(list.length>1?' +'+(list.length-1):''));
    }else closeAlerts();
    $('storm').hidden=!storm||storm.near;
    if(storm){
      $('storm').href=HV.SCREENS.weather+'?storm='+encodeURIComponent(storm.id);
      text('storm',storm.label+' '+storm.name);
    }
  }

  // Each source can paint independently; a slow calendar must not hold up an alert.
  function watch(name,path,paint){
    function load(){
      HVJson(path).then(function(data){
        failed[name]=false;d[name]=data;
      },function(){
        failed[name]=true;
        if(name!=='alerts'&&name!=='storms')d[name]=null;
      }).then(function(){
        setTimeout(load,name==='frame'?60000:30000);
        paint();
      });
    }
    load();
  }
  watch('frame','/api/frame',function(){weather();agenda(HV.now().getTime());});
  watch('shop','/api/meals/shopping',refreshDock);
  watch('plan','/api/meals/plan',function(){dinner();refreshDock();});
  watch('storms','/api/storms',warnings);
  if(HV.cfg.ha)watch('ha','/api/ha/state',weather);
  if(HV.cfg.ha_alerts)watch('alerts','/api/ha/alerts',warnings);
  HV.on(function(){placeTimer();tick();});
  document.addEventListener('visibilitychange',tick);
})();
