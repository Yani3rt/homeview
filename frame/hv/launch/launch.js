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
      return {text:'Indoor '+Math.round(n)+'°',cooler:cooler};
    }
    return null;
  }
  var sky=document.querySelector('.sky');
  // The forecast gives wall-clock times in the same zone as HV.local().
  var ambient=sky.querySelector('.ambient');
  function daylight(w){
    function minutes(value){
      var match=/T(\d\d):(\d\d)/.exec(value);
      return match?Number(match[1])*60+Number(match[2]):NaN;
    }
    var rise=minutes(w.sunrise),set=minutes(w.sunset);
    if(!(set>rise))return;
    var t=HV.local(),now=t.h*60+t.mi;
    var fromRise=now-rise,toSet=set-now,edge=Math.min(fromRise,toSet);
    var warm=Math.max(0,1-Math.abs(edge-20)/85);
    var twilight=Math.max(0,1-Math.abs(edge+8)/44);
    var day=Math.min(1,Math.max(0,edge/100));
    var afternoon=(now-rise)/(set-rise);
    ambient.style.setProperty('--light',fromRise<toSet?'255,157,111':'255,165,62');
    ambient.style.setProperty('--warm',warm*.32);
    ambient.style.setProperty('--rose',twilight*.34);
    ambient.style.setProperty('--blue',day*Math.max(0,1-afternoon*2)*.22);
    ambient.style.setProperty('--bright',day*Math.min(1,afternoon*2)*.13);
    ambient.toggleAttribute('data-day',edge>=0);
  }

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
    if(w)daylight(w);
    var showCooler=!!(ready&&!stale&&ind&&ind.cooler);
    var indoorText=ready&&stale?'Last known forecast':ind&&!showCooler?ind.text:'';
    text('indoor',indoorText);
    $('indoor').hidden=!indoorText;
    $('cooler').hidden=!showCooler;
    var n=!stale&&w&&w.nowcast,caption='';
    if(n&&n.state==='start')caption=n.mins>0?'Rain in '+n.mins+'m':'Rain starting now';
    if(n&&n.state==='stop')caption='Rain easing in '+n.mins+'m';
    if(n&&n.state==='rain')caption='Raining now';
    $('rain').hidden=!caption;
    if(caption){
      var p=Solarium.point(future(Math.min(120,Math.max(0,n.mins||0))/360));
      $('rain').style.left=100*p.x+'%';$('rain').style.top=100*p.y+'%';
      $('rain').querySelector('span').textContent=caption;
    }
  }

  function isFamily(cal){return cal==='family'||HV.calName(cal).toLowerCase()==='family';}

  function upcoming(now){
    var link=$('upcoming-link'),more=$('next-more');
    if(!d.frame){
      if(link.getAttribute('href')!==HV.SCREENS.calendar)link.href=HV.SCREENS.calendar;
      text('next-day','Up next');
      text('next-events',status('frame'));
      more.hidden=true;
      return;
    }
    var todayKey=key(HV.local(new Date(now)));
    var family=(d.frame.calendar_events||[]).filter(function(e){return isFamily(e.cal);});
    var next=Solarium.nextDay(todayKey,family,function(v){
      return key(HV.local(v instanceof Date?v:new Date(v)));
    },{includeTodayAllDay:true});
    var href=next?HV.SCREENS.calendar+'?open='+next.offset:HV.SCREENS.calendar;
    if(link.getAttribute('href')!==href)link.href=href;
    if(next){
      var allDay=next.items.filter(function(e){return !!e.all_day;});
      var label=next.offset===0?'Today':next.offset===1?'Tomorrow':HV.DAYS[next.dow].slice(0,3)+' '+HV.MONTHS[next.mo-1].slice(0,3)+' '+next.d;
      if(allDay.length){
        var extra=allDay.length-1;
        text('next-day',label);
        text('next-events',allDay[0].title);
        more.hidden=!extra;
        if(extra)text('next-more','+'+extra);
      }else{
        text('next-day',label+(next.items.length>1?' · '+next.items.length:''));
        text('next-events',next.items.slice(0,3).map(function(e){
          return at(new Date(e.start).getTime())+' '+e.title;
        }).join(' · '));
        more.hidden=true;
      }
      return;
    }
    var missing=(d.frame.calendars||[]).some(function(cal){
      return (isFamily(cal.key)||(cal.name&&cal.name.toLowerCase()==='family'))&&cal.status!=='ok';
    });
    text('next-day','Up next');
    text('next-events',missing?'Family calendar unavailable':'Nothing planned');
    more.hidden=true;
  }

  function isTodayTimed(e,now,todayKey){
    if(HV.isHoliday(e.cal)||e.all_day||!e.start)return false;
    var s=new Date(e.start),ms=s.getTime();
    if(!isFinite(ms))return false;
    if(key(HV.local(s))===todayKey)return true;
    if(ms<=now&&e.end){
      var en=new Date(e.end).getTime();
      if(isFinite(en)&&en>now)return true;
    }
    return false;
  }

  function agenda(now){
    var all=d.frame&&d.frame.calendar_events||[];
    var todayKey=key(HV.local(new Date(now)));
    var events=all.filter(function(e){return isTodayTimed(e,now,todayKey);});
    var span=Solarium.timeline(now,now+6*HOUR,events,{max:5,gap:0.19,pastMs:HOUR});
    // Reserve extra space for timer labels near an imminent event.
    timerSpace=span.markers.length?span.markers[0].fraction:Infinity;
    placeTimer();
    var html='',esc=HV.esc;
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
      html+='<a href="'+HV.SCREENS.calendar+'" class="event'+(i===0?' next':'')+
        '" style="width:'+100*width+'%;left:'+100*x+'%;top:'+100*p.y+'%">'+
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
    if(html!==lastAgenda){$('events').innerHTML=html;lastAgenda=html;}
    upcoming(now);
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
  watch('shop','/api/meals/shopping',shopping);
  watch('plan','/api/meals/plan',dinner);
  watch('storms','/api/storms',warnings);
  if(HV.cfg.ha)watch('ha','/api/ha/state',weather);
  if(HV.cfg.ha_alerts)watch('alerts','/api/ha/alerts',warnings);
  HV.on(function(){placeTimer();tick();});
  document.addEventListener('visibilitychange',tick);
})();
