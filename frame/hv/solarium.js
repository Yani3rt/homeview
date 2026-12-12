/* Normalized coordinates, independent of the panel's aspect ratio. */
(function(){
  'use strict';
  function point(fraction){
    return {x:fraction,y:(1+Math.cos(fraction*2*Math.PI))/2};
  }

  // Keep the markers proportional to elapsed time. Never spread simultaneous
  // appointments out over fictitious times just to make their labels fit.
  function timeline(nowMs,endMs,events){
    var result={markers:[],overflow:[],next:null};
    var timed=events.filter(function(e){return !e.all_day;}).map(function(e){
      return {event:e,ms:new Date(e.start).getTime()};
    }).filter(function(x){return x.ms>nowMs;}).sort(function(a,b){return a.ms-b.ms;});
    for(var i=0;i<timed.length;i++){
      var x=timed[i];
      if(x.ms>endMs){result.next=x.event;break;}
      var f=(x.ms-nowMs)/(endMs-nowMs),markers=result.markers;
      if(markers.length===3 || (markers.length && f-markers[markers.length-1].fraction<0.3)){
        result.overflow.push(x.event);
      }else{
        markers.push({fraction:f,event:x.event});
      }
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

  function forecast(start,hours,nowcast){
    var base=Date.parse(start+'Z'), slots=[];
    hours.forEach(function(hour){
      if(!hour||hour.temp_f==null||!hour.t)return;
      var slot=(Date.parse(hour.t+'Z')-base)/3600000;
      if(slot>=1&&slot<=5&&slot%1===0)slots[slot]={slot:slot,hour:hour};
    });
    var rain=nowcast&&nowcast.state==='start'?nowcast.mins:null;
    return {hours:slots.filter(Boolean),rain:typeof rain==='number'&&rain>=0?rain:null};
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
  function horizon(shape){
    shape=shape||point;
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
      '<defs><linearGradient id="light"><stop offset="29%" stop-color="#ffdfbf" stop-opacity=".38"/>'+
      '<stop offset="50%" stop-color="#ffda9e"/><stop offset="62%" stop-color="#ffce90"/>'+
      '<stop offset="68%" stop-color="#ffe7d2" stop-opacity=".38"/></linearGradient></defs>'+
      '<path d="'+line+'" stroke="url(#light)" stroke-width="1.6"/><path d="'+major+'" stroke-width="1.3"/>'+
      '<path d="'+minor+'" stroke-width="1"/></svg>';
  }
  window.Solarium={nextSunrise:nextSunrise,point:point,timeline:timeline,horizon:horizon,weatherPoint:weatherPoint,dayPoint:dayPoint,forecast:forecast,agenda:agenda};
})();
