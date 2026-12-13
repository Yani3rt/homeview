/* HomeView Weather. Source: /api/frame (weather from Open-Meteo: now, hours24, days, sunrise/sunset; aqi). ES5. */
(function(){
  var esc=HV.esc,pad=HV.pad,DOW=HV.DAYS;
  var D={frame:null};
  var WU=HV.cfg.wind_unit||'mph',WUL={kmh:'km/h',ms:'m/s',kn:'kn'}[WU]||'mph';
  function key(o){return o.y+'-'+pad(o.mo)+'-'+pad(o.d);}
  function R(n){return Math.round(n);}
  function mins(s){return +s.slice(11,13)*60+(+s.slice(14,16));}
  function strTime(s){var h=+s.slice(11,13),m=+s.slice(14,16);return (h%12||12)+':'+pad(m)+' '+(h<12?'AM':'PM');}
  function dayName(k){var p=k.split('-');return DOW[new Date(Date.UTC(+p[0],+p[1]-1,+p[2])).getUTCDay()];}

  function wk(code,isDay){
    if(code==null)return ['unknown','Forecast'];
    if(code===0)return isDay?['sun','Clear']:['moon','Clear'];
    if(code===1)return isDay?['sun','Mostly clear']:['moon','Mostly clear'];
    if(code===2)return [isDay?'partly':'mooncloud','Partly cloudy'];
    if(code===3)return ['cloud','Cloudy'];
    if(code===45||code===48)return ['fog','Fog'];
    if(code>=51&&code<=57)return ['rain','Drizzle'];
    if(code>=61&&code<=67)return ['rain','Rain'];
    if(code>=71&&code<=77)return ['snow','Snow'];
    if(code>=80&&code<=82)return ['rain','Showers'];
    if(code===85||code===86)return ['snow','Snow showers'];
    if(code>=95)return ['storm','Thunderstorms'];
    return ['cloud','Cloudy'];
  }
  function sym(kind){
    var sun='<circle cx="12" cy="12" r="4" fill="#ffd36a" stroke="#ffd36a"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.1 2.1m11.4 11.4l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke="#ffd36a"/>';
    var cloud='<path d="M6 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.6-1.4A4.7 4.7 0 1 1 18 18Z" fill="#f2f6ff" stroke="#f2f6ff"/>';
    var moon='<path d="M18.8 16.7A8 8 0 0 1 7.3 5.2a8.2 8.2 0 1 0 11.5 11.5Z" fill="#fff0bd" stroke="#fff0bd"/>';
    var b=kind==='sun'?sun:kind==='moon'?moon:(kind==='partly'||kind==='mooncloud')?'<g transform="translate(-1,-3) scale(.8)">'+(kind==='partly'?sun:moon)+'</g>'+cloud:
      kind==='fog'?cloud+'<path d="M3 21h18M6 24h12" stroke="#d7e6f5"/>':kind==='rain'?cloud+'<path d="m7 21-1 2m7-2-1 2m7-2-1 2" stroke="#8fd0ff"/>':
      kind==='snow'?cloud+'<path d="M6 21v3m-1.5-1.5h3M13 21v3m-1.5-1.5h3M20 21v3m-1.5-1.5h3" stroke="#fff"/>':
      kind==='storm'?cloud+'<path d="m13 17-4 6h4l-2 4 7-7h-5l3-3Z" fill="#ffd36a" stroke="#ffd36a"/>':cloud;
    return '<svg viewBox="0 0 24 28" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+b+'</svg>';
  }
  function ic(p){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';}
  var drop=ic('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>');

  function uvWord(v){return v<3?'Low':v<6?'Moderate':v<8?'High':v<11?'Very high':'Extreme';}
  function uvNow(u,t){
    var hour=key(t)+'T'+pad(t.h)+':00',hours=u&&u.hours||[];
    for(var i=0;i<hours.length;i++)if(hours[i].t===hour)return hours[i].uv;
    return null;
  }
  /* Hurricane watch (/api/storms): "Hurricane Milton · Cat 3"; tap for NHC's 5-day cone, with a QR for the phone */
  function stormTitle(s){return s.label+' '+s.name+(s.cat?' \u00b7 Cat '+s.cat:'');}
  function advTime(iso){if(!iso)return '';var d=new Date(iso);if(isNaN(d))return '';return HV.dayWord(d)+' '+HV.hm(d)+' '+HV.ampm(d);}
  var coneEl=null;
  function openCone(s){
    if(!coneEl){coneEl=document.createElement('div');coneEl.className='hv-sheet wx-cone';document.body.appendChild(coneEl);
      coneEl.onclick=function(e){if(e.target.closest('.wx-cone-x'))closeCone();};}
    coneEl.innerHTML='<div class="cn-img"><img src="'+esc(s.cone)+'" alt="Forecast cone for '+esc(s.name)+'" onerror="this.parentNode.innerHTML=\'<span class=cn-none>The forecast map is not ready yet. Try again in a few minutes.</span>\'"></div>'+
      '<div class="cn-side"><h2>'+esc(stormTitle(s))+'</h2>'+
      '<div class="cn-l">'+s.wind_mph+' mph winds'+(s.pressure?' \u00b7 '+esc(s.pressure)+' mb':'')+'</div>'+
      '<div class="cn-l">'+s.dist_mi+' mi '+s.dir+' of '+esc(HV.cfg.place||'home')+'</div>'+
      '<div class="cn-l">'+esc(s.moving==='stationary'?'Stationary':'Moving '+s.moving)+'</div>'+
      '<div class="cn-s">Advisory '+esc(String(s.adv_num).replace(/^0+/,''))+(s.adv_time?' \u00b7 '+advTime(s.adv_time):'')+'</div>'+
      '<div class="cn-qr"><img src="/api/storms/qr/'+s.id+'.svg" alt=""><span>Full advisory and maps on your phone</span></div>'+
      '<button class="hv-pill wx-cone-x">Close</button></div>';
    coneEl.classList.add('on');
  }
  function closeCone(){if(coneEl)coneEl.classList.remove('on');}
  // Remember a local date, never an index: the week shifts at midnight.
  var selected=null;
  function selectDay(button){
    var date=button.dataset.day;
    selected=date===key(HV.local())?null:date;
    tide.setAttribute('aria-pressed','false');
    draw();
    var active=actions.querySelector('[aria-pressed="true"]');
    if(active)active.focus({preventScroll:true});
  }
  var scene=document.getElementById('forecast');
  var rail=document.getElementById('hours'),tide=document.getElementById('tide'),actions=document.getElementById('outlook');
  var tracks=[],failed=false,lastScene='',lastMetrics='',lastHours='',lastTide='';

  function deg(n){return n==null?'—':R(n)+'°';}
  function wind(w){
    if(w.wind_mph==null)return '—';
    var dir=w.wind_deg==null?'':' '+['N','NE','E','SE','S','SW','W','NW'][R(w.wind_deg/45)%8];
    return R(w.wind_mph)+' '+WUL+dir;
  }
  function metric(name,value){
    return '<span><small>'+name+'</small><span>'+value+'</span></span>';
  }
  // Draw only the exposed part of the sun or moon; the sky shows through
  // the outline of the foreground cloud.
  function outline(kind){
    var crescent='<path d="M10 4a8 8 0 1 0 10 11A8 8 0 0 1 10 4Z"/>';
    var cloud='<path d="M5 21a3.4 3.4 0 0 1-.2-6.8 5 5 0 0 1 9.5-.8A3.8 3.8 0 0 1 15 21Z"/>';
    var sun='<path d="M4.5 12.5A4.5 4.5 0 1 1 12 8M7 1v2M.7 3.7l1.5 1.5M-2 10h2m13-5 1.5-1.5"/>';
    var body=kind==='moon'?crescent:kind==='partly'?sun+'<g transform="translate(5 1)">'+cloud+'</g>':
      kind==='mooncloud'?'<path d="M11 8a7 7 0 0 1 4-7 7 7 0 0 0 8 9 7 7 0 0 1-4 3"/>'+cloud:null;
    if(!body)return sym(kind);
    return '<svg viewBox="0 0 24 26" fill="none" stroke-linecap="round">'+body+'</svg>';
  }
  function rainPct(n){return n==null?'—':R(n)+'%';}
  function arrow(step){
    return '<button class="wx-step" data-step="'+step+'" aria-label="'+(step>0?'Later':'Earlier')+' hours">'+
      ic('<path d="M9 4l8 8-8 8"/>')+'</button>';
  }
  // A native snap strip keeps the browser in charge of touch, momentum and
  // tap cancellation. Alternate the slope so the horizon joins at each seam.
  function hourlyArc(w,hours,t){
    var pages=[],forecast;
    function add(item){
      var index=Math.floor(item.slot/6);
      if(!pages[index])pages[index]=[];
      pages[index].push(item);
    }
    if(w.date){
      hours.forEach(function(x){add({slot:+x.t.slice(11,13),hour:x});});
    }else{
      forecast=Solarium.forecast(key(t)+'T'+pad(t.h)+':00',hours,w.nowcast);
      add({slot:0,hour:w});
      forecast.hours.forEach(add);
    }
    pages=pages.filter(Boolean);
    if(!pages.length)return '<div class="wx-load">Hourly forecast unavailable</div>';
    return pages.map(function(page,i){
      var flip=i%2,marks='',labels='';
      if(!tracks[i])tracks[i]=Solarium.horizon(Solarium.weatherPoint,null,'hourly-'+i);
      page.forEach(function(item){
        var x=item.hour,slot=item.slot,now=!w.date&&!slot,f=.095+(slot%6)*.162,hr=now?0:+x.t.slice(11,13);
        var pos='left:'+f*100+'%;top:'+Solarium.weatherPoint(flip?1-f:f).y*100+'%',kind=wk(x.code,x.is_day)[0];
        var pct=now?forecast.currentRain:x.precip_pct;
        var time=now?'Now':(hr%12||12)+(hr<12?' AM':' PM');
        if(slot&&hr===0)time=dayName(x.t.slice(0,10)).slice(0,3)+' · '+time;
        marks+='<i class="'+(now?'sun':'sol-dot')+'" style="'+pos+'"></i>';
        if(x.code!=null)marks+='<span class="wx-symbol icon-'+kind+'" style="'+pos+';animation-delay:'+(slot%6)*45+'ms">'+outline(kind)+'</span>';
        labels+='<span class="wx-hour" style="left:'+f*100+'%"><small>'+time+'</small>'+deg(x.temp_f)+
          '<span class="wx-chance'+(pct>0?' wet':'')+'">'+drop+rainPct(pct)+'</span></span>';
      });
      if(!i&&forecast&&forecast.rain!=null){
        var at=w.nowcast.at,minute=at?(mins(at)-60*t.h+1440)%1440:t.mi+forecast.rain;
        var f=.095+.162*minute/60;
        marks+='<i class="wx-rain" style="left:'+f*100+'%;top:'+Solarium.weatherPoint(f).y*100+'%"></i>';
      }
      return '<div class="wx-page" data-block="'+Math.floor(page[0].slot/6)+'"><div class="wx-arc">'+
        '<span class="sol-track">'+tracks[i]+marks+'</span>'+labels+'</div>'+
        (i?arrow(-1):'')+(i+1<pages.length?arrow(1):'')+'</div>';
    }).join('');
  }

  function tideLine(t,tides){
    var plot=Solarium.tide(tides,selected?selected+'T00:00':key(t)+'T'+pad(t.h)+':'+pad(t.mi));
    if(!plot)return '';
    var e=plot.event,high=e.type==='H',x=plot.points?plot.x*100:50;
    function label(event){
      var date=event.t.slice(0,10),prefix=date===(selected||key(t))?'':dayName(date).slice(0,3)+' ';
      var kind=tides.king&&tides.king.t===event.t?'Very high':event.type==='H'?'High':'Low';
      return kind+' tide '+prefix+strTime(event.t)+' · '+event.ft+' ft';
    }
    if(tide.getAttribute('aria-pressed')==='true'){
      var upcoming=tides.events.filter(function(item){return item.t>=e.t;}).slice(0,2);
      if(tides.king&&tides.king.t>upcoming[upcoming.length-1].t)upcoming.push(tides.king);
      var readings=upcoming.map(label);
      if(tides.water_f!=null)readings.push('Water '+deg(tides.water_f)+'F');
      return readings.map(function(text){return '<span>'+esc(text)+'</span>';}).join('');
    }
    return (plot.points?'<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+plot.points+'"/></svg>'+
      '<i style="left:'+x+'%;top:'+(25+50*plot.y)+'%"></i>':'')+
      '<span class="'+(high?'high':'low')+'" style="left:'+Math.min(86,Math.max(14,x))+'%">'+esc(label(e))+'</span>';
  }

  function weekStrip(w,aq,t){
    var days=(w.days||[]).slice(0,7),lows=[],highs=[];
    days.forEach(function(d){
      if(d.lo_f!=null&&d.hi_f!=null){lows.push(d.lo_f);highs.push(d.hi_f);}
    });
    var min=Math.min.apply(null,lows),span=Math.max(1,Math.max.apply(null,highs)-min);
    var week=days.map(function(d){
      var k=wk(d.code,true),bar='';
      if(d.hi_f!=null&&d.lo_f!=null){
        var size=Math.max(6,100*(d.hi_f-d.lo_f)/span);
        var start=Math.min(100-size,100*(d.lo_f-min)/span);
        bar='<i style="left:'+start+'%;width:'+size+'%"></i>';
      }
      return '<button class="wx-day" data-day="'+d.date+'" aria-pressed="'+(d.date===(selected||key(t)))+'" aria-label="'+dayName(d.date)+', '+k[1]+', high '+deg(d.hi_f)+', low '+deg(d.lo_f)+'">'+
        '<small>'+(d.date===key(t)?'Today':dayName(d.date).slice(0,3))+'</small><span class="wx-icon">'+(d.code==null?'—':outline(k[0]))+'</span>'+
        '<span>'+deg(d.hi_f)+'<span class="wx-low"> / '+deg(d.lo_f)+'</span></span><span class="wx-range">'+bar+'</span></button>';
    }).join('');
    var uv=w.date?w.uv_max:uvNow(w.uv,t),band=aq&&aq.band||'';
    var air=aq&&aq.us_aqi!=null?R(aq.us_aqi)+' '+band.charAt(0).toUpperCase()+band.slice(1):'—';
    var source='Open-Meteo'+(tide.hidden?'':' · NOAA');
    return '<div class="wx-week">'+(week||'<span>Extended forecast unavailable</span>')+'</div>'+
      '<div class="wx-metrics">'+metric('Sunset',w.sunset?strTime(w.sunset):'—')+
      metric(w.date?'Peak wind':'Wind',wind(w))+metric(w.date?'Peak UV':'UV',uv==null?'—':R(uv)+' '+uvWord(R(uv)))+
      (w.date?metric('Sunrise',w.sunrise?strTime(w.sunrise):'—'):metric('AQI',esc(air)))+
      '<span class="wx-credit">'+source+'</span></div>';
  }

  var renderedDate=null;
  function draw(){
    var f=D.frame,w=f&&f.weather,t=HV.local();
    if(!w||w.temp_f==null){
      scene.innerHTML='<div class="wx-load">'+(failed||f?'Forecast unavailable':'Loading weather')+'</div>';
      actions.innerHTML=rail.innerHTML=tide.innerHTML='';tide.hidden=true;
      rail.classList.remove('with-tides');lastScene=lastMetrics=lastHours=lastTide='';return;
    }
    var day=selected&&selected!==key(t)&&(w.days||[]).find(function(d){return d.date===selected;});
    if(!day)selected=null;
    var stale=failed||f.stale,tides=D.tides;
    // A future day's summary represents daytime. Only Today uses the live nowcast.
    var sky=scene.parentNode.dataset,current=Solarium.currentSky;
    Solarium.applySky(current,w,HV.cfg.temp_unit,stale||(f.warnings||[]).length);
    if(day){
      Solarium.applySky(sky,{code:day.code,temp_f:day.hi_f,is_day:1},HV.cfg.temp_unit);
    }else{
      if(current.sunny)sky.sunny=current.sunny;
      else delete sky.sunny;
      sky.scene=current.scene;
    }
    var hours=(day?day.hours||[]:w.hours24||w.hourly||[]).filter(function(x){return x&&x.t&&x.temp_f!=null;});
    var data,temperature,summary,liveInfo='';
    if(day){
      var peak=null;
      hours.forEach(function(x){if(x.wind!=null&&(peak==null||x.wind>peak))peak=x.wind;});
      data=Object.assign({},day,{days:w.days,is_day:1,wind_mph:peak});
      var prediction=tides&&tides.enabled&&tides.days&&tides.days[selected];
      tides=prediction&&prediction.events.length?Object.assign({enabled:true},prediction):null;
      temperature=deg(day.hi_f)+'<span class="wx-min"> / '+deg(day.lo_f)+'</span>';
      summary=day.precip_pct==null?'':drop+rainPct(day.precip_pct);
      if(stale)summary+=(summary?' · ':'')+'Saved forecast';
    }else{
      data=Object.assign({},w,{nowcast:stale?null:w.nowcast});
      if(data.hi_f!=null)data.hi_f=Math.max(data.hi_f,data.temp_f);
      if(data.lo_f!=null)data.lo_f=Math.min(data.lo_f,data.temp_f);
      temperature=deg(w.temp_f);
      summary='H '+deg(data.hi_f)+'&emsp;L '+deg(data.lo_f);
      var n=data.nowcast,headline='';
      if(stale)headline='Saved forecast';
      else if(n&&n.state==='start'&&typeof n.mins==='number'&&n.mins>=0)headline=n.mins?'Rain in '+n.mins+' min':'Rain starting';
      else if(n&&(n.state==='rain'||n.state==='stop'))headline='Raining now';
      else if(w.feels_f!=null)headline='Feels like '+deg(w.feels_f);
      var place=(HV.cfg.place?esc(HV.cfg.place)+'&ensp; · &ensp;':'')+t.d+' '+HV.MONTHS[t.mo-1];
      liveInfo='<span class="wx-place"><span id="headline">'+esc(headline)+'</span><small>'+place+'</small></span>';
    }
    var out='<div class="wx-current"><span class="wx-degrees">'+temperature+'</span>'+
      '<span class="wx-conditions">'+wk(data.code,data.is_day)[1]+(summary?'<small>'+summary+'</small>':'')+'</span>'+
      liveInfo+'</div>';
    var line=tideLine(t,tides);
    if(line!==lastTide){
      tide.hidden=!line;tide.innerHTML=line;lastTide=line;
      rail.classList.toggle('with-tides',!!line);
    }
    var panel=hourlyArc(data,hours,t),metrics=weekStrip(data,f.aqi,t);
    if(lastHours!==panel||selected!==renderedDate){
      var page=R(rail.scrollLeft/rail.clientWidth)||0;
      rail.innerHTML=panel;lastHours=panel;
      if(selected!==renderedDate){
        var morning=selected&&rail.querySelector('[data-block="1"]');
        rail.scrollLeft=morning?morning.offsetLeft:0;
        renderedDate=selected;
      }else rail.scrollLeft=page*rail.clientWidth;
    }
    if(lastScene!==out){scene.innerHTML=out;lastScene=out;}
    if(lastMetrics!==metrics){lastMetrics=metrics;actions.innerHTML=metrics;}
  }
  tide.onclick=function(){
    tide.setAttribute('aria-pressed',tide.getAttribute('aria-pressed')==='true'?'false':'true');
    draw();
  };
  actions.onclick=function(e){
    var day=e.target.closest('[data-day]');
    if(day)selectDay(day);
  };
  rail.onclick=function(e){
    var step=e.target.closest('[data-step]');
    if(step){
      var page=step.parentNode,target=+step.dataset.step>0?page.nextElementSibling:page.previousElementSibling;
      if(target)rail.scrollTo({left:target.offsetLeft,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
  };

  function loadF(){HVJson('/api/frame').then(function(d){failed=false;D.frame=d;draw();},function(){failed=true;draw();});}
  function loadT(){HVJson('/api/tides').then(function(d){D.tides=d;draw();},function(){});}
  // ?storm=<id> (the launcher's storm button) opens that storm's cone once the list is in; ?storm=1 the nearest
  var askStorm=(location.search.match(/[?&]storm=([^&]+)/)||[])[1];
  function loadS(){
    HVJson('/api/storms').then(function(d){
      var storms=d.storms||[],status=document.querySelector('.sol-head>div');
      Array.prototype.forEach.call(status.querySelectorAll('[data-storm]'),function(el){el.remove();});
      storms.slice(0,2).forEach(function(storm){
        var button=document.createElement('button');
        button.dataset.storm=storm.id;
        button.textContent=stormTitle(storm);
        button.onclick=function(){openCone(storm);};
        status.appendChild(button);
      });
      if(askStorm&&storms.length){
        var id=decodeURIComponent(askStorm);
        openCone(storms.find(function(s){return s.id===id;})||storms[0]);
      }
      askStorm=null;
    },function(){});
  }
  HV.solariumHeader({title:'Weather',showBrand:false,onMinute:draw});
  loadF();loadT();loadS();setInterval(loadF,30000);setInterval(loadT,600000);setInterval(loadS,300000);
})();
