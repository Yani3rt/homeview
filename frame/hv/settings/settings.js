/* Setup owns only frame preferences. Shared edits stay in the Household editor. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  var c=HV.cfg,esc=HV.esc,screen=HV.SCREENS,house='/frame/hv/house/',faces='/frame/hv/faces/';
  var sheet=$('sheet'),tab='display',name='',photoCount=null;
  var labels={mode:'When idle',minutes:'Standby after',slide:'Photo interval',face:'Face interval',tall:'Portrait photos'};
  var titles={display:'Standby dimming',standby:'Standby',calendar:'Calendar',meals:'Meals',household:'Household'};
  var dock=HV.solariumShell({title:'Setup',active:'settings',onMinute:syncSchedule});
  var arrow='<svg viewBox="0 0 16 28" aria-hidden="true"><path d="M1 1l13 13L1 27"/></svg>';
  try{name=(localStorage.getItem('hv-display-name')||'').slice(0,30);}catch(e){}
  dock.innerHTML='<button id="display"><svg viewBox="0 0 32 28" aria-hidden="true"><rect x="1" y="1" width="30" height="20" rx="1.5"/><path d="M16 21v6m-6 0h12"/></svg>'+
    '<span><small>This display</small><span id="identity"></span></span></button>'+
    '<button id="all">All screens<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 12h28M20 2l10 10-10 10"/></svg></button>';
  function resolution(){return innerWidth+' × '+innerHeight;}
  function identity(){$('identity').textContent=name||resolution();}
  function value(key,v){
    if(key==='mode')return v==='off'?'Stay on':'Standby';
    if(key==='tall')return {blur:'Whole',pair:'Side by side',both:'Both'}[v];
    if(key==='minutes')return v+' min';
    return v<60?v+' sec':v/60+' min';
  }
  function row(label,detail,href,key,disabled){
    var tag=href?'a':key?'button':'div';
    return '<'+tag+' class="row"'+(href?' href="'+esc(href)+'"':key?' data-choice="'+key+'"':'')+(disabled?' disabled':'')+'>'+
      '<span>'+esc(label)+'</span><span>'+esc(detail)+'</span>'+(href||key?arrow:'')+'</'+tag+'>';
  }
  function option(key){
    return row(labels[key],value(key,HV.idleCfg[key]),null,key,key==='minutes'&&HV.idleCfg.mode==='off');
  }
  function syncSchedule(){
    if(tab!=='standby')return;
    var t=HV.local(),a=HVSched.at(HVSched.load(HV.facesOn()),t.dow,t.h*60+t.mi);
    $('rows').querySelector('a span+span').textContent=HVSched.blockName(a.block);
  }
  function rows(){
    if(tab==='display')return option('mode')+option('minutes');
    if(tab==='standby')return row('Faces & schedule','',faces)+option('slide')+option('face')+option('tall');
    if(tab==='calendar')return row('Calendars',(c.calendars||[]).length,house+'#calendars')+
      row('Backpack rules','',house+'#backpack')+row('Today','',screen.today)+row('Open calendar','',screen.calendar);
    if(tab==='meals')return row('Recipes',c.meals_source==='paprika'?'Paprika':c.paprika?'TheMealDB + Paprika':'TheMealDB',screen.meals)+
      row('Quick timers',(c.timers||[]).length,house+'#timers')+row('Weekly plan','',screen.meals+'?view=week')+row('Shopping list','',screen.shopping);
    return row('Home & units',c.home_name,house)+row('Time zone',c.timezone)+
      row('Smart Home',c.ha?c.ha_title:'Not configured',c.ha?screen.ha:null)+
      row('Cameras',c.camera?c.cameras.length:'Not configured',c.camera?screen.camera:null);
  }
  function draw(){
    var display=tab==='display';
    $('panel').classList.toggle('more',!display);
    $('title').textContent=titles[tab];
    $('amount').hidden=$('arc').hidden=!display;
    $('rows').innerHTML=rows();
    syncSchedule();
  }
  function select(key){
    tab=key;
    var buttons=$('sections').children;
    for(var i=0;i<buttons.length;i++)buttons[i].setAttribute('aria-pressed',String(buttons[i].dataset.tab===key));
    draw();$('rows').scrollTop=0;
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('panel').animate([{transform:'translateY(8px)',opacity:.55},{transform:'none',opacity:1}],{duration:260,easing:'ease-out'});
    }
  }
  function route(){
    var key=location.hash.slice(1);
    if(!Object.prototype.hasOwnProperty.call(titles,key))key='display';
    if(tab!==key)select(key);
  }
  window.addEventListener('hashchange',route);
  $('sections').onclick=function(e){
    var b=e.target.closest('button');if(!b||b.dataset.tab===tab)return;
    history.replaceState(null,'',location.pathname+location.search+'#'+b.dataset.tab);
    select(b.dataset.tab);
  };

  // The native range handles keyboard and touch. Its three stops follow
  // the same parabola as the ticks; a shade is not a backlight setting.
  function height(f){return 18+348*(f-.5)*(f-.5);}
  function scale(){
    var marks='';
    for(var i=0;i<=32;i++){
      var f=i/32,len=i%16?9:14,dx=(.5-f)*6;
      marks+='M'+(1000*f-dx)+' '+(height(f)-len)+'l'+(2*dx)+' '+2*len;
    }
    $('ticks').setAttribute('d',marks);
  }
  var position=null;
  function point(f){return 'translate('+(65*f)+'vw,'+(height(f)/10)+'vh)';}
  function dim(){
    var n=+$('shade').value,f=n/60;
    $('amount').textContent=n+'%';
    $('shade').setAttribute('aria-valuetext',n+'%');
    $('lit').setAttribute('stroke-dasharray',f*100+' 100');
    var marker=$('marker');
    if(position!==null&&position!==f&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      var path=[];
      for(var i=0;i<=12;i++)path.push({transform:point(position+(f-position)*i/12)});
      marker.animate(path,{duration:420,easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    marker.style.transform=point(f);position=f;
  }
  function save(key,v){
    var change={};change[key]=v;
    if(!HV.saveIdle(change))HV.toast('Storage unavailable. Changes won’t survive a reload.');
  }
  $('shade').oninput=dim;
  $('shade').onchange=function(){save('shade',+this.value);dim();};

  function dialog(title,html,wide){
    sheet.className=wide?'screens':'';
    sheet.innerHTML='<header><h2 id="choice">'+esc(title)+'</h2><button id="close">Close</button></header>'+html;
    sheet.showModal();sheet.scrollTop=0;
  }
  $('rows').onclick=function(e){
    var b=e.target.closest('[data-choice]');if(!b)return;
    var key=b.dataset.choice;
    dialog(labels[key],'<section>'+HV.idleOptions[key].map(function(v,i){
      return '<button data-key="'+key+'" data-index="'+i+'" aria-pressed="'+(v===HV.idleCfg[key])+'">'+value(key,v)+'</button>';
    }).join('')+'</section>');
  };
  sheet.onclick=function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.id==='close')sheet.close();
    else if(b.dataset.key){
      var key=b.dataset.key;
      save(key,HV.idleOptions[key][+b.dataset.index]);sheet.close();draw();
      $('rows').querySelector('[data-choice="'+key+'"]').focus();
    }
  };

  $('display').onclick=function(){
    var music=[c.sonos?'Sonos':'',c.spotify?'Spotify':''].filter(Boolean).join(' + ');
    dialog('This display','<form><input aria-label="Display name" placeholder="Display name" autocomplete="off" maxlength="30" value="'+esc(name)+'"><button>Save</button></form>'+
      '<dl><dt>Resolution</dt><dd>'+resolution()+'</dd><dt>Photos</dt><dd id="photos">…</dd><dt>Music</dt><dd>'+esc(music||'Not configured')+'</dd></dl>');
    if(photoCount!=null){$('photos').textContent=photoCount;return;}
    HVJson('/api/frame/photos').then(function(d){
      photoCount=(d.media||d.photos||[]).length;if($('photos'))$('photos').textContent=photoCount;
    },function(){if($('photos'))$('photos').textContent='Unavailable';});
  };
  sheet.onsubmit=function(e){
    e.preventDefault();
    var input=sheet.querySelector('input'),v=input.value.trim();
    try{localStorage.setItem('hv-display-name',v);}
    catch(err){input.setCustomValidity('Storage unavailable');input.reportValidity();return;}
    name=v;identity();sheet.close();
  };
  $('all').onclick=function(){
    var links=[['Home',screen.launcher],['Today',screen.today],['Calendar',screen.calendar],['Weather',screen.weather],
      ['Tonight',screen.dinner],['Meals',screen.meals],['Shopping',screen.shopping],['Timer',screen.timer],
      ['Photos',screen.photos],['Standby',screen.standby],['Night',screen.night],['Faces & schedule',faces],
      ['Household',house],['Music',(c.sonos||c.spotify)&&screen.music],['Camera',c.camera&&screen.camera],['Smart Home',c.ha&&screen.ha]];
    dialog('All screens','<nav>'+links.filter(function(item){return item[1];}).map(function(item){
      return '<a href="'+item[1]+'">'+esc(item[0])+'</a>';
    }).join('')+'</nav>',true);
  };
  scale();$('shade').value=HV.idleCfg.shade;dim();identity();
  draw();route();
})();
