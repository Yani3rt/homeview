/* Solarium. The sun is fixed at Now; the right-hand side shows the next three hours. */
(function(){
  'use strict';
  var HOUR=3600000, d={}, failed={}, lastMinute=-1, lastAgenda='', timerSpace=Infinity, tickId;
  // Leave a clear zone for the sun and timer. The next three hours then
  // occupy 30% of the frame, at a constant ten percent per hour.
  function future(fraction){return .59+.30*fraction;}
  function $(id){return document.getElementById(id);}
  function text(id,value){
    var node=$(id);
    if(node.textContent!==value)node.textContent=value;
  }
  function key(t){return t.y+'-'+HV.pad(t.mo)+'-'+HV.pad(t.d);}
  function at(ms){var date=new Date(ms);return HV.hm(date)+' '+HV.ampm(date);}
  function status(name){return failed[name]?'Unavailable':'Loading…';}

  HV.solariumShell({active:'launcher',more:$('more')}).appendChild($('summaries').content);
  $('track').innerHTML=Solarium.horizon();
  $('photo').onerror=function(){this.hidden=true;};
  $('photo').onload=function(){this.hidden=false;};

  function dinner(){
    var meal=d.plan&&d.plan.tonight,src=meal&&meal.thumb;
    if(src&&/themealdb/.test(src))src+='/medium';
    if(!src){$('photo').hidden=true;$('photo').removeAttribute('src');}
    else if($('photo').getAttribute('src')!==src){
      $('photo').hidden=true;$('photo').src=src;
    }
    text('dinner',meal?meal.name+(meal.total_time?' · '+meal.total_time:''):d.plan?'Plan dinner':status('plan'));
    $('dinner').closest('a').href=meal?HV.SCREENS.dinner:HV.SCREENS.meals;
  }
  function shopping(){
    var shop=d.shop;
    text('quantity','Shopping'+(shop?' · '+shop.left:''));
    var items=shop?shop.items.filter(function(item){return !item.checked;}):[];
    text('shopping',!shop?status('shop'):items.length?items.slice(0,3).map(function(item){
      return item.name+(item.qty>1?' ('+item.qty+')':'');
    }).join(' · '):shop.items.length?'All checked off':'Add an item');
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
      return 'Indoor '+Math.round(n)+'°'+(cooler?' · Cooler outside':'');
    }
    return '';
  }
  function weather(){
    var w=d.frame&&d.frame.weather,ready=w&&w.temp_f!=null;
    text('temp',ready?Math.round(w.temp_f)+'°':'–°');
    var range=[];
    if(ready&&w.hi_f!=null)range.push('H '+Math.round(Math.max(w.temp_f,w.hi_f))+'°');
    if(ready&&w.lo_f!=null)range.push('L '+Math.round(Math.min(w.temp_f,w.lo_f))+'°');
    text('conditions',ready?[condition(w.code),range.join('  ')].filter(Boolean).join(' · '):
      failed.frame||d.frame?'Forecast unavailable':'Weather');
    text('indoor',ready?indoor(w):'');
    var stale=d.frame&&(d.frame.stale||(d.frame.warnings||[]).length);
    if(ready&&stale)text('indoor','Last known forecast');
    var n=!stale&&w&&w.nowcast,caption='';
    if(n&&n.state==='start')caption=n.mins>0?'Rain in '+n.mins+'m':'Rain starting now';
    if(n&&n.state==='stop')caption='Rain easing in '+n.mins+'m';
    if(n&&n.state==='rain')caption='Raining now';
    $('rain').hidden=!caption;
    if(caption){
      var p=Solarium.point(future(Math.min(120,Math.max(0,n.mins||0))/180));
      $('rain').style.left=100*p.x+'%';$('rain').style.top=100*p.y+'%';
      $('rain').querySelector('span').textContent=caption;
    }
  }

  function agenda(now){
    var all=d.frame&&d.frame.calendar_events||[];
    var events=all.filter(function(e){return !HV.isHoliday(e.cal);});
    var span=Solarium.timeline(now,now+3*HOUR,events);
    // Reserve extra space for timer labels near an imminent event.
    timerSpace=span.markers.length?span.markers[0].fraction:Infinity;
    placeTimer();
    var html='',esc=HV.esc;
    span.markers.forEach(function(mark,i){
      var x=future(mark.fraction),p=Solarium.point(x),following=span.markers[i+1];
      var width=Math.min(.22,(following?future(following.fraction):.99)-x);
      var e=mark.event,start=new Date(e.start),mins=Math.ceil((start.getTime()-now)/60000);
      var pack=HV.packHit(e.title);
      if(pack&&e.title.toLowerCase().indexOf(pack.item.toLowerCase())!==-1)pack=null;
      var label=e.title;
      var when=HV.hm(start)+(HV.ampm(start)!==HV.ampm()?' '+HV.ampm(start):'');
      if(i===0&&mins<60){
        if(width<.15&&when.length<=5)when+=' · in '+mins+'m';
        else label+=' (in '+mins+'m)';
      }
      html+='<a href="'+HV.SCREENS.calendar+'" class="event'+(i===0?' next':'')+
        '" style="width:'+100*width+'%;left:'+100*x+'%;top:'+100*p.y+'%">'+
        '<b>'+when+'</b><span>'+esc(label)+'</span>'+(pack?'<small>'+esc(pack.item)+'</small>':'')+'</a>';
    });
    if(!span.markers.length){
      var next=span.next,start=next&&new Date(next.start);
      var missing=d.frame&&(d.frame.calendars||[]).some(function(cal){return cal.status!=='ok';});
      var heading='Calendar',title=status('frame');
      if(next){
        heading=HV.dayWord(start,true)+' · '+at(start);
        title=next.title;
      }else if(d.frame){
        title=missing?'Some calendars unavailable':'No upcoming events';
      }
      html='<a class="later" href="'+HV.SCREENS.calendar+'"><b>'+esc(heading)+'</b><span>'+esc(title)+'</span></a>';
    }
    if(span.overflow.length)html+='<a class="more" href="'+HV.SCREENS.calendar+'">+'+span.overflow.length+' more</a>';
    if(html!==lastAgenda){$('events').innerHTML=html;lastAgenda=html;}
  }
  function clock(date){
    var t=HV.local(date);
    text('time',HV.hm(date));
    text('date',[HV.ampm(date),HV.DAYS[t.dow]+' '+t.d+' '+HV.MONTHS[t.mo-1],HV.cfg.place].filter(Boolean).join(' · '));
  }
  function placeTimer(){
    var timers=HV.state.timers||[];
    $('now').classList.toggle('left',timerSpace<.09||timers.length>1||
      (timers.length===1&&((timers[0].label||'').length>5||timers[0].total>=3600)));
  }
  function tick(){
    clearTimeout(tickId);
    if(document.hidden)return;
    var now=HV.now(),ms=now.getTime(),minute=Math.floor(ms/60000);
    if(lastMinute!==minute){lastMinute=minute;clock(now);agenda(ms);}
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
    var action=first?first.label+(info.done?' done, tap to stop':info.paused?' paused':' timer'):'Start timer';
    if(el.getAttribute('aria-label')!==action)el.setAttribute('aria-label',action);
    if(!first){$('progress').style.strokeDasharray='none';return;}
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
        setTimeout(load,30000);
        paint();
      });
    }
    load();
  }
  watch('frame','/api/frame',function(){weather();agenda(HV.now().getTime());});
  watch('shop','/api/meals/shopping',shopping);
  watch('plan','/api/meals/plan',dinner);
  watch('storms','/api/storms',warnings);
  if(HV.cfg.ha)watch('ha','/api/ha/state',weather);
  if(HV.cfg.ha_alerts)watch('alerts','/api/ha/alerts',warnings);
  HV.on(function(){placeTimer();tick();});
  document.addEventListener('visibilitychange',tick);
})();
