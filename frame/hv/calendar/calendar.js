/* Home-zone dates use whole UTC day numbers so DST never shifts a calendar cell. */
(function(){
  'use strict';
  var esc=HV.esc,calendars=HV.cfg.calendars||[],hidden=new Set();
  var calendarKeys=calendars.map(function(c){return c.key;});
  var frame=null,failed=false,meals={},events=[],lastGrid='',lastAgenda='';
  function $(id){return document.getElementById(id);}
  function number(d){return Date.UTC(d.y,d.mo-1,d.d)/86400000;}
  function date(n){return new Date(n*86400000);}
  function key(n){return date(n).toISOString().slice(0,10);}
  function time(d){return HV.hm(d)+' '+HV.ampm(d);}
  function shortDate(d){return HV.MONTHS[d.getUTCMonth()].slice(0,3)+' '+d.getUTCDate();}
  var today=number(HV.local());
  var offset=Number(new URLSearchParams(location.search).get('open'));
  var selected=today+(Number.isInteger(offset)&&offset>=0&&offset<90?offset:0);

  function indexEvents(items){
    return items.map(function(e){
      var start=new Date(e.start),end=e.end?new Date(e.end):null;
      var first=number(HV.local(start));
      // Calendar end times are exclusive, including all-day events ending at midnight.
      var last=end&&end>start?number(HV.local(new Date(end.getTime()-1))):first;
      return {event:e,start:start,end:end,first:first,last:last};
    }).sort(function(a,b){
      return Number(b.event.all_day)-Number(a.event.all_day)||a.start-b.start;
    });
  }
  function onDay(n){
    return events.filter(function(x){return x.first<=n&&n<=x.last&&!hidden.has(x.event.cal);});
  }
  function dot(k){return '<i style="background-color:'+esc(HV.calColor(k))+'"></i>';}
  function monthView(){
    var d=date(selected),y=d.getUTCFullYear(),m=d.getUTCMonth();
    var first=Date.UTC(y,m,1)/86400000,start=first-date(first).getUTCDay();
    var rows=Math.ceil((Date.UTC(y,m+1,1)/86400000-start)/7);
    var html='';
    for(var n=start;n<start+rows*7;n++){
      var day=date(n),items=onDay(n),sources=new Set();
      items.forEach(function(x){sources.add(x.event.cal);});
      var label=HV.DAYS[day.getUTCDay()]+', '+shortDate(day);
      html+='<button data-date="'+n+'" class="'+(day.getUTCMonth()!==m?'outside':'')+'"'+
        ' aria-label="'+label+(items.length?', '+items.length+(items.length===1?' event':' events'):'')+'"'+
        (n===today?' aria-current="date"':'')+' aria-pressed="'+(n===selected)+'">'+
        '<b>'+day.getUTCDate()+'</b><span>'+calendarKeys.filter(function(k){return sources.has(k);}).slice(0,4).map(dot).join('')+'</span></button>';
    }
    if(html===lastGrid)return;
    lastGrid=html;
    $('month').innerHTML=HV.MONTHS[m]+' <span>'+y+'</span>';
    $('dates').style.gridTemplateRows='repeat('+rows+',1fr)';
    $('dates').innerHTML=html;
  }
  function eventRow(x,n){
    var e=x.event,when='All day';
    if(e.all_day){
      if(x.last>n)when+=' · through '+shortDate(date(x.last));
    }else{
      when=x.first<n?'Midnight':time(x.start);
      if(x.end)when+=' – '+(x.last>n?'Midnight':time(x.end));
    }
    var place=e.location?String(e.location).split('\n')[0]:'';
    return '<article aria-label="'+esc(HV.calName(e.cal))+'">'+dot(e.cal)+'<div><h4>'+esc(e.title)+'</h4>'+
      '<p>'+esc(when)+(place?' · '+esc(place):'')+'</p></div></article>';
  }
  function forecast(n){
    var days=frame&&frame.weather&&frame.weather.days||[];
    var w=days.find(function(x){return x.date===key(n);});
    if(!w||w.hi_f==null||w.lo_f==null)return '';
    return '<span class="temps">'+Math.round(w.hi_f)+'° <span>/ '+Math.round(w.lo_f)+'°</span>'+
      (w.precip_pct>=30?' · '+Math.round(w.precip_pct)+'% rain':'')+'</span>';
  }
  function status(){
    if(failed)return 'Calendar offline';
    if(!frame)return 'Loading calendar…';
    if(!calendars.length)return 'No calendars connected';
    if((frame.calendars||[]).some(function(c){return c.status!=='ok';}))return 'Some calendars are unavailable';
    if(calendars.every(function(c){return hidden.has(c.key);}))return 'All calendars hidden';
    return '';
  }
  function agendaView(reset){
    var message=status(),html='';
    $('status').textContent=message;
    for(var n=selected;n<selected+7;n++){
      var day=date(n),items=onDay(n),meal=meals[key(n)];
      var name=n===today?'Today':n===today+1?'Tomorrow':HV.DAYS[day.getUTCDay()];
      if(n!==selected&&!items.length&&!meal)continue;
      html+='<section><div class="day-heading"><h3><button data-date="'+n+'">'+name+
        '<span>'+shortDate(day)+'</span></button></h3>'+forecast(n)+'</div>';
      items.forEach(function(x){html+=eventRow(x,n);});
      if(meal)html+='<a class="dinner" href="/frame/hv/meals/?view=week">Dinner · '+esc(meal.name)+'</a>';
      if(!items.length&&!meal&&!message){
        // The server fetches 42 days back and 90 days forward.
        html+='<p class="empty">'+(n<today-42||n>=today+90?'Outside synced dates':'No events')+'</p>';
      }
      html+='</section>';
    }
    var schedule=$('schedule');
    if(lastAgenda!==html){
      var scroll=schedule.scrollTop;
      lastAgenda=html;schedule.innerHTML=html;
      schedule.scrollTop=scroll;
    }
    if(reset)schedule.scrollTop=0;
  }
  function draw(reset){
    monthView();agendaView(reset);
  }
  function select(n){
    var focused=document.activeElement.closest('[data-date]');
    selected=n;draw(true);
    if(focused)$('dates').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function changeMonth(step){
    var d=date(selected),month=d.getUTCMonth()+step,year=d.getUTCFullYear();
    var lastDay=new Date(Date.UTC(year,month+1,0)).getUTCDate();
    select(Date.UTC(year,month,Math.min(d.getUTCDate(),lastDay))/86400000);
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('dates').animate([{transform:'translateX('+step*6+'%)',opacity:.45},
        {transform:'translateX(0)',opacity:1}],{duration:220,easing:'ease-out'});
    }
  }

  var panel=document.querySelector('.month'),swipe=null,dragged=false;
  panel.onpointerdown=function(e){
    if(!e.isPrimary||e.button!==0)return;
    dragged=false;
    if(e.target.closest('#filters,header'))return;
    swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.target.setPointerCapture(e.pointerId);
  };
  panel.onpointercancel=function(){swipe=null;};
  panel.onpointerup=function(e){
    if(!swipe||swipe.id!==e.pointerId)return;
    var dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    swipe=null;
    dragged=Math.max(Math.abs(dx),Math.abs(dy))>12;
    if(Math.abs(dx)>=40&&Math.abs(dx)>Math.abs(dy)*1.4)changeMonth(dx<0?1:-1);
  };
  // A drag ending on a date should not also select it.
  panel.addEventListener('click',function(e){
    if(dragged&&e.detail){e.preventDefault();e.stopPropagation();}
  },true);

  $('weekdays').innerHTML=HV.DAYS.map(function(d){return '<span>'+d.slice(0,3)+'</span>';}).join('');
  $('filters').innerHTML=calendars.map(function(c){
    return '<button aria-pressed="true" data-cal="'+esc(c.key)+'">'+dot(c.key)+esc(c.name)+'</button>';
  }).join('');
  document.querySelector('main').onclick=function(e){
    var b=e.target.closest('button');
    if(!b)return;
    if(b.id==='today')select(today);
    else if(b.dataset.date)select(Number(b.dataset.date));
    else if(b.dataset.month)changeMonth(Number(b.dataset.month));
    else if(b.dataset.cal){
      var k=b.dataset.cal;
      if(hidden.has(k))hidden.delete(k);else hidden.add(k);
      b.setAttribute('aria-pressed',!hidden.has(k));draw(true);
    }
  };
  function tick(){
    var now=HV.now(),n=number(HV.local(now));
    var stamp=time(now);
    if($('clock').textContent!==stamp)$('clock').textContent=stamp;
    var timer=HV.timers()[0];
    $('timer').hidden=!timer;
    if(timer)$('timer').textContent=(timer.label||'Timer')+' '+HV.timerInfo(timer).text;
    if(n!==today){
      if(selected===today)selected=n;
      today=n;draw(true);
    }
  }
  function loadCalendar(){
    HVJson('/api/frame').then(function(data){
      frame=data;failed=false;events=indexEvents(data.calendar_events||[]);draw();
    },function(){failed=true;draw();});
  }
  function loadMeals(){
    HVJson('/api/meals/plan').then(function(data){meals=data.days||{};agendaView();},function(){});
  }
  window.addEventListener('pageshow',function(e){
    if(e.persisted){tick();loadCalendar();loadMeals();}
  });
  tick();draw();loadCalendar();loadMeals();
  setInterval(tick,1000);setInterval(loadCalendar,300000);setInterval(loadMeals,60000);
})();
