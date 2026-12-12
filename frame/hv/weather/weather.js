/* HomeView Weather. Source: /api/frame (weather from Open-Meteo: now, hours24, days, sunrise/sunset; aqi). ES5. */
(function(){
  var root=document.getElementById('root'),esc=HV.esc,pad=HV.pad,DOW=HV.DAYS;
  var D={frame:null},last='';
  var WU=HV.cfg.wind_unit||'mph',WUL={kmh:'km/h',ms:'m/s',kn:'kn'}[WU]||'mph';
  function toMph(v){return WU==='kmh'?v/1.609:WU==='ms'?v*2.237:WU==='kn'?v*1.151:v;}

  function key(o){return o.y+'-'+pad(o.mo)+'-'+pad(o.d);}
  function R(n){return Math.round(n);}
  function mins(s){return +s.slice(11,13)*60+(+s.slice(14,16));}
  function strTime(s){var h=+s.slice(11,13),m=+s.slice(14,16);return (h%12||12)+':'+pad(m)+' '+(h<12?'AM':'PM');}
  function hr12(h){return (h%12||12)+(h<12?'a':'p');}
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
  var I={
    rain:'<path d="M6 15a4 4 0 0 1-.5-8 6 6 0 0 1 11.6-1.4A4.7 4.7 0 1 1 18 15zM8 18l-1 3M13 18l-1 3M18 18l-1 3"/>',
    cool:'<path d="M12 3v14M8 13l4 4 4-4M5 21h14"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    rise:'<path d="M12 3v7M8.5 6.5L12 3l3.5 3.5M3 18h18M6 18a6 6 0 0 1 12 0"/>',
    set:'<path d="M12 10V3M8.5 6.5L12 10l3.5-3.5M3 18h18M6 18a6 6 0 0 1 12 0"/>',
    wind:'<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h7"/>',
    drop:'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    air:'<path d="M4 8h9a2.5 2.5 0 1 0-2.5-2.5M4 12h13a2.5 2.5 0 1 1-2.5 2.5M4 16h6"/>',
    therm:'<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/>',
    wave:'<path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M12 3v7M9 7l3 3 3-3"/>',
    storm:'<path d="M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 4.5c-4 0-7.5 3-7.5 7.5 0-3 2.5-5 5-5M12 19.5c4 0 7.5-3 7.5-7.5 0 3-2.5 5-5 5"/>',
    win:'<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M12 3v18M4 12h16"/>',
    umb:'<path d="M3 12a9 9 0 0 1 18 0zM12 12v6a2 2 0 0 0 4 0M12 3v0"/>'
  };

  function nm(d){return d.date===key(HV.local())?'Today':dayName(d.date).slice(0,3);}
  /* the next two hours, from 15-minute precipitation (server: weather.nowcast) */
  function nowcastLine(n){
    if(!n)return null;
    if(n.state==='start')return {i:'umb',t:'Rain around '+strTime(n.at),s:(n.mins<=5?'Starting now':'In about '+n.mins+' min')+(n.heavy?' \u00b7 heavy at times':'')};
    if(n.state==='stop')return {i:'umb',t:'Raining now',s:'Stopping around '+strTime(n.at)+(n.mins>5?' (in '+n.mins+' min)':'')};
    if(n.state==='rain')return {i:'umb',t:'Raining now',s:'For at least the next two hours'};
    return null;
  }
  /* "Cooler outside": the Home Assistant indoor temperature sensor vs. now and the next 6 hours outside.
     Only when it is 3°+ cooler out, not raining or about to rain, and not cold (60°+). */
  var celsius=HV.cfg.temp_unit==='C',COOL_BY=celsius?1.7:3,COOL_MIN=celsius?16:60;
  function indoorTemp(){
    var it=null,i,xs=(D.ha&&D.ha.items)||[];
    for(i=0;i<xs.length;i++)if(xs[i].kind==='sensor'&&(xs[i].dc==='temperature'||/temp/i.test(xs[i].id))){it=xs[i];break;}
    if(!it)return null;var v=parseFloat(it.state);if(isNaN(v))return null;
    var sensorC=/C/.test(it.state);
    if(sensorC===celsius)return v;
    return celsius?(v-32)*5/9:v*9/5+32;
  }
  function coolerLine(w,hrs){
    var inside=indoorTemp();if(inside===null||w.temp_f==null)return null;
    var n=w.nowcast,wet=n&&(n.state==='rain'||n.state==='stop'||(n.state==='start'&&n.mins<=120));
    var k=wk(w.code,w.is_day)[0];if(wet||k==='rain'||k==='storm')return null;
    var out=w.temp_f;
    if(out<=inside-COOL_BY&&out>=COOL_MIN)return {i:'win',t:'Cooler outside',s:R(out)+'\u00b0 out, '+R(inside)+'\u00b0 in \u00b7 open the windows?'};
    for(var i=1;i<hrs.length&&i<=6;i++){var h=hrs[i];
      if(h.temp_f<=inside-COOL_BY&&h.temp_f>=COOL_MIN&&h.precip_pct!=null&&h.precip_pct<40)
        return {i:'win',t:'Cooler outside after '+hr12(+h.t.slice(11,13)).replace('a',' AM').replace('p',' PM'),s:R(h.temp_f)+'\u00b0 out then, '+R(inside)+'\u00b0 in now'};}
    return null;
  }
  function highlights(days){
    var out=[],wet=null,cold=null,hot=null,drop=null,i,d;
    for(i=0;i<days.length;i++){d=days[i];
      if(!wet||d.precip_pct>wet.d.precip_pct)wet={d:d,i:i};
      if(!cold||d.lo_f<cold.d.lo_f)cold={d:d,i:i};
      if(!hot||d.hi_f>hot.d.hi_f)hot={d:d,i:i};
      if(i&&days[i-1].hi_f-d.hi_f>=(celsius?5.6:10)&&(!drop||days[i-1].hi_f-d.hi_f>drop.delta))drop={d:d,i:i,delta:days[i-1].hi_f-d.hi_f};}
    function dn(x){return x.i===0?'today':x.i===1?'tomorrow':dayName(x.d.date);}   // mid-sentence: "Snow Thursday", "Cooler tomorrow"
    if(wet&&wet.d.precip_pct>=40)out.push({i:'rain',t:(wk(wet.d.code,1)[0]==='snow'?'Snow':wet.d.precip_pct>=60?'Rain':'Rain possible')+' '+dn(wet),s:R(wet.d.precip_pct)+'% chance · high '+R(wet.d.hi_f)+'°'});
    if(drop)out.push({i:'cool',t:'Cooler '+dn(drop),s:'High drops '+R(drop.delta)+'° to '+R(drop.d.hi_f)+'°'});
    if(cold&&cold.d.lo_f<=(celsius?4:40))out.push({i:'cool',t:(cold.d.lo_f<=(celsius?0:32)?'Freezing ':'Chilly ')+(cold.i===0?'tonight':dn(cold)),s:'Low '+R(cold.d.lo_f)+'°'});
    if(hot&&hot.d.hi_f>=(celsius?29:85))out.push({i:'sun',t:'Hot '+dn(hot),s:''});
    return out.slice(0,3);
  }
  /* UV: now, in words, and the high stretch of the day (WHO bands) */
  function uvWord(v){return v<3?'Low':v<6?'Moderate':v<8?'High':v<11?'Very high':'Extreme';}
  function tile(ico,lab,val,sub){return '<div class="g wx-tl"><h5>'+ic(ico)+lab+'</h5><div><b>'+val+'</b><span>'+esc(sub||'')+'</span></div></div>';}
  function uvNow(u,t){
    var hour=key(t)+'T'+pad(t.h)+':00',hours=u&&u.hours||[];
    for(var i=0;i<hours.length;i++)if(hours[i].t===hour)return hours[i].uv;
    return null;
  }
  function uvTile(u){
    if(!u)return tile(I.sun,'UV index','—','');
    var t=HV.local(),hour=key(t)+'T'+pad(t.h)+':00',now=uvNow(u,t);
    var dark=now===null||now<0.5,big=dark?Math.round(u.max):Math.round(now);
    var sub=u.high_from?(dark&&hour>u.high_until?'Peaked at '+Math.round(u.max)+' today':'High '+hr12(+u.high_from.slice(11,13))+'\u2013'+hr12(+u.high_until.slice(11,13)))
      :(dark?'Peak today':'Peak '+Math.round(u.max)+' today');
    return '<div class="g wx-tl wx-uv'+(big>=8?' hot':'')+'"><h5>'+ic(I.sun)+'UV<span class="wt">'+esc(sub)+'</span></h5><div><b>'+big+'</b><span>'+uvWord(big)+'</span></div></div>';
  }
  /* Tides (NOAA, /api/tides): next high/low, a 24 h curve with "now", water temperature, very-high-tide flag */
  function tideTile(T){
    if(!T||!T.enabled)return '';
    if(!T.events||!T.events.length)return '<div class="g wx-tl wx-tide"><h5>'+ic(I.wave)+'Tides</h5><div><span>'+esc(T&&T.error||'Loading tides')+'</span></div></div>';
    var local=HV.local(),wall=key(local)+'T'+pad(local.h)+':'+pad(local.mi);
    var e=T.events.filter(function(event){return event.t>=wall;}),n0=e[0],n1=e[1];
    if(!n0)return '';
    function word(x){return x.type==='H'?'high':'low';}
    var cur=T.curve||[],svg='';
    if(cur.length>1){
      var t0=Date.parse(cur[0].t+'Z'),t1=Date.parse(cur[cur.length-1].t+'Z'),mn=1e9,mx=-1e9,i,pts=[];
      for(i=0;i<cur.length;i++){mn=Math.min(mn,cur[i].ft);mx=Math.max(mx,cur[i].ft);}
      var W2=200,H2=56,inset=6;
      function X(t){return (t-t0)/(t1-t0)*W2;}function Y(v){return inset+(1-(v-mn)/Math.max(.1,mx-mn))*(H2-2*inset);}
      for(i=0;i<cur.length;i++)pts.push(X(Date.parse(cur[i].t+'Z')).toFixed(1)+','+Y(cur[i].ft).toFixed(1));
      var nowT=Date.parse(wall+'Z'),nowFt=null;   // where "now" sits on the curve
      for(i=1;i<cur.length;i++){var a=Date.parse(cur[i-1].t+'Z'),b=Date.parse(cur[i].t+'Z');if(nowT>=a&&nowT<=b){nowFt=cur[i-1].ft+(cur[i].ft-cur[i-1].ft)*(nowT-a)/(b-a);break;}}
      svg='<svg class="tc" viewBox="0 0 '+W2+' '+H2+'" preserveAspectRatio="none"><path d="M0,'+H2+' L'+pts.join(' L')+' L'+W2+','+H2+'Z" fill="rgba(255,255,255,.16)"/>'+
        '<polyline points="'+pts.join(' ')+'" fill="none" stroke="#dff4ff" stroke-width="2" vector-effect="non-scaling-stroke"/>'+
        (nowFt!==null?'<line x1="'+X(nowT).toFixed(1)+'" y1="0" x2="'+X(nowT).toFixed(1)+'" y2="'+H2+'" stroke="rgba(255,255,255,.45)" stroke-width="1" vector-effect="non-scaling-stroke"/>':'')+'</svg>'+
        (nowFt!==null?'<i class="td-dot" style="left:'+(X(nowT)/W2*100).toFixed(1)+'%;top:'+(Y(nowFt)/H2*100).toFixed(1)+'%"></i>':'');
    }
    var king=T.king&&T.king.t>=wall?'<em class="kt">Very high tide '+esc(HV.dayWord(new Date(T.king.t),true))+' '+strTime(T.king.t)+' \u00b7 '+T.king.ft.toFixed(1)+' ft</em>':'';
    return '<div class="g wx-tl wx-tide"><h5>'+ic(I.wave)+'Tides'+(T.water_f!=null?'<span class="wt">Water '+R(T.water_f)+'\u00b0</span>':'')+'</h5>'+
      '<div class="td"><div class="tt"><b>'+(n0.type==='H'?'High':'Low')+' '+strTime(n0.t)+'</b>'+(king||'<span>'+n0.ft+' ft'+(n1?' \u00b7 then '+word(n1)+' '+strTime(n1.t):'')+'</span>')+'</div>'+
      '<div class="tg">'+svg+'</div></div></div>';
  }
  /* Hurricane watch (/api/storms): "Hurricane Milton · Cat 3"; tap for NHC's 5-day cone, with a QR for the phone */
  function moveWord(m){return m==='stationary'?'stationary':'moving '+m;}
  function stormTitle(s){return s.label+' '+s.name+(s.cat?' \u00b7 Cat '+s.cat:'');}
  function advTime(iso){if(!iso)return '';var d=new Date(iso);if(isNaN(d))return '';return HV.dayWord(d)+' '+HV.hm(d)+' '+HV.ampm(d);}
  var coneEl=null;
  function openCone(sid){
    var s=null,i,st=(D.storms&&D.storms.storms)||[];for(i=0;i<st.length;i++)if(st[i].id===sid)s=st[i];if(!s)return;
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
  root.addEventListener('click',function(e){var c=e.target.closest('[data-storm]');if(c)openCone(c.getAttribute('data-storm'));});
  /* Tap a day in the 7-day forecast: a bottom sheet with that day's hours (temperature, rain chance, wind),
     a one-line summary, and arrows to step through the week. */
  var dayEl=null,dayShade=null,dayIx=0;
  function openDay(ix){
    var w=D.frame&&D.frame.weather,days=(w&&w.days)||[],d=days[ix];if(!d)return;dayIx=ix;
    if(!dayEl){
      dayShade=document.createElement('div');dayShade.className='wx-shade';document.body.appendChild(dayShade);dayShade.onclick=closeDay;
      dayEl=document.createElement('div');dayEl.className='hv-sheet wx-daysheet';document.body.appendChild(dayEl);
      dayEl.onclick=function(e){var b=e.target.closest('[data-go]');if(!b)return;var g=b.getAttribute('data-go');
        if(g==='x')closeDay();else openDay(dayIx+(+g));};
    }
    var hs=d.hours||[],nowKey=HV.local(),nk=nowKey.y+'-'+HV.pad(nowKey.mo)+'-'+HV.pad(nowKey.d)+'T'+HV.pad(nowKey.h)+':00';
    hs=hs.filter(function(x){return x&&x.t&&x.temp_f!=null;});
    if(d.date===key(nowKey))hs=hs.filter(function(x){return x.t>=nk;});   // today: from now on
    var strip='',windMax=0,windAt='',k=wk(d.code,1);
    for(var i=0;i<hs.length;i++){var x=hs[i],h=+x.t.slice(11,13);
      if(x.wind!=null&&x.wind>windMax){windMax=x.wind;windAt=hr12(h);}
      strip+='<div class="wx-hc" data-h="'+h+'"><small>'+(x.t===nk?'Now':hr12(h))+'</small>'+sym(wk(x.code,x.is_day)[0])+'<b>'+R(x.temp_f)+'\u00b0</b>'+
        '<i>'+rainPct(x.precip_pct)+'</i><em>'+(x.wind!=null?R(x.wind):'')+'</em></div>';}
    var title=d.date===key(nowKey)?'Today':dayName(d.date);
    var sub=HV.MONTHS[Number(d.date.slice(5,7))-1].slice(0,3)+' '+Number(d.date.slice(8,10));
    var line=k[1]+' \u00b7 H '+R(d.hi_f)+'\u00b0 L '+R(d.lo_f)+'\u00b0'+(d.precip_pct>=10?' \u00b7 '+R(d.precip_pct)+'% rain':'')+
      (windMax?' \u00b7 wind up to '+R(windMax)+' '+WUL+(windAt?' ('+windAt+')':''):'');
    dayEl.innerHTML='<div class="ds-top"><button class="ds-nav" data-go="-1"'+(ix<=0?' disabled':'')+' aria-label="Previous day">\u2039</button>'+
      '<div class="ds-t"><h2>'+esc(title)+' <span>'+esc(sub)+'</span></h2><div class="ds-s">'+esc(line)+'</div></div>'+
      '<button class="ds-nav" data-go="1"'+(ix>=days.length-1?' disabled':'')+' aria-label="Next day">\u203a</button>'+
      '<button class="hv-pill ds-x" data-go="x">Close</button></div>'+
      (strip?'<div class="wx-strip ds-strip">'+strip+'</div><div class="ds-k"><span>°'+esc(HV.cfg.temp_unit||'F')+'</span><span>rain</span><span>wind '+WUL+'</span></div>':'<div class="ds-s">No hourly forecast for this day</div>');
    dayEl.classList.add('on');dayShade.classList.add('on');
    var sc=dayEl.querySelector('.ds-strip'),six=dayEl.querySelector('.wx-hc[data-h="6"]');
    if(sc)sc.scrollLeft=ix>0&&six?six.offsetLeft-sc.offsetLeft:0;   // other days open at 6 AM
  }
  function closeDay(){if(dayEl){dayEl.classList.remove('on');dayShade.classList.remove('on');}}
  root.addEventListener('click',function(e){var r=e.target.closest('[data-day]');if(r)openDay(+r.getAttribute('data-day'));});
  function windWord(m){return m<4?'Calm':m<12?'Light':m<20?'Breezy':m<30?'Windy':'Very windy';}

  /* headlines, most urgent first: storms (tap: cone), rain in the next 2 h, cooler outside, the week's highlights */
  function headList(w,days,hrs){
    var hl=highlights(days),nc=w.nowcast&&(w.nowcast.at||w.nowcast.state==='rain')?nowcastLine(w.nowcast):null,st=(D.storms&&D.storms.storms)||[],i;
    var cl=coolerLine(w,hrs);if(cl)hl=[cl].concat(hl);
    if(nc)hl.unshift(nc);
    for(i=Math.min(st.length,2)-1;i>=0;i--)hl.unshift({i:'storm',t:stormTitle(st[i]),s:st[i].dist_mi+' mi '+st[i].dir+' \u00b7 '+moveWord(st[i].moving),sid:st[i].id,cls:st[i].cat?' hu':st[i].cls==='TS'?' ts':''});   // nearest first
    return hl;
  }
  var scene=document.getElementById('forecast'),details=document.getElementById('details');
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
    var forecast=Solarium.forecast(key(t)+'T'+pad(t.h)+':00',hours,w.nowcast);
    var pages=[[{slot:0,hour:w}]];
    forecast.hours.forEach(function(x){
      var index=Math.floor(x.slot/6);
      if(!pages[index])pages[index]=[];
      pages[index].push(x);
    });
    pages=pages.filter(Boolean);
    return pages.map(function(page,i){
      var flip=i%2,marks='',labels='';
      if(!tracks[i])tracks[i]=Solarium.horizon(Solarium.weatherPoint,null,'hourly-'+i);
      page.forEach(function(item){
        var x=item.hour,slot=item.slot,f=.095+(slot%6)*.162,hr=slot?+x.t.slice(11,13):0;
        var pos='left:'+f*100+'%;top:'+Solarium.weatherPoint(flip?1-f:f).y*100+'%',kind=wk(x.code,x.is_day)[0];
        var pct=slot?x.precip_pct:forecast.currentRain;
        var time=slot?(hr%12||12)+(hr<12?' AM':' PM'):'Now';
        if(slot&&hr===0)time=dayName(x.t.slice(0,10)).slice(0,3)+' · '+time;
        marks+='<i class="'+(slot?'sol-dot':'sun')+'" style="'+pos+'"></i>';
        if(x.code!=null)marks+='<span class="wx-symbol icon-'+kind+'" style="'+pos+';animation-delay:'+(slot%6)*45+'ms">'+outline(kind)+'</span>';
        labels+='<span class="wx-hour" style="left:'+f*100+'%"><small>'+time+'</small>'+deg(x.temp_f)+
          '<span class="wx-chance'+(pct>0?' wet':'')+'">'+ic(I.drop)+rainPct(pct)+'</span></span>';
      });
      if(!i&&forecast.rain!=null){
        var at=w.nowcast.at,minute=at?(mins(at)-60*t.h+1440)%1440:t.mi+forecast.rain;
        var f=.095+.162*minute/60;
        marks+='<i class="wx-rain" style="left:'+f*100+'%;top:'+Solarium.weatherPoint(f).y*100+'%"></i>';
      }
      return '<div class="wx-page"><button class="wx-arc" title="Open hourly forecast" data-start="'+(i?esc(page[0].hour.t):'')+'">'+
        '<span class="sol-track">'+tracks[i]+marks+'</span>'+labels+'</button>'+
        (i?arrow(-1):'')+(i+1<pages.length?arrow(1):'')+'</div>';
    }).join('');
  }

  function tideLine(t){
    var plot=Solarium.tide(D.tides,key(t)+'T'+pad(t.h)+':'+pad(t.mi));
    if(!plot)return '';
    var e=plot.event,high=e.type==='H',x=plot.points?plot.x*100:50;
    var label=(high?'High':'Low')+' tide '+(e.t.slice(0,10)===key(t)?'':dayName(e.t.slice(0,10)).slice(0,3)+' ')+strTime(e.t)+' · '+e.ft+' ft';
    return (plot.points?'<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+plot.points+'"/></svg>'+
      '<i style="left:'+x+'%;top:'+(25+50*plot.y)+'%"></i>':'')+
      '<span class="'+(high?'high':'low')+'" style="left:'+Math.min(86,Math.max(14,x))+'%">'+label+'</span>';
  }

  function weekStrip(w,aq,t){
    var days=(w.days||[]).slice(0,7),lows=[],highs=[];
    days.forEach(function(d){
      if(d.lo_f!=null&&d.hi_f!=null){lows.push(d.lo_f);highs.push(d.hi_f);}
    });
    var min=Math.min.apply(null,lows),span=Math.max(1,Math.max.apply(null,highs)-min);
    var week=days.map(function(d,i){
      var k=wk(d.code,true),bar='';
      if(d.hi_f!=null&&d.lo_f!=null){
        var size=Math.max(6,100*(d.hi_f-d.lo_f)/span);
        var start=Math.min(100-size,100*(d.lo_f-min)/span);
        bar='<i style="left:'+start+'%;width:'+size+'%"></i>';
      }
      return '<button class="wx-day" data-day="'+i+'" aria-label="'+dayName(d.date)+', '+k[1]+', high '+deg(d.hi_f)+', low '+deg(d.lo_f)+'">'+
        '<small>'+dayName(d.date).slice(0,3)+'</small><span class="wx-icon">'+(d.code==null?'—':outline(k[0]))+'</span>'+
        '<span>'+deg(d.hi_f)+'<span class="wx-low"> / '+deg(d.lo_f)+'</span></span><span class="wx-range">'+bar+'</span></button>';
    }).join('');
    var uv=uvNow(w.uv,t),band=aq&&aq.band||'';
    var air=aq&&aq.us_aqi!=null?R(aq.us_aqi)+' '+band.charAt(0).toUpperCase()+band.slice(1):'—';
    var source='Open-Meteo'+(tide.hidden?'':' · NOAA');
    return '<div class="wx-week">'+(week||'<span>Extended forecast unavailable</span>')+'</div>'+
      '<button class="wx-metrics" title="Open forecast details">'+metric('Sunset',w.sunset?strTime(w.sunset):'—')+
      metric('Wind',wind(w))+metric('UV',uv==null?'—':R(uv)+' '+uvWord(R(uv)))+metric('AQI',esc(air))+
      '<span class="wx-credit">'+source+'</span></button>';
  }

  function draw(){
    var f=D.frame,w=f&&f.weather,t=HV.local();
    if(!w||w.temp_f==null){
      scene.innerHTML='<div class="wx-load">'+(failed||f?'Forecast unavailable':'Loading weather')+'</div>';
      actions.innerHTML=rail.innerHTML=tide.innerHTML='';details.hidden=tide.hidden=true;
      rail.classList.remove('with-tides');lastScene=lastMetrics=lastHours=lastTide='';return;
    }
    var stale=failed||f.stale,hours=(w.hours24||w.hourly||[]).filter(function(x){return x&&x.t&&x.temp_f!=null;});
    var data=Object.assign({},w,{nowcast:stale?null:w.nowcast});
    if(data.hi_f!=null)data.hi_f=Math.max(data.hi_f,data.temp_f);
    if(data.lo_f!=null)data.lo_f=Math.min(data.lo_f,data.temp_f);
    var n=data.nowcast,headline='';
    if(stale)headline='Saved forecast';
    else if(n&&n.state==='start'&&typeof n.mins==='number'&&n.mins>=0)headline=n.mins?'Rain in '+n.mins+' min':'Rain starting';
    else if(n&&(n.state==='rain'||n.state==='stop'))headline='Raining now';
    else if(w.feels_f!=null)headline='Feels like '+deg(w.feels_f);
    var place=(HV.cfg.place?esc(HV.cfg.place)+'&ensp; · &ensp;':'')+t.d+' '+HV.MONTHS[t.mo-1];
    var out='<button class="wx-current" aria-label="Open forecast details"><span class="wx-degrees">'+deg(w.temp_f)+'</span>'+
      '<span class="wx-conditions">'+wk(w.code,w.is_day)[1]+'<small>H '+deg(data.hi_f)+'&emsp;L '+deg(data.lo_f)+'</small></span>'+
      '<span class="wx-place"><span id="headline"></span><small>'+place+'</small></span></button>';
    var line=tideLine(t);
    if(line!==lastTide){
      tide.hidden=!line;tide.innerHTML=line;lastTide=line;
      rail.classList.toggle('with-tides',!!line);
    }
    var panel=hourlyArc(data,hours,t),metrics=weekStrip(data,f.aqi,t);
    if(lastHours!==panel){
      var page=R(rail.scrollLeft/rail.clientWidth)||0;
      rail.innerHTML=panel;lastHours=panel;
      rail.scrollLeft=page*rail.clientWidth;
    }
    if(lastScene!==out){scene.innerHTML=out;lastScene=out;}
    var message=document.getElementById('headline');
    if(message.textContent!==headline)message.textContent=headline;
    if(lastMetrics!==metrics){lastMetrics=metrics;actions.innerHTML=metrics;}
    if(!details.hidden)drawDetails(f,data,hours);
  }
  function show(start){
    if(!D.frame||!D.frame.weather)return;
    details.hidden=false;draw();details.scrollTop=0;
    var strip=root.querySelector('.wx-strip'),hour=start&&root.querySelector('[data-hour="'+start+'"]');
    if(strip)strip.scrollLeft=hour?hour.offsetLeft-strip.firstElementChild.offsetLeft:0;
  }
  scene.onclick=function(){show();};
  tide.onclick=function(){
    show();
    var tile=root.querySelector('.wx-tide');
    if(tile)tile.scrollIntoView({block:'nearest'});
  };
  actions.onclick=function(e){
    var day=e.target.closest('[data-day]');
    if(day)openDay(+day.dataset.day);
    else if(e.target.closest('.wx-metrics'))show();
  };
  rail.onclick=function(e){
    var step=e.target.closest('[data-step]'),arc=e.target.closest('.wx-arc');
    if(step){
      var page=step.parentNode,target=+step.dataset.step>0?page.nextElementSibling:page.previousElementSibling;
      if(target)rail.scrollTo({left:target.offsetLeft,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }else if(arc)show(arc.dataset.start);
  };
  document.getElementById('close').onclick=function(){details.hidden=true;};

  function drawDetails(f,w,hrs){
    var k=wk(w.code,w.is_day),i,days=w.days||[];
    var hl=headList(w,days,hrs).slice(0,3),hh='';
    for(i=0;i<hl.length;i++)hh+='<div class="g wx-h'+(hl[i].sid?' wx-storm'+hl[i].cls:'')+'"'+(hl[i].sid?' data-storm="'+hl[i].sid+'"':'')+'>'+ic(I[hl[i].i])+'<div><b>'+esc(hl[i].t)+'</b><span>'+esc(hl[i].s)+'</span></div></div>';
    var src=(HV.cfg.place||'Home')+' · Open-Meteo forecast';
    var top='<section class="wx-top"><div class="wx-hero"><div class="wx-ic">'+sym(k[0])+'</div><div><div class="wx-t tnum">'+R(w.temp_f)+'<sup>°</sup></div></div>'+
      '<div><div class="wx-c">'+k[1]+'</div><div class="wx-s">H '+deg(w.hi_f)+'  L '+deg(w.lo_f)+'<br>Feels like '+deg(w.feels_f)+(w.humidity_pct==null?'':' · Humidity '+R(w.humidity_pct)+'%')+'</div><div class="wx-src">'+esc(src)+(failed||f.stale?' · saved forecast':'')+'</div></div></div>'+
      '<div class="wx-hl">'+hh+'</div></section>';

    /* hourly, with a sunrise/sunset marker where one falls */
    var home=HV.local(),currentHour=key(home)+'T'+pad(home.h)+':00';
    var sr=w.sunrise?mins(w.sunrise):null,ss=w.sunset?mins(w.sunset):null,hs='';
    for(i=0;i<hrs.length;i++){var x=hrs[i],hh2=+x.t.slice(11,13),xk=wk(x.code,x.is_day)[0];
      hs+='<div class="wx-hc" data-hour="'+esc(x.t)+'"><small>'+(x.t===currentHour?'Now':hr12(hh2))+'</small>'+sym(xk)+'<b>'+R(x.temp_f)+'°</b><i>'+rainPct(x.precip_pct)+'</i></div>';
      var nx=hrs[i+1];
      if(nx&&nx.t.slice(0,10)===x.t.slice(0,10)){
        if(ss!=null&&w.sunset.slice(0,10)===x.t.slice(0,10)&&ss>hh2*60&&ss<(hh2+1)*60)hs+='<div class="wx-hc"><small>'+strTime(w.sunset).replace(' ','').toLowerCase()+'</small><span style="width:4.4vh;height:4.4vh">'+ic(I.set)+'</span><b style="font-size:2.3vh">Sunset</b><i></i></div>';
        if(sr!=null&&w.sunrise.slice(0,10)===x.t.slice(0,10)&&sr>hh2*60&&sr<(hh2+1)*60)hs+='<div class="wx-hc"><small>'+strTime(w.sunrise).replace(' ','').toLowerCase()+'</small><span style="width:4.4vh;height:4.4vh">'+ic(I.rise)+'</span><b style="font-size:2.3vh">Sunrise</b><i></i></div>';}}
    var hourly='<section class="g wx-hr"><h4>Hourly forecast</h4><div class="wx-strip">'+hs+'</div></section>';

    /* 7-day range bars */
    var lo=1e9,hi=-1e9;
    for(i=0;i<days.length;i++){if(days[i].lo_f<lo)lo=days[i].lo_f;if(days[i].hi_f>hi)hi=days[i].hi_f;}
    var span=Math.max(1,hi-lo),rows='';
    for(i=0;i<days.length;i++){var d=days[i],l=(d.lo_f-lo)/span*100,wd=Math.max(4,(d.hi_f-d.lo_f)/span*100),pt=(w.temp_f-d.lo_f)/Math.max(1,d.hi_f-d.lo_f)*100;
      rows+='<button class="wx-d" data-day="'+i+'"><span class="n">'+nm(d)+'</span><span class="ic">'+sym(wk(d.code,1)[0])+'</span><span class="p">'+(d.precip_pct>=20?R(d.precip_pct)+'%':'')+'</span><span class="lo tnum">'+R(d.lo_f)+'°</span>'+
        '<span class="bar"><u style="left:'+l+'%;width:'+Math.min(100-l,wd)+'%"></u>'+(i===0&&pt>=0&&pt<=100?'<i style="left:'+(l+Math.min(100-l,wd)*pt/100)+'%"></i>':'')+'</span><span class="hi tnum">'+R(d.hi_f)+'°</span></button>';}
    if(!days.length)rows='<div class="wx-s">Extended forecast unavailable</div>';
    var week='<section class="g wx-wk"><h4>7-day forecast</h4>'+rows+'</section>';

    /* conditions tiles */
    var nowS=HV.local(),nowM=nowS.h*60+nowS.mi,aq=f.aqi;
    var set=w.sunset?strTime(w.sunset):'—';
    var left=ss!=null?ss-nowM:0,toSet=(ss!=null&&nowM<ss)?'in '+(left>=60?Math.floor(left/60)+'h '+(left%60)+'m':left+' min'):(ss!=null?'down':'');
    var hasAir=aq&&aq.us_aqi!=null;
    var pmax=0,pwhen='';   // the wettest hour left today, for the precipitation tile
    for(i=0;i<hrs.length;i++){if(hrs[i].t.slice(0,10)!==hrs[0].t.slice(0,10))break;if(hrs[i].precip_pct>pmax){pmax=hrs[i].precip_pct;pwhen=hr12(+hrs[i].t.slice(11,13));}}
    var tiles=tile(I.drop,'Precipitation',w.precip_pct==null?'—':R(w.precip_pct)+'%',w.precip_pct==null?'':pmax>=20?'most likely '+pwhen:'chance today')+
      tile(I.set,'Sunset',set.replace(' ','<small style="font-size:.5em"> ')+'</small>',toSet)+
      (hasAir?tile(I.air,'Air quality',aq.us_aqi,String(aq.band||'')):
        tile(I.wind,'Wind',wind(w),w.wind_mph==null?'':windWord(toMph(w.wind_mph))))+
      uvTile(w.uv)+tideTile(D.tides);
    var out=top+hourly+'<section class="wx-bot">'+week+'<div class="wx-tiles">'+tiles+'</div></section>';
    if(out===last)return;
    var sc=root.querySelector('.wx-strip'),keep=sc?sc.scrollLeft:0;
    last=out;root.innerHTML=out;
    sc=root.querySelector('.wx-strip');if(sc)sc.scrollLeft=keep;
  }
  function loadF(){HVJson('/api/frame').then(function(d){failed=false;D.frame=d;draw();},function(){failed=true;draw();});}
  function loadT(){HVJson('/api/tides').then(function(d){D.tides=d;draw();},function(){});}
  function loadH(){if(HV.cfg.ha)HVJson('/api/ha/state').then(function(d){D.ha=d;draw();},function(){});}
  // ?storm=<id> (the launcher's storm button) opens that storm's cone once the list is in; ?storm=1 the nearest
  var askStorm=(location.search.match(/[?&]storm=([^&]+)/)||[])[1];
  function loadS(){HVJson('/api/storms').then(function(d){D.storms=d;draw();
    if(askStorm){var st=(d&&d.storms)||[],id=decodeURIComponent(askStorm),i,hit=null;for(i=0;i<st.length;i++)if(st[i].id===id)hit=st[i].id;
      if(!hit&&st.length)hit=st[0].id;askStorm=null;if(hit)openCone(hit);}},function(){});}   // the server decides when NHC is asked
  HV.solariumHeader({title:'Weather',onMinute:draw});
  loadF();loadT();loadS();loadH();setInterval(loadH,120000);setInterval(loadF,30000);setInterval(loadT,600000);setInterval(loadS,300000);
})();
