/* HomeView Calendar. Sources: /api/frame (calendar_events, weather.days, calendars), /api/meals/plan (dinners).
   Calendars, their names and colors come from config.json (HV.cfg.calendars).
   Selected day, seven days ahead and month grid share a full agenda sheet. ES5. */
(function(){
  var root=document.getElementById('root'),sheet=document.getElementById('sheet'),scrim=document.getElementById('scrim'),esc=HV.esc,pad=HV.pad;
  var DOW=HV.DAYS,MON=HV.MONTHS;
  var CAL=Object.create(null);(HV.cfg.calendars||[]).forEach(function(c){CAL[c.key]={n:c.name,c:c.color||'#ff9f0a'};});
  var FALLBACK={n:'Calendar',c:'#ff9f0a'};
  var D={frame:null,plan:null},hidden=Object.create(null),vm=null,last='';

  function key(o){return o.y+'-'+pad(o.mo)+'-'+pad(o.d);}
  function dk(d){return key(HV.local(d));}
  function dnum(k){var p=k.split('-');return Math.round(Date.UTC(+p[0],+p[1]-1,+p[2])/864e5);}
  function fromNum(n){var d=new Date(n*864e5);return {y:d.getUTCFullYear(),mo:d.getUTCMonth()+1,d:d.getUTCDate(),dow:d.getUTCDay()};}
  function kOf(n){return key(fromNum(n));}
  function st(d){return HV.hm(d)+' '+HV.ampm(d);}
  function R(n){return Math.round(n);}
  function todayN(){return dnum(key(HV.local()));}
  function ico(p){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';}
  var FORK=ico('<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M7 7h4M17 21V3c-2 1-3 4-3 8h3"/>');
  var CHEV_L=ico('<path d="M15 5l-7 7 7 7"/>'),CHEV_R=ico('<path d="M9 5l7 7-7 7"/>');

  /* events as {e, a, b, s} with a..b the first/last day number covered */
  function events(){
    var f=D.frame,ev=f&&(f.calendar_events||f.events)||[],out=[],i,e,s,a,b;
    for(i=0;i<ev.length;i++){e=ev[i];if(hidden[e.cal])continue;
      s=new Date(e.start);a=dnum(dk(s));
      if(e.all_day&&e.end)b=dnum(dk(new Date(e.end)))-1;
      else if(e.end)b=dnum(dk(new Date(new Date(e.end).getTime()-1000)));
      else b=a;
      if(b<a)b=a;
      out.push({e:e,a:a,b:b,s:s});}
    return out;
  }
  function onDay(all,n){
    var r=[],i;for(i=0;i<all.length;i++)if(all[i].a<=n&&all[i].b>=n)r.push(all[i]);
    r.sort(function(x,y){return (x.e.all_day===y.e.all_day?0:x.e.all_day?-1:1)||x.s-y.s;});
    return r;
  }
  function wxFor(n){
    var w=D.frame&&D.frame.weather,ds=w&&w.days||[],k=kOf(n),i;
    for(i=0;i<ds.length;i++)if(ds[i].date===k)return ds[i];
    return null;
  }
  function mealFor(n){var P=D.plan;return P&&P.days?P.days[kOf(n)]||null:null;}
  function mealName(m){return m&&m.name?m.name:'';}

  function weekRows(all){
    var t=selected==null?todayN():selected,h='',i,n;
    var K=D.plan,maxMeal=todayN()+6;
    for(i=0;i<7;i++){n=t+i;var o=fromNum(n),es=onDay(all,n),w=wxFor(n),mh='',eh='',j;
      var lab=n===todayN()?'Today':DOW[o.dow].slice(0,3)+' '+o.d;
      var ws=w?R(w.hi_f)+'° / '+R(w.lo_f)+'°'+(w.precip_pct>=30?' <u>'+R(w.precip_pct)+'%</u>':''):'';
      var shownN=es.length>2?1:es.length;
      for(j=0;j<shownN;j++){var x=es[j];
        eh+='<div class="cl-e"><i style="background:'+esc((CAL[x.e.cal]||FALLBACK).c)+'"></i>'+(x.e.all_day?'':'<em>'+label(x.e,n)+'</em>')+'<span>'+esc(x.e.title)+'</span></div>';}
      if(es.length>2)eh+='<div class="cl-e more">+'+(es.length-1)+' more</div>';
      if(!es.length)eh='<div class="cl-e none">'+(status()?'':'Nothing planned')+'</div>';
      var nm=mealName(mealFor(n));
      if(nm)mh='<div class="cl-dn">'+FORK+'<span>'+esc(nm)+'</span></div>';
      else if(K&&n>=todayN()&&n<=maxMeal)mh='<div class="cl-dn none"><span>No dinner planned</span></div>';
      else mh='<div class="cl-dn none"></div>';
      h+='<button class="cl-day'+(n===todayN()?' today':'')+'" data-day="'+n+'"><div class="cl-lb"><b>'+lab+'</b><span>'+ws+'</span></div><div class="cl-evs">'+eh+'</div>'+mh+'</button>';}
    return h;
  }

  function monthGrid(all){
    var y=vm.y,mo=vm.mo,first=dnum(y+'-'+pad(mo)+'-01'),f=fromNum(first),start=first-f.dow;
    var dim=new Date(Date.UTC(y,mo,0)).getUTCDate(),rows=Math.ceil((f.dow+dim)/7),t=todayN(),h='',i,j;
    for(i=0;i<rows*7;i++){var n=start+i,o=fromNum(n),es=onDay(all,n),seen={},dots='',c=0;
      for(j=0;j<es.length&&c<3;j++){var cal=es[j].e.cal;if(!seen[cal]){seen[cal]=1;dots+='<i style="background:'+esc((CAL[cal]||FALLBACK).c)+'"></i>';c++;}}
      h+='<button class="cl-c'+(o.mo!==mo?' out':'')+(n===t?' today':'')+(o.dow===0||o.dow===6?' wk':'')+'" data-day="'+n+'" aria-label="'+DOW[o.dow]+' '+MON[o.mo-1]+' '+o.d+', '+es.length+' events"><b>'+o.d+'</b><span class="cl-dots">'+dots+'</span></button>';}
    var away=vm.y!==HV.local().y||vm.mo!==HV.local().mo;
    return '<div class="cl-mh"><b>'+MON[mo-1]+' '+y+'</b><div class="cl-nav">'+(away?'<button class="w" data-nav="0">Today</button>':'')+
      '<button data-nav="-1" aria-label="Previous month">'+CHEV_L+'</button><button data-nav="1" aria-label="Next month">'+CHEV_R+'</button></div></div>'+
      '<div class="cl-wl"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>'+
      '<div class="cl-mg" style="grid-template-rows:repeat('+rows+',minmax(0,1fr))">'+h+'</div>';
  }

  var selected=null,mode='day',opened=null,failed=false,lastSheet='';
  var curve=Solarium.horizon(Solarium.dayPoint);
  var actions=HV.solariumShell({title:'Calendar',onMinute:function(){if(actions)draw();}});
  var dateIcon='<rect x="2" y="4" width="20" height="18" rx="2"/><path d="M7 2v4m10-4v4M2 9h20"/>';
  actions.innerHTML='<button data-view="day">'+ico(dateIcon)+'Today</button>'+
    '<button data-view="week">'+ico('<rect x="2" y="2" width="20" height="20" rx="1"/><path d="M2 9h20M2 15h20M9 2v20M15 2v20"/>')+'Week</button>'+
    '<button data-view="month">'+ico(dateIcon+'<path stroke-dasharray=".2 3.8" d="M6 13h13M6 17h13"/>')+'Month</button>';
  actions.onclick=function(ev){
    var b=ev.target.closest('[data-view]');if(!b)return;
    mode=b.getAttribute('data-view');
    if(mode==='day')selected=null;
    vm=fromNum(selected==null?todayN():selected);
    draw();
  };

  function status(){
    if(failed)return 'Calendar offline';
    if(!D.frame)return 'Loading calendar';
    var sources=D.frame.calendars||[];
    if(!sources.length&&!Object.keys(CAL).length)return 'No calendars connected';
    return sources.some(function(c){return c.status!=='ok';})?'Calendar out of date':'';
  }
  function filters(){
    var h='<div class="cl-chips">';
    Object.keys(CAL).forEach(function(k){
      h+='<button class="cl-chip'+(hidden[k]?' off':'')+'" data-cal="'+esc(k)+'" style="--c:'+esc(CAL[k].c)+'" aria-pressed="'+(!hidden[k])+'"><i></i>'+esc(CAL[k].n)+'</button>';
    });
    return h+'</div>';
  }

  function label(e,n){
    if(e.all_day)return 'All day';
    var start=new Date(e.start);
    if(dnum(dk(start))<n)return 'Until '+(e.end&&dnum(dk(new Date(e.end)))===n?st(new Date(e.end)):'midnight');
    return st(start);
  }

  function dayView(all,n){
    var day=fromNum(n),today=n===todayN(),weekStart=n-(day.dow+6)%7;
    var name=DOW[day.dow]+', '+MON[day.mo-1]+' '+day.d;
    var h='<div class="cl-title"><button data-day="'+n+'" aria-label="Agenda for '+name+'">'+name+'</button>'+
      '<button data-step="-1" aria-label="Previous day">'+CHEV_L+'</button><button data-step="1" aria-label="Next day">'+CHEV_R+'</button></div>';
    h+='<div class="cl-days">';
    for(var i=weekStart;i<weekStart+7;i++){
      var d=fromNum(i);
      h+='<button data-select="'+i+'" aria-pressed="'+(i===n)+'">'+DOW[d.dow].slice(0,3)+' '+d.d+'</button>';
    }
    h+='</div>';
    var es=onDay(all,n).map(function(x){return x.e;});
    var agenda=Solarium.agenda(es,today?Math.floor(HV.now().getTime()/60000)*60000:-Infinity);
    if(agenda.dense){
      return h+'<div class="cl-list">'+agenda.items.map(function(e){
        return '<button data-day="'+n+'"><i style="background:'+esc((CAL[e.cal]||FALLBACK).c)+'"></i><time>'+label(e,n)+'</time><span>'+esc(e.title)+'</span></button>';
      }).join('')+'</div>';
    }
    h+='<button class="cl-arc" data-day="'+n+'" aria-label="Open full agenda for '+name+'"><span class="sol-track">'+curve;
    if(today)h+='<span class="cl-now" style="top:'+Solarium.dayPoint(.085).y*100+'%"><i class="sun"></i><time></time></span>';
    var positions=today?[.35,.615,.835]:[.13,.405,.695];
    agenda.items.forEach(function(e,j){
      var f=positions[j];
      h+='<span class="sol-dot" style="left:'+f*100+'%;top:'+Solarium.dayPoint(f).y*100+'%"><span class="cl-marker" style="animation-delay:'+j*65+'ms">'+
        label(e,n)+'<span>'+esc(e.title)+'</span></span></span>';
    });
    if(!agenda.items.length)h+='<span class="cl-clear">'+(status()?'':es.length?'View earlier events':'Nothing planned')+'</span>';
    return h+'</span></button>';
  }

  function draw(){
    var n=selected==null?todayN():selected,all=events();
    var out=mode==='day'?dayView(all,n):mode==='week'?'<div class="cl-week">'+weekRows(all)+'</div>':'<div class="cl-month">'+monthGrid(all)+'</div>';
    if(status())out+='<span class="cl-status">'+esc(status())+'</span>';
    if(out!==last){
      last=out;root.innerHTML=out;
      Array.prototype.forEach.call(actions.children,function(b){b.setAttribute('aria-pressed',b.getAttribute('data-view')===mode);});
    }
    var now=root.querySelector('.cl-now time');
    if(now)now.textContent=HV.hm()+' '+HV.ampm();
    if(opened!=null)openDay(opened);
  }

  /* ---------- day sheet ---------- */
  function openDay(n){
    var o=fromNum(n),es=onDay(events(),n),w=wxFor(n),m=mealFor(n),nm=mealName(m),h,i;
    var line=[];
    if(w)line.push('High '+R(w.hi_f)+'°, low '+R(w.lo_f)+'°'+(w.precip_pct>=30?', '+R(w.precip_pct)+'% chance of precipitation':''));
    var diff=n-todayN();
    h='<div class="cl-sh"><div><h2>'+(diff===0?'Today, ':diff===1?'Tomorrow, ':'')+DOW[o.dow]+', '+MON[o.mo-1]+' '+o.d+'</h2><p>'+esc(line.join(' · ')||(es.length+(es.length===1?' event':' events')))+'</p></div><button class="hv-pill primary" id="sx">Close</button></div>';
    h+=filters();var ev='';
    for(i=0;i<es.length;i++){var x=es[i],e=x.e,when=e.all_day?'All day':st(x.s)+(e.end?' – '+st(new Date(e.end)):'');
      if(!e.all_day&&e.end&&dk(x.s)!==dk(new Date(e.end))){
        var end=new Date(e.end),o1=HV.local(x.s),o2=HV.local(end);
        when=MON[o1.mo-1].slice(0,3)+' '+o1.d+' '+st(x.s)+' – '+MON[o2.mo-1].slice(0,3)+' '+o2.d+' '+st(end);
      }
      if(x.b>x.a&&e.all_day)when='All day · through '+MON[fromNum(x.b).mo-1].slice(0,3)+' '+fromNum(x.b).d;
      ev+='<div class="cl-ev"><i style="background:'+esc((CAL[e.cal]||FALLBACK).c)+'"></i><div><b>'+esc(e.title)+'</b><span>'+esc(when+(e.location?' · '+String(e.location).split('\n')[0]:'')+' · '+(CAL[e.cal]||FALLBACK).n)+'</span></div></div>';}
    if(!ev)ev='<div class="hv-empty">'+esc(status()||'Nothing planned')+'</div>';
    var dn='';
    if(nm){var th=m&&m.thumb;
      dn='<div class="cl-sd'+(th?'':' plain')+'">'+(th?'<img alt="" src="'+esc(th)+'/medium" onerror="this.parentNode.className=\'cl-sd plain\';this.parentNode.removeChild(this)">':'')+'<div><small>Dinner</small>'+esc(nm)+'</div></div>';}
    else if(D.plan)dn='<div class="cl-sd plain"><div><small>Dinner</small>Not planned yet</div></div>';
    h+='<div class="cl-sx"><div>'+ev+'</div><div>'+dn+'</div></div>';
    if(opened===n&&lastSheet===h)return;
    if(opened!==n)sheet.scrollTop=0;
    opened=n;lastSheet=h;sheet.innerHTML=h;sheet.classList.add('on');scrim.classList.add('on');
    document.getElementById('sx').onclick=closeSheet;
  }
  function closeSheet(){opened=null;sheet.classList.remove('on');scrim.classList.remove('on');}
  scrim.onclick=closeSheet;

  sheet.onclick=function(ev){
    var b=ev.target.closest('[data-cal]');if(!b)return;
    var k=b.getAttribute('data-cal');hidden[k]=!hidden[k];draw();
  };
  root.onclick=function(ev){
    var pick=ev.target.closest('[data-select]'),step=ev.target.closest('[data-step]');
    if(step||pick){
      var n=selected==null?todayN():selected;
      selected=step?n+Number(step.getAttribute('data-step')):Number(pick.getAttribute('data-select'));
      if(selected===n)openDay(n);
      if(selected===todayN())selected=null;
      draw();return;
    }
    var t=ev.target.closest('[data-day],[data-nav]');if(!t)return;
    var nv=t.getAttribute('data-nav'),d=t.getAttribute('data-day');
    if(nv!=null){var td=HV.local();
      if(nv==='0')vm={y:td.y,mo:td.mo};
      else{var mo=vm.mo+(+nv),y=vm.y;if(mo<1){mo=12;y--;}if(mo>12){mo=1;y++;}vm={y:y,mo:mo};}
      draw();}
    else if(d)openDay(+d);
  };

  var qo=location.search.match(/[?&]open=(\d+)/);
  function loadF(){
    HVJson('/api/frame').then(function(d){
      failed=false;D.frame=d;draw();
      if(qo){openDay(todayN()+Number(qo[1]));qo=null;}
    },function(){failed=true;draw();});
  }
  function loadK(){HVJson('/api/meals/plan').then(function(d){if(d&&d.ok!==false){D.plan=d;draw();}},function(){});}
  draw();loadF();loadK();setInterval(loadF,300000);setInterval(loadK,60000);
})();
