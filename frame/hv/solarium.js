/* Normalized coordinates, independent of the panel's aspect ratio. */
(function(){
  'use strict';
  function skyScene(w,unit,stale){
    if(!w)return 'sunny';
    var code=w.code,rain=!stale&&w.nowcast;
    var night=w.is_day===0||w.is_day===false;
    var coldScene=night?'cold-night':'cold';
    if(code>=95)return 'storm';
    if((code>=71&&code<=77)||code===85||code===86)return coldScene;
    // A "stop" forecast means it is already raining.
    if(code>=51||(rain&&(rain.state==='rain'||rain.state==='stop'||
        (rain.state==='start'&&rain.mins===0))))return 'rain';
    var cold=unit==='C'?(70-32)*5/9:70;
    if(w.temp_f!=null&&w.temp_f<cold)return coldScene;
    if(night&&(code==null||code<=1))return 'night';
    if(code>=2)return 'cloud';
    return 'sunny';
  }

  var sunnySkies=['lagoon','honey','palm'];
  function applySky(state,w,unit,stale){
    if(!w)return;
    var scene=skyScene(w,unit,stale);
    if(state.scene===scene)return;
    if(scene==='sunny'){
      state.sunny=sunnySkies[Math.floor(Math.random()*sunnySkies.length)];
    }else delete state.sunny;
    state.scene=scene;
  }

  // Home and Today's forecast use the same local light. A later day's
  // forecast represents midday, even when opened after dark.
  var currentLight=null;
  function lightSky(sky,w,t,forecast){
    function minutes(value){
      var match=/T(\d\d):(\d\d)/.exec(value);
      return match?Number(match[1])*60+Number(match[2]):NaN;
    }
    var rise=minutes(w.sunrise),set=minutes(w.sunset);
    if(!(set>rise))return;
    var now=forecast?(rise+set)/2:t.h*60+t.mi;
    var morning=now<(rise+set)/2,edge=Math.min(now-rise,set-now);
    function peak(center,width){return Math.max(0,1-Math.abs(edge-center)/width);}
    var day=Math.min(1,Math.max(0,edge/100));
    var light={
      day:now>=rise&&now<set, dawn:morning,
      gold:peak(28,78), rose:peak(-3,39), violet:peak(-19,42),
      blue:day*Math.max(0,1-2*(now-rise)/(set-rise)), bright:day
    };
    if(!forecast)currentLight=light;
    paintLight(sky,light);
  }

  function paintLight(sky,light){
    var layer=sky.querySelector('.ambient');
    layer.toggleAttribute('data-day',light.day);
    layer.toggleAttribute('data-night',!light.day);
    layer.toggleAttribute('data-dawn',light.dawn);
    ['gold','rose','violet','blue','bright'].forEach(function(name){
      layer.style.setProperty('--'+name,Number(light[name]).toFixed(3));
    });
  }

  // One sky per page. Discard late image loads when a different day is selected.
  var pendingSky=null;
  function showSky(sky,next){
    var scene=next.scene,sunny=next.sunny,key=sunny||scene;
    if(!scene)return;
    if(sky.dataset.scene===scene&&sky.dataset.sunny===sunny){
      pendingSky=null;
      return;
    }
    function paint(){
      if(sunny)sky.dataset.sunny=sunny;
      else delete sky.dataset.sunny;
      sky.dataset.scene=scene;
    }
    if(!sky.dataset.scene){paint();return;}
    if(pendingSky&&pendingSky.key===key)return;
    var image=new Image();
    pendingSky={key:key,image:image};
    image.src='/frame/hv/launch/skies/'+key+'.webp'+(key==='cold'?'?v=2':'');
    image.decode().then(function(){
      if(!pendingSky||pendingSky.image!==image)return;
      pendingSky=null;
      var previous=sky.querySelector('.previous-sky');
      if(previous)previous.remove();
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        var layer=document.createElement('div');
        layer.className='previous-sky';
        layer.style.background=getComputedStyle(sky).background;
        sky.prepend(layer);
        // Give the browser a frame to rasterize both backgrounds before blending.
        requestAnimationFrame(function(){
          requestAnimationFrame(function(){
            if(!layer.isConnected)return;
            layer.animate([{opacity:1},{opacity:0}],{
              duration:450,easing:'ease-out',fill:'forwards'
            }).onfinish=function(){layer.remove();};
          });
        });
      }
      paint();
    },function(){
      if(pendingSky&&pendingSky.image===image)pendingSky=null;
    });
  }

  // Keep the last live scene for this tab across any number of intervening screens.
  function shareSky(sky,canBrowseForecasts){
    var state=sky.dataset;
    function restore(){
      try{
        var saved=JSON.parse(sessionStorage.getItem('hv-current-sky'));
        if(!saved||!saved.scene)return;
        if(saved.sunny)state.sunny=saved.sunny;
        else delete state.sunny;
        state.scene=saved.scene;
        if(saved.light){
          currentLight=saved.light;
          paintLight(sky,currentLight);
        }
      }catch(e){}
    }
    restore();
    // Weather can display another day's forecast while tracking today's sky.
    var current=canBrowseForecasts?{scene:state.scene,sunny:state.sunny}:state;
    window.addEventListener('pagehide',function(){
      if(!current.scene)return;
      try{
        sessionStorage.setItem('hv-current-sky',JSON.stringify({
          scene:current.scene,sunny:current.sunny,light:currentLight
        }));
      }catch(e){}
    });
    window.addEventListener('pageshow',function(e){if(e.persisted&&current===state)restore();});
    return current;
  }

  function point(fraction){
    return {x:fraction,y:(1+Math.cos(fraction*2*Math.PI))/2};
  }

  // Keep the markers proportional to elapsed time. Never spread simultaneous
  // appointments out over fictitious times just to make their labels fit.
  function timeline(nowMs,endMs,events,opts){
    var max=(opts&&opts.max)||3,gap=(opts&&opts.gap)||0.3;
    var result={markers:[],overflow:[],next:null};
    var timed=events.filter(function(e){return !e.all_day;}).map(function(e){
      return {event:e,ms:new Date(e.start).getTime()};
    }).filter(function(x){return x.ms>nowMs;}).sort(function(a,b){return a.ms-b.ms;});
    for(var i=0;i<timed.length;i++){
      var x=timed[i];
      if(x.ms>endMs){result.next=x.event;break;}
      var f=(x.ms-nowMs)/(endMs-nowMs),markers=result.markers;
      if(markers.length===max || (markers.length && f-markers[markers.length-1].fraction<gap)){
        result.overflow.push(x.event);
      }else{
        markers.push({fraction:f,event:x.event});
      }
    }
    if(opts&&opts.pastMs>0){
      var pastMs=opts.pastMs,best=null;
      for(var j=0;j<events.length;j++){
        var e=events[j];
        if(e.all_day)continue;
        var s=new Date(e.start).getTime();
        if(!isFinite(s)||s>nowMs)continue;
        var en=e.end!=null?new Date(e.end).getTime():NaN;
        var ongoing=isFinite(en)&&en>nowMs;
        if(!ongoing&&s<=nowMs-pastMs)continue;
        var cand={fraction:Math.max(-1,(s-nowMs)/pastMs),event:e,ongoing:ongoing,s:s};
        if(!best||(cand.ongoing&&!best.ongoing)||(cand.ongoing===best.ongoing&&cand.s>best.s)){
          best=cand;
        }
      }
      result.past=best?[{fraction:best.fraction,event:best.event,ongoing:best.ongoing}]:[];
    }
    return result;
  }

  // Open-Meteo timestamps are home wall times without offsets. Use a common
  // synthetic zone for slot arithmetic, never the panel's timezone.
  function nextSunrise(weather,wall){
    var times=[weather.sunrise,weather.next_sunrise].filter(function(s){
      return typeof s==='string'&&/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d/.test(s)&&s.slice(0,16)>wall;
    });
    return times.sort()[0]||null;
  }

  // Cover the next six hours with 15-minute slots, preferring forecast
  // amounts to hourly weather codes. Match weather_api.nowcast's 0.1 mm cutoff.
  function horizonWeather(w,wall){
    var now=Date.parse(wall+'Z')/60000,slots={},rain=[],sun=null;
    function offset(t){return Date.parse(t+'Z')/60000-now;}
    // The weather readout also needs the next solar event beyond the six-hour arc.
    [w.sunrise,w.sunset,w.next_sunrise].forEach(function(t){
      var m=offset(t);
      if(m>=0&&(!sun||m<sun.minute))sun={minute:m,time:t.slice(11,16),rise:t!==w.sunset};
    });
    (w.hours24||w.hourly||[]).forEach(function(h){
      var start=offset(h.t);
      // Light, moderate and heavy rain when only an hourly WMO code is available.
      var level=[51,53,56,61,66,80].indexOf(h.code)>=0?1:
        [55,57,63,67,81].indexOf(h.code)>=0?2:
        [65,82,95,96,99].indexOf(h.code)>=0?3:0;
      for(var i=0;i<60;i+=15)slots[start+i]=level;
    });
    (w.min15||[]).forEach(function(h){
      // Millimeters per quarter hour. Dry slots override wetter hourly codes.
      if(h.mm!=null)slots[offset(h.t)]=h.mm>=2.5?3:h.mm>=.6?2:h.mm>=.1?1:0;
    });
    for(var m=-(now%15);m<360;m+=15){
      if(!slots[m])continue;
      var end=Math.min(m+15,360),last=rain[rain.length-1];
      if(last&&last.end===m&&last.level===slots[m])last.end=end;
      else rain.push({start:Math.max(0,m),end:end,level:slots[m]});
    }
    return {sun:sun,rain:rain};
  }

  function forecast(start,hours,nowcast){
    var base=Date.parse(start+'Z'), slots=[],currentRain=null;
    hours.forEach(function(hour){
      if(!hour||hour.temp_f==null||!hour.t)return;
      var slot=(Date.parse(hour.t+'Z')-base)/3600000;
      if(slot===0&&hour.precip_pct!=null)currentRain=hour.precip_pct;
      if(slot>=1&&slot<24&&slot%1===0)slots[slot]={slot:slot,hour:hour};
    });
    var rain=nowcast&&nowcast.state==='start'?nowcast.mins:null;
    return {currentRain:currentRain,hours:slots.filter(Boolean),rain:typeof rain==='number'&&rain>=0?rain:null};
  }

  // NOAA supplies station wall times, not browser-local instants. Include
  // the precise next extremum between the half-hour samples on the curve.
  function tide(data,wall){
    if(!data||!data.enabled)return null;
    function valid(p){return p&&typeof p.ft==='number'&&isFinite(Date.parse(p.t+'Z'));}
    var event=(data.events||[]).filter(function(e){
      return valid(e)&&e.t>=wall&&(e.type==='H'||e.type==='L');
    })[0];
    if(!event)return null;
    var points=(data.curve||[]).filter(valid),result={event:event};
    if(points.length<2||event.t<points[0].t||event.t>points[points.length-1].t)return result;
    points.push(event);
    points.sort(function(a,b){return a.t.localeCompare(b.t);});
    var start=Date.parse(points[0].t+'Z'),span=Date.parse(points[points.length-1].t+'Z')-start;
    if(!span)return result;
    var heights=points.map(function(p){return p.ft;});
    var min=Math.min.apply(null,heights),max=Math.max.apply(null,heights);
    result.points=points.map(function(p){
      var x=(Date.parse(p.t+'Z')-start)/span,y=max===min?0.5:(max-p.ft)/(max-min);
      if(p===event){result.x=x;result.y=y;}
      return (1000*x).toFixed(1)+','+(100*y).toFixed(1);
    }).join(' ');
    return result;
  }

  // A day is a sequence, not a linear time scale. Show a scrollable list
  // instead of moving overlapping appointments to different hours.
  function agenda(events,now){
    var items=events.filter(function(e){
      return e.all_day||new Date(e.start).getTime()>=now||new Date(e.end).getTime()>now;
    }).sort(function(a,b){
      return Number(!!b.all_day)-Number(!!a.all_day)||new Date(a.start)-new Date(b.start);
    });
    return {items:items,dense:items.length>3||items.some(function(e,i){
      if(!i)return false;
      var prev=items[i-1],start=new Date(e.start).getTime();
      return start===new Date(prev.start).getTime()||(!prev.all_day&&start<new Date(prev.end).getTime());
    })};
  }

  // Calendar's crest sits a little left of center to make space for the last event.
  function dayPoint(f){
    var x=f<.4?(.4-f)/.4:(f-.4)/.6;
    return {x:f,y:(1-Math.cos(Math.PI*x))*.5};
  }

  function weatherPoint(f){
    var x=f-.23;
    return {x:f,y:x<0?9*x*x:(1-Math.cos(x*3.85))/2};
  }

  // One static SVG: a continuous path and two sets of ticks, not a node per tick.
  function horizon(shape,glow,id){
    id=id||'light';
    shape=shape||point;
    var g=glow==null?50:Math.max(0,Math.min(100,glow));
    var s0=Math.max(0,g-21),s2=Math.min(100,g+14),s3=Math.min(100,g+24);
    var line='',major='',minor='';
    for(var i=0;i<=200;i++){
      var p=shape(i/200),x=i*5,y=10+100*p.y;
      line+=(i?'L':'M')+x+' '+y.toFixed(2);
      if(i%5)continue;
      var len=i%25?3.5:6,dx=len*(shape(p.x-.001).y-shape(p.x+.001).y)*50;
      var tick='M'+(x-dx).toFixed(2)+' '+(y-len).toFixed(2)+'l'+(2*dx).toFixed(2)+' '+2*len;
      if(i%25)minor+=tick;else major+=tick;
    }
    return '<svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">'+
      '<defs><linearGradient id="'+id+'"><stop offset="'+s0+'%" stop-color="#ffdfbf" stop-opacity=".38"/>'+
      '<stop offset="'+g+'%" stop-color="#ffda9e"/><stop offset="'+s2+'%" stop-color="#ffce90"/>'+
      '<stop offset="'+s3+'%" stop-color="#ffe7d2" stop-opacity=".38"/></linearGradient></defs>'+
      '<path d="'+line+'" stroke="url(#'+id+')" stroke-width="1.6"/><path d="'+major+'" stroke-width="1.3"/>'+
      '<path d="'+minor+'" stroke-width="1"/></svg>';
  }
  function dayNum(k){
    if(typeof k!=='string')return NaN;
    var p=k.split('-');
    if(p.length<3)return NaN;
    return Math.round(Date.UTC(+p[0],+p[1]-1,+p[2])/864e5);
  }

  // Next calendar day with at least one event (including all-day and multi-day
  // events). With opts.includeTodayAllDay, active all-day events today win at offset 0.
  function nextDay(todayKey,events,dayOf,opts){
    var today=dayNum(todayKey);
    if(!isFinite(today)||!events||!events.length)return null;
    var toKey=dayOf||function(v){
      return typeof v==='string'?v.slice(0,10):new Date(v).toISOString().slice(0,10);
    };
    var parsed=[],min=Infinity;
    for(var i=0;i<events.length;i++){
      var e=events[i];
      if(!e||!e.start)continue;
      var ms=new Date(e.start).getTime();
      if(!isFinite(ms))continue;
      var a=dayNum(toKey(e.start));
      if(!isFinite(a))continue;
      var b=a;
      if(e.all_day&&e.end){
        var eb=dayNum(toKey(e.end))-1;
        if(isFinite(eb))b=eb;
      }else if(e.end){
        var endMs=new Date(e.end).getTime();
        if(isFinite(endMs)){
          var tb=dayNum(toKey(dayOf?new Date(endMs-1000):endMs-1000));
          if(isFinite(tb))b=tb;
        }
      }
      if(b<a)b=a;
      var allowToday=!!(opts&&opts.includeTodayAllDay&&e.all_day);
      if(allowToday?b<today:b<=today)continue;
      var first=allowToday?(a>today?a:today):(a>today?a:today+1);
      if(first<min)min=first;
      parsed.push({event:e,a:a,b:b,ms:ms});
    }
    if(!isFinite(min))return null;
    var items=parsed.filter(function(x){
      return x.a<=min&&x.b>=min&&(min>today||x.event.all_day);
    }).sort(function(x,y){
      return (y.event.all_day?1:0)-(x.event.all_day?1:0)||(x.ms-y.ms);
    }).map(function(x){return x.event;});
    var dt=new Date(min*864e5);
    return {
      offset:min-today,
      y:dt.getUTCFullYear(),
      mo:dt.getUTCMonth()+1,
      d:dt.getUTCDate(),
      dow:dt.getUTCDay(),
      items:items
    };
  }

  window.Solarium={lightSky:lightSky,showSky:showSky,shareSky:shareSky,applySky:applySky,skyScene:skyScene,nextSunrise:nextSunrise,point:point,horizonWeather:horizonWeather,timeline:timeline,horizon:horizon,weatherPoint:weatherPoint,dayPoint:dayPoint,forecast:forecast,tide:tide,agenda:agenda,nextDay:nextDay};
})();
