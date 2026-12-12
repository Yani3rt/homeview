/* Meals: browse and search TheMealDB, plan dinners for the next 7 days. ES5 (old WebView).
   Reads : GET /api/meals/categories, /api/meals/browse?category=, /api/meals/search?q=, /api/meals/random,
           /api/meals/recipe?id=, /api/meals/plan, /api/meals/favorites (favorites + usuals from the plan history)
   Writes: POST /api/meals/plan {date, id}  (id null clears the day), POST /api/meals/favorites {id, on}
   Pick a dinner (and ?plan=) opens on Favorites, or Usuals when nothing is hearted yet, then Paprika.
   Paprika only (config.json meals.provider "paprika", HV.cfg.meals_source): no TheMealDB; All + Paprika categories, most-used first.
   Paprika (when config.json has a paprika login): GET /api/meals/paprika?category= ; its recipes' ids start with "p". 
   URL   : ?view=week opens the week; ?plan=YYYY-MM-DD picks a dinner for that day; ?q= starts a search;
           ?open=<recipe id> opens a recipe (handy for screenshots). */
(function(){
  var root=document.getElementById('root'),esc=HV.esc,PO=HV.cfg.meals_source==='paprika';
  var CHECK='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var PLATE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/></svg>';
  var SEARCH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  var HEART='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>';
  var BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  function q(k){var m=location.search.match(new RegExp('[?&]'+k+'=([^&]*)'));return m?decodeURIComponent(m[1].replace(/\+/g,' ')):'';}
  function $(i){return document.getElementById(i);}
  function pd(s){var p=s.split('-');return new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));}
  function dayShort(k){var d=pd(k);return HV.DAYS[d.getUTCDay()].slice(0,3);}
  function dayLong(k){var d=pd(k);return HV.DAYS[d.getUTCDay()]+', '+HV.MONTHS[d.getUTCMonth()].slice(0,3)+' '+d.getUTCDate();}
  function img(u,size){return u?String(u)+'/'+(size||'medium'):'';}   // TheMealDB serves /small, /medium, /large

  var find=document.createElement('div');
  find.className='ml-find';
  find.setAttribute('role','search');
  find.innerHTML=SEARCH+
    '<input id="q" type="search" placeholder="Search recipes" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Search recipes">'+
    '<button class="ml-clr" id="qclr" hidden aria-label="Clear">&times;</button>';
  HV.solariumHeader({title:'Meals',active:'meals',showBrand:false,headerEnd:find});
  root.parentNode.appendChild(root);   // Header search precedes filters in keyboard order.
  var S={view:q('view')==='week'?'week':'browse',cats:[],cat:'',q:q('q'),results:null,err:'',plan:null,
         planFor:/^\d{4}-\d{2}-\d{2}$/.test(q('plan'))?q('plan'):'',cur:null,sel:'',busy:false,seq:0,
         mine:'',favState:'loading',favs:[],usuals:[],pap:false,papCat:'',papInfo:null,papT:null};   // pap: showing Paprika recipes   // mine: 'fav' or 'usual' while one of those chips is showing

  root.innerHTML='<div class="ml-banner" id="banner" hidden></div><div class="ml-filters" id="filters">'+
    '<div id="rail"><button data-shift="-1" aria-label="Previous categories">'+BACK+'</button>'+
    '<div class="ml-chips" id="chips"></div><button data-shift="1" aria-label="More categories">'+BACK+'</button></div>'+
    '<button class="ml-chip" data-random="1">Surprise me</button></div>'+
    '<div class="ml-scroll" id="scroll"><div class="ml-note" id="note"></div><div class="ml-grid" id="grid"></div>'+(PO?'':'<div class="ml-credit">Recipes from TheMealDB (themealdb.com)</div>')+'</div>'+
    '<div class="ml-dt" id="dt"></div><div class="ml-scrim" id="scrim"></div>'+
    '<div class="hv-sheet ml-sheet" id="psheet"><div class="ml-sh"><div style="flex:1;min-width:0"><h2 id="ptitle">Plan dinner</h2></div>'+
    '<button class="hv-pill" id="pcancel">Cancel</button></div><div class="ml-pds" id="pds"></div><div class="ml-sf"><span class="h" id="phint"></span><button class="hv-pill primary" id="pgo" style="padding:0 4vw">Plan</button></div></div>';
  $('meal-actions').innerHTML='<div class="ml-seg" id="seg"></div><a href="'+HV.SCREENS.dinner+'">Tonight</a><a href="'+HV.SCREENS.shopping+'">Shopping</a>';
  $('q').value=S.q;$('qclr').hidden=!S.q;

  /* ---------- the plan ---------- */
  function plannedOn(id){var w=(S.plan&&S.plan.week)||[],i;for(i=0;i<w.length;i++)if(w[i].meal&&w[i].meal.id===id)return w[i].date;return '';}
  function isFav(id){for(var i=0;i<S.favs.length;i++)if(S.favs[i].id===id)return true;return false;}
  function loadFavs(){return HVJson('/api/meals/favorites').then(function(d){S.favs=d.favorites||[];S.usuals=d.usuals||[];S.favState='ready';},
    function(){S.favState='failed';});}
  function ago(day){var t=S.plan?S.plan.today:'',n=t?Math.round((pd(t)-pd(day))/864e5):-1;
    return n===0?'tonight':n===1?'yesterday':n>1?n+' days ago':dayLong(day);}
  function loadPlan(){
    var seq=++planSeq;
    return HVJson('/api/meals/plan').then(function(d){
      if(seq!==planSeq)return;
      var changed=S.planError||!S.plan||JSON.stringify(S.plan.week)!==JSON.stringify(d.week);
      S.plan=d;S.planError=false;
      return changed;
    },function(){if(seq===planSeq){S.planError=true;return true;}});
  }
  var planSeq=0,recipeSeq=0;

  /* ---------- top bar ---------- */
  function drawSeg(){
    var n=S.plan?S.plan.planned_7:0;
    $('seg').innerHTML='<button data-view="browse" aria-pressed="'+(S.view==='browse')+'">Browse</button>'+
      '<button data-view="week" aria-pressed="'+(S.view==='week')+'">Week'+(S.plan?' · '+n+'/7':'')+'</button>';
  }
  var rail=$('rail'),chips=$('chips'),prev=rail.firstElementChild,next=rail.lastElementChild;
  function updateArrows(){
    var start=chips.scrollLeft<=1,end=chips.scrollLeft+chips.clientWidth>=chips.scrollWidth-1;
    if(prev.disabled!==start)prev.disabled=start;
    if(next.disabled!==end)next.disabled=end;
  }
  function measureChips(){
    // Compare with the whole rail, not the space left after showing the arrows.
    rail.classList.toggle('overflow',chips.scrollWidth>rail.clientWidth+1);
    updateArrows();
  }
  chips.onscroll=updateArrows;
  new ResizeObserver(measureChips).observe(rail);
  document.fonts.ready.then(measureChips);

  function drawChips(){
    $('filters').hidden=S.view!=='browse';
    if(S.view!=='browse')return;
    var h=PO?'<button class="ml-chip'+(S.pap&&!S.papCat&&!S.q?' on':'')+'" data-pap="">All'+(S.papInfo&&S.papInfo.count?' <b>'+S.papInfo.count+'</b>':'')+'</button>':
      '<button class="ml-chip'+(!S.cat&&!S.q&&!S.mine&&!S.pap?' on':'')+'" data-cat="">Ideas</button>';
    h+=
      '<button class="ml-chip fv'+(S.mine==='fav'?' on':'')+'" data-mine="fav">'+HEART+'Favorites'+(S.favs.length?' <b>'+S.favs.length+'</b>':'')+'</button>'+
      (S.usuals.length?'<button class="ml-chip'+(S.mine==='usual'?' on':'')+'" data-mine="usual">Usuals</button>':'');
    if(!PO&&HV.cfg.paprika)h+='<button class="ml-chip pp'+(S.pap&&!S.papCat?' on':'')+'" data-pap="">Paprika'+(S.papInfo&&S.papInfo.count?' <b>'+S.papInfo.count+'</b>':'')+'</button>';
    if(PO||(S.pap&&S.papInfo)){
      var categories=S.papInfo?S.papInfo.categories:S.cats.map(function(c){return c.name;});
      categories.forEach(function(c){
        h+='<button class="ml-chip'+(S.pap&&S.papCat===c?' on':'')+'" data-pap="'+esc(c)+'">'+esc(c)+'</button>';
      });
    }else S.cats.forEach(function(c){h+='<button class="ml-chip'+(S.cat===c.name?' on':'')+'" data-cat="'+esc(c.name)+'">'+esc(c.name)+'</button>';});
    chips.innerHTML=h;
    measureChips();
  }
  function drawBanner(){
    var picking=S.planFor&&S.view==='browse',b=$('banner');
    $('root').classList.toggle('week',S.view==='week');
    $('root').classList.toggle('picking',!!picking);
    b.hidden=!picking;
    if(picking){
      b.innerHTML=esc(dayLong(S.planFor))+'<button id="bx" aria-label="Cancel picking a day">×</button>';
      $('bx').onclick=function(){S.planFor='';drawBanner();};
    }
  }

  /* ---------- browse ---------- */
  function card(r){
    var on=plannedOn(r.id),mt=r.times?(r.times===1?'Once':r.times+' times')+' · '+ago(r.last):[r.category,PO&&r.area==='Paprika'?'':r.area].filter(Boolean).join(' · ');
    return '<button class="ml-card" data-id="'+esc(r.id)+'"><div class="k-photo ml-ph">'+PLATE+(r.thumb?'<img alt="" loading="lazy" decoding="async" src="'+esc(img(r.thumb,'medium'))+'" onload="this.className=\'ld\'">':'')+
      (isFav(r.id)?'<span class="ml-fv">'+HEART+'</span>':'')+(on?'<span class="ml-badge pl">'+esc(on===S.plan.today?'Tonight':dayShort(on))+'</span>':'')+'</div>'+
      '<div class="ml-caption"><div class="ml-nm">'+esc(r.name)+'</div>'+(r.times?'<div class="ml-mt">'+esc(mt)+'</div>':'')+'</div></button>';
  }
  function empty(t,s){return '<div class="ml-empty"><b>'+esc(t)+'</b>'+(s?'<span>'+esc(s)+'</span>':'')+'</div>';}
  function drawBrowse(){
    var g=$('grid'),n=$('note');
    if(S.mine&&S.favState!=='ready'){n.textContent='';g.innerHTML=empty(S.favState==='failed'?'Favorites unavailable':'Loading favorites');return;}
    if(S.mine){var L=S.mine==='fav'?S.favs:S.usuals,h2='';
      n.textContent='';
      if(!L.length){g.innerHTML=S.mine==='fav'?empty('No favorites yet'):empty('No usuals yet');return;}
      L.forEach(function(r){h2+=card(r);});g.innerHTML=h2;return;}
    if(S.err){n.textContent='';g.innerHTML=empty('Recipes did not load',S.err);return;}
    var P=S.pap&&S.papInfo;
    if(P&&S.results&&!S.results.length){n.textContent='';g.innerHTML=P.syncing?empty('Getting your Paprika recipes','The first sync can take a few minutes'):
      empty(P.error?'Paprika did not sync':'No Paprika recipes here',P.error);return;}
    if(!S.results){n.textContent='';g.innerHTML=empty('Loading recipes');return;}
    if(!S.results.length){n.textContent='';g.innerHTML=empty('No recipes found');return;}
    n.textContent=P&&(P.syncing||P.error)?(P.error||'Syncing Paprika'):'';
    var h='';S.results.slice(0,60).forEach(function(r){h+=card(r);});g.innerHTML=h;
  }
  function fetchList(url){
    $('scroll').scrollTop=0;
    var my=++S.seq,pap=url.indexOf('/api/meals/paprika')===0;S.mine='';S.pap=pap;if(!pap)S.papCat='';S.results=null;S.err='';draw();
    clearTimeout(S.papT);
    HVJson(url).then(function(d){if(my!==S.seq)return;S.results=d.results||[];
      if(pap){S.papInfo=d;if(d.syncing)S.papT=setTimeout(function(){if(my===S.seq&&S.pap)fetchList(url);},20000);}   // show recipes as the sync brings them
      draw();},
      function(e){if(my!==S.seq)return;S.err=(e&&e.message)||'TheMealDB did not answer';draw();});
  }
  function showMine(k){S.seq++;S.mine=k;S.pap=false;S.papCat='';S.cat='';S.q='';S.err='';$('q').value='';$('qclr').hidden=true;draw();$('scroll').scrollTop=0;}
  function startPick(){   // planning a day: the household's own dinners first, then ideas
    if(S.favs.length)showMine('fav');else if(S.usuals.length)showMine('usual');else if(HV.cfg.paprika&&!PO)fetchList('/api/meals/paprika');
    else if(!S.results||S.mine)ideas();else draw();
  }
  function ideas(){   // a different main-course category each day, so the first screen changes
    S.cat='';
    if(PO){S.papCat='';fetchList('/api/meals/paprika');return;}   // Paprika only: everything, favorites and top-rated first
    if(!S.cats.length){S.idea='';fetchList('/api/meals/browse');return;}
    var t=HV.local(),n=Math.round(Date.UTC(t.y,t.mo-1,t.d)/864e5),pool=S.cats.filter(function(c){return !/^(Dessert|Starter|Side|Breakfast|Goat|Miscellaneous)$/.test(c.name);});
    if(!pool.length)pool=S.cats;
    var c=pool[n%pool.length];S.idea=c.name;
    fetchList('/api/meals/browse?category='+encodeURIComponent(c.name));
  }

  /* ---------- the week ---------- */
  function drawWeek(){
    var g=$('grid'),n=$('note'),P=S.plan;
    if(!P||S.planError){n.textContent='';g.innerHTML=empty(S.planError?'Meal plan unavailable':'Loading the plan');return;}
    n.textContent='';
    var h='';
    P.week.forEach(function(w,i){var m=w.meal,lab=i===0?'Tonight':i===1?'Tomorrow':dayShort(w.date)+' '+pd(w.date).getUTCDate();
      var pick=' data-pick="'+esc(w.date)+'"',pic=m&&m.thumb?'<img alt="" src="'+esc(img(m.thumb))+'" onload="this.className=\'ld\'">':'';
      h+='<div class="ml-wd"><div class="d">'+esc(lab)+'</div>'+
        (m?'<button class="r" data-id="'+esc(m.id)+'"><div class="k-photo">'+PLATE+pic+'</div><span>'+esc(m.name)+'</span></button>'+
          '<div class="acts"><button'+pick+'>Change</button><button data-clear="'+esc(w.date)+'">Clear</button></div>':
          '<button class="r free"'+pick+'><div>+</div>Pick a dinner</button>')+'</div>';});
    g.innerHTML='<div class="ml-wk">'+h+'</div>';
  }

  function draw(){
    drawSeg();drawChips();drawBanner();
    if(S.view==='week')drawWeek();else drawBrowse();
    var grid=$('grid');
    grid.classList.toggle('short',grid.childElementCount<=4&&!grid.querySelector('.ml-wk'));
  }

  /* ---------- recipe detail ---------- */
  function openRecipe(id){
    var dt=$('dt'),seq=++recipeSeq;S.cur=null;
    dt.innerHTML='<div class="ml-dl"><button class="ml-x" id="dx">'+BACK+'Recipes</button><div class="nop">'+PLATE+'</div></div><div class="ml-dr"><div class="ml-src">Loading</div></div>';
    dt.classList.add('on');document.body.classList.add('hv-cover');$('dx').onclick=closeRecipe;
    HVJson('/api/meals/recipe?id='+encodeURIComponent(id)).then(function(d){
      if(seq!==recipeSeq)return;
      S.cur=d.recipe;S.cur.ingredients=S.cur.ingredients||[];S.cur.steps=S.cur.steps||[];drawRecipe();
    },function(e){
      if(seq!==recipeSeq)return;
      dt.querySelector('.ml-dr').innerHTML='<div class="ml-src">Not available</div><div class="ml-dn">'+esc((e&&e.message)||'That recipe did not load')+'</div>';});
  }
  function drawRecipe(){
    var r=S.cur,dt=$('dt'),on=plannedOn(r.id),ing='';
    r.ingredients.forEach(function(g){ing+='<div class="ml-ir"><span class="t">'+esc(g.name)+'</span><span class="q">'+esc(g.measure)+'</span></div>';});
    var primary=S.planFor?'Plan for '+(S.plan&&S.planFor===S.plan.today?'tonight':dayShort(S.planFor)):on?'Plan another day':'Plan for a day';
    dt.innerHTML='<div class="ml-dl"><button class="ml-x" id="dx">'+BACK+'Recipes</button><div class="k-photo">'+PLATE+
      (r.thumb?'<img alt="" src="'+esc(img(r.thumb,'large'))+'" onload="this.className=\'ld\'">':'')+'</div></div>'+
      '<div class="ml-dr"><h2 class="ml-dn">'+esc(r.name)+'</h2>'+
      (on?'<div class="ml-sub">Planned for '+esc(on===S.plan.today?'tonight':dayLong(on))+'</div>':'')+
      '<div class="ml-ing"><h3>Ingredients</h3>'+(ing||'None listed')+'</div>'+
      '<div class="ml-acts"><button class="k-action primary" id="dplan">'+esc(primary)+'</button>'+
      (r.steps.length?'<a class="k-action" href="'+HV.SCREENS.dinner+'?id='+encodeURIComponent(r.id)+'&amp;cook=1">Cook now</a>':'')+
      '<button class="k-action ml-heart" id="dfav" aria-pressed="'+isFav(r.id)+'" aria-label="Favorite">'+HEART+'</button></div></div>';
    $('dx').onclick=closeRecipe;
    $('dfav').disabled=S.favState!=='ready';
    $('dfav').onclick=function(){toggleFav(r);};
    $('dplan').onclick=function(){if(S.planFor)planDay(S.planFor,r.id,true);else openPlanSheet();};
  }
  function toggleFav(r){
    if(S.busy)return;S.busy=true;var on=!isFav(r.id);
    HV.post('/api/meals/favorites',{id:r.id,on:on}).then(function(d){
      S.favs=d.favorites||[];S.usuals=d.usuals||[];HV.toast(on?'Saved to Favorites':'Removed from Favorites');
      if(S.cur&&S.cur.id===r.id)drawRecipe();draw();
    },function(e){HV.toast(e.message);}).then(function(){S.busy=false;});
  }
  function closeRecipe(){recipeSeq++;$('dt').classList.remove('on');document.body.classList.remove('hv-cover');S.cur=null;}

  /* ---------- plan sheet ---------- */
  function openPlanSheet(){
    var P=S.plan;if(!P||S.planError){HV.toast('Meal plan unavailable');return;}if(!S.cur)return;
    S.sel='';$('ptitle').textContent='Plan '+S.cur.name;
    var h='';P.week.forEach(function(w,i){var m=w.meal;
      h+='<button class="ml-pd '+(m?'pl':'fr')+'" data-day="'+w.date+'">'+(m&&m.thumb?'<span class="bg" style="background-image:url(\''+esc(img(m.thumb,'small'))+'\')"></span><span class="sh"></span>':'')+
        '<span class="d">'+(i===0?'Tonight':dayShort(w.date))+'<small>'+pd(w.date).getUTCDate()+'</small></span><span class="r">'+(m?esc(m.name):'Free')+'</span><span class="ck">'+CHECK+'</span></button>';});
    $('pds').innerHTML=h;$('phint').textContent='Choose a day';
    $('psheet').classList.add('on');$('scrim').classList.add('on');
  }
  function closePlanSheet(){$('psheet').classList.remove('on');$('scrim').classList.remove('on');}
  function planDay(day,id,leave){
    if(S.busy)return;S.busy=true;
    HV.post('/api/meals/plan',{date:day,id:id}).then(function(d){
      planSeq++;S.plan=d;S.planError=false;loadFavs().then(draw);HV.toast(id?'Planned for '+(day===d.today?'tonight':dayLong(day)):'Cleared '+dayLong(day));
      closePlanSheet();
      if(leave&&S.planFor){S.planFor='';closeRecipe();S.view='week';}
      else if(S.cur)drawRecipe();
      draw();
    },function(e){HV.toast(e.message);}).then(function(){S.busy=false;});
  }
  $('pds').onclick=function(e){var b=e.target.closest('[data-day]');if(!b)return;S.sel=b.getAttribute('data-day');
    var all=$('pds').querySelectorAll('.ml-pd');for(var i=0;i<all.length;i++)all[i].classList.toggle('sel',all[i]===b);
    var existing=S.plan.days[S.sel];
    $('phint').textContent=existing?'Replaces '+existing.name:dayLong(S.sel);};
  $('pgo').onclick=function(){if(!S.sel){HV.toast('Choose a day first');return;}planDay(S.sel,S.cur.id,false);};
  $('pcancel').onclick=closePlanSheet;$('scrim').onclick=closePlanSheet;

  /* ---------- events ---------- */
  $('seg').onclick=function(e){var b=e.target.closest('[data-view]');if(!b)return;S.view=b.getAttribute('data-view');$('scroll').scrollTop=0;draw();};
  $('filters').onclick=function(e){var b=e.target.closest('button');if(!b)return;
    if(b.dataset.shift){
      chips.scrollBy({left:Number(b.dataset.shift)*chips.clientWidth*.8,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      return;
    }
    clearTimeout(qt);
    if(b.getAttribute('data-mine')){showMine(b.getAttribute('data-mine'));return;}
    if(b.hasAttribute('data-pap')){S.papCat=b.getAttribute('data-pap');S.cat='';S.q='';$('q').value='';$('qclr').hidden=true;
      fetchList('/api/meals/paprika'+(S.papCat?'?category='+encodeURIComponent(S.papCat):''));if(!S.papCat)chips.scrollLeft=0;return;}
    if(b.getAttribute('data-random')){S.q='';S.cat='';$('q').value='';$('qclr').hidden=true;fetchList('/api/meals/random');return;}
    S.cat=b.getAttribute('data-cat')||'';S.q='';$('q').value='';$('qclr').hidden=true;
    if(S.cat)fetchList('/api/meals/browse?category='+encodeURIComponent(S.cat));else ideas();};
  $('grid').onclick=function(e){
    var b=e.target.closest('[data-pick]');
    if(b){S.planFor=b.getAttribute('data-pick');S.view='browse';startPick();return;}
    b=e.target.closest('[data-clear]');if(b){planDay(b.getAttribute('data-clear'),null,false);return;}
    b=e.target.closest('[data-id]');if(b)openRecipe(b.getAttribute('data-id'));
  };
  var qt=null;
  $('q').oninput=function(){var v=this.value;$('qclr').hidden=!v;clearTimeout(qt);
    qt=setTimeout(function(){qt=null;S.q=v.replace(/^\s+|\s+$/g,'');S.cat='';S.view='browse';if(S.q)fetchList('/api/meals/search?q='+encodeURIComponent(S.q));else ideas();},450);};
  $('q').onkeydown=function(e){if(e.keyCode===13)this.blur();};
  $('qclr').onclick=function(){clearTimeout(qt);$('q').value='';$('qclr').hidden=true;S.q='';ideas();};

  /* ---------- start ---------- */
  draw();
  loadPlan().then(function(){draw();if(S.cur)drawRecipe();});
  var favsP=loadFavs();
  HVJson('/api/meals/categories').then(function(d){S.cats=d.categories||[];},function(e){S.err=(e&&e.message)||'TheMealDB did not answer';}).then(function(){return favsP;}).then(function(){
    if(S.seq||qt){drawChips();return;}
    if(S.q){fetchList('/api/meals/search?q='+encodeURIComponent(S.q));}
    else if(S.planFor&&(S.favs.length||S.usuals.length)){S.err='';startPick();}   // works even when TheMealDB is down
    else if(S.err)draw();else ideas();
  });
  if(q('open'))openRecipe(q('open'));
  favsP.then(function(){if(S.cur)drawRecipe();if(S.mine)draw();});   // the heart on a recipe opened before favorites loaded
  setInterval(function(){if(!document.hidden&&!S.busy&&!$('dt').classList.contains('on'))loadPlan().then(function(changed){if(changed)draw();});},60000);
})();
