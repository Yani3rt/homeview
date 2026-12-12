/* A quiet minute clock. Only a running kitchen timer needs second updates. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  var preview=new URLSearchParams(location.search).get('back')==='faces';
  if(preview){$('stage').href='/frame/hv/faces/';$('stage').setAttribute('aria-label','Return to schedule');}
  document.addEventListener('keydown',function(e){
    if(!e.defaultPrevented&&(e.key===' '||e.key==='Enter')&&e.target.tagName!=='A')$('stage').click();
  });

  // Single-stroke figures keep the same hairline weight even on Android
  // frames without a thin system font. Sizes are in hundredths of cap height.
  var digits=[
    [74,'M37 0C-12 0-12 100 37 100S86 0 37 0Z'],
    [28,'M0 20L27 1H28V100'],
    [63,'M1 25C5 -12 63 -6 60 27Q60 39 48 51L1 99H63'],
    [64,'M1 21C8 -11 60 -6 60 22Q60 44 32 47C75 47 74 100 32 100Q6 100 0 78'],
    [74,'M54 100V1H53L1 71H74'],
    [64,'M60 1H9L4 47Q14 35 33 35C76 35 73 100 32 100Q8 100 1 78'],
    [66,'M60 17C54 4 44 0 34 0C-5 0 -17 100 34 100C74 100 77 38 34 38Q11 38 1 61'],
    [65,'M0 1H64L17 100'],
    [67,'M33.5 46C-6 46 -4 0 33.5 0S73 46 33.5 46C-11 46 -11 100 33.5 100S78 46 33.5 46Z'],
    [66,'M6 83C12 96 22 100 32 100C71 100 83 0 32 0C-8 0 -11 62 32 62Q55 62 65 39']
  ];
  function clock(text){
    if($('clock').getAttribute('aria-label')===text)return;
    var x=0,paths='';
    text.split('').forEach(function(ch){
      if(ch===':'){
        paths+='<g stroke="none" fill="currentColor" transform="translate('+(x+4)+' 0)"><circle cy="24" r="4"/><circle cy="76" r="4"/></g>';
        x+=8;
      }else{
        var glyph=digits[+ch];
        paths+='<path transform="translate('+x+' 0)" d="'+glyph[1]+'"/>';
        x+=glyph[0];
      }
      x+=24;
    });
    $('clock').setAttribute('aria-label',text);
    $('clock').innerHTML='<svg aria-hidden="true" viewBox="-3 -2 '+(x-18)+' 104">'+paths+'</svg>';
  }
  function ticks(){
    var path='';
    [.095,.20,.31,.435,.565,.69,.80,.905].forEach(function(f){
      var x=f*1000,y=6+352*(f-.5)*(f-.5),dx=(.5-f)*4;
      path+='M'+(x-dx)+' '+(y-5)+'l'+(2*dx)+' 10';
    });
    $('ticks').setAttribute('d',path);
  }
  function day(t){return Date.UTC(t.y,t.mo-1,t.d)/86400000;}
  function nextEvent(events,now,t){
    var next=null,allDay=null,today=day(t),morning=today+(t.h>=12?1:0);
    events.forEach(function(e){
      if(!e.start||HV.isHoliday(e.cal))return;
      var start=new Date(e.start);
      if(isNaN(start))return;
      if(e.all_day){
        if(!allDay&&day(HV.local(start))<=morning&&new Date(e.end).getTime()>start.getTime()&&
           day(HV.local(new Date(e.end)))>morning)allDay=e;
      }else if(start>now&&(!next||start<next.start))next={start:start,title:e.title};
    });
    var link=$('event');
    link.hidden=!next&&!allDay;
    if(link.hidden)return;
    var offset=next?day(HV.local(next.start))-today:morning-today;
    var when=next?HV.dayWord(next.start)+' '+HV.hm(next.start)+' '+HV.ampm(next.start):(offset?'Tomorrow':'Today')+' · All day';
    link.href=HV.SCREENS.calendar+'?open='+offset;
    link.textContent=when+' · '+(next||allDay).title;
  }

  var frame={},fetched=0,lastMinute=-1,scheduled=null,wake;
  var shifts=[[0,0],[-14,10],[12,-12],[-8,14],[16,-6],[-16,8],[6,-14],[10,4]];
  function draw(now){
    var t=HV.local(now),night=HV.nightNow(t);
    if(scheduled===null&&HV.state.ok)scheduled=night;
    if(scheduled&&!night){location.replace($('stage').href);return;}
    clock(HV.hm(now));
    $('date').textContent=HV.ampm(now)+'　·　'+HV.DAYS[t.dow]+' '+t.d+' '+HV.MONTHS[t.mo-1];
    var shift=shifts[Math.floor(now.getTime()/240000)%shifts.length];
    $('shift').style.transform='translate('+shift[0]+'px,'+shift[1]+'px)';
    var wall=t.y+'-'+HV.pad(t.mo)+'-'+HV.pad(t.d)+'T'+HV.pad(t.h)+':'+HV.pad(t.mi);
    var fresh=Date.now()-fetched<3*3600000;
    var sr=fresh&&!frame.stale&&Solarium.nextSunrise(frame.weather||{},wall);
    $('sunrise').hidden=!sr;
    if(sr)$('sunrise').querySelector('span').textContent='Sunrise '+HVSched.fmt(+sr.slice(11,13)*60 + +sr.slice(14,16));
    nextEvent(fresh?frame.calendar_events||[]:[],now,t);
  }
  function tick(){
    clearTimeout(wake);
    var now=HV.now(),ms=now.getTime(),minute=Math.floor(ms/60000);
    if(minute!==lastMinute){lastMinute=minute;draw(now);}
    var first=HV.timers()[0],info=first&&HV.timerInfo(first),delay=60000-ms%60000;
    $('timer').hidden=!first;
    if(first){
      var text=(first.label||'Timer')+' · '+(info.paused?'Paused':info.text);
      if($('timer').textContent!==text)$('timer').textContent=text;
      if(!info.paused&&!info.done)delay=Math.min(delay,1000);
    }
    wake=setTimeout(tick,delay+30);
  }
  function load(){
    if(document.hidden)return;
    HVJson('/api/frame').then(function(d){
      frame=d;fetched=Date.now();lastMinute=-1;tick();
    },function(){});
  }
  ticks();
  HV.on(function(s){if(s.ok&&scheduled===null)lastMinute=-1;tick();});
  document.addEventListener('visibilitychange',function(){if(!document.hidden){tick();if(Date.now()-fetched>=600000)load();}});
  load();setInterval(load,600000);
})();
