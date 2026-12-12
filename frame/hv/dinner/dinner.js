/* Tonight or ?id=…; ?cook=1 and ?sheet=ing link straight to the kitchen tools. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  var root=$('root'),sheet=$('sheet'),esc=HV.esc,query=new URLSearchParams(location.search);
  var dock=HV.solariumShell({active:'meals',title:'Meals'});
  var plan,recipe,favorites,step=0,quick=(HV.cfg.timers||[]).slice(0,4);
  var heart='<path d="M12 21 3.5 12a5.6 5.6 0 1 1 8.5-7 5.6 5.6 0 1 1 8.5 7Z"/>';
  var fork='<path d="M4 2v6a3 3 0 0 0 6 0V2M7 2v20M20 2q-6 3-6 12h6v8z"/>';
  function icon(path){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>';}
  function photo(r,size){
    return '<div class="k-photo">'+icon(fork)+(r.thumb?'<img alt="" src="'+esc(r.thumb)+'/'+size+'" onload="this.className=\'ld\'" onerror="this.remove()">':'')+'</div>';
  }
  function planLink(){
    var path=HV.SCREENS.meals;
    if(recipe&&(!plan||!plan.tonight||plan.tonight.id!==recipe.id))path+='?open='+encodeURIComponent(recipe.id);
    else if(plan)path+='?plan='+plan.today;
    return '<a id="change" href="'+path+'">Meal plan'+icon('<path d="M3 12h18m-7-7 7 7-7 7"/>')+'</a>';
  }
  function message(s){
    root.innerHTML='<div class="k-state">'+esc(s)+'</div>';dock.innerHTML=planLink();
  }
  function empty(){
    root.innerHTML='<section class="ideas"><h1>Nothing planned tonight</h1><div id="picks">Loading ideas</div></section>';
    dock.innerHTML=planLink()+(plan.tomorrow?'<a class="tomorrow" href="?id='+encodeURIComponent(plan.tomorrow.id)+'">Tomorrow · '+esc(plan.tomorrow.name)+'</a>':'');
    function ideas(path){return HVJson('/api/meals/'+path).then(function(d){return d.results;},function(){return null;});}
    Promise.all([ideas('random'),ideas('browse')]).then(function(lists){
      if(!lists[0]&&!lists[1]){$('picks').textContent='Recipes unavailable';return;}
      var seen=Object.create(null);
      var picks=(lists[0]||[]).concat(lists[1]||[]).filter(function(r){
        if(seen[r.id]||/^(Dessert|Breakfast|Side|Starter)$/.test(r.category))return false;
        seen[r.id]=true;return true;
      });
      if(picks.length>3){
        var start=1+HV.local().d%(picks.length-2);
        picks=[picks[0]].concat(picks.slice(start,start+2));
      }
      $('picks').innerHTML=picks.map(function(r){
        return '<a href="'+HV.SCREENS.meals+'?open='+encodeURIComponent(r.id)+'&amp;plan='+plan.today+'">'+photo(r,'medium')+'<span>'+esc(r.name)+'</span></a>';
      }).join('')||'No recipes found';
    });
  }

  function orbit(){
    var marks='';
    for(var i=0;i<30;i++)marks+='<path transform="rotate('+i*12+' 270 270)" d="M270 2v14"/>';
    return '<svg viewBox="0 0 540 540" aria-hidden="true"><circle cx="270" cy="270" r="261"/>'+marks+'</svg>';
  }
  function info(r){
    var servings=String(r.servings||'').trim();
    if(/^\d+([–-]\d+)?$/.test(servings))servings='Serves '+servings;
    return [r.total_time,servings].filter(Boolean).join('　·　');
  }
  function count(n,label){return n+' '+label+(n===1?'':'s');}
  function show(){
    var r=recipe,day=plan&&plan.tonight&&plan.tonight.id===r.id?'Tonight':
      plan&&plan.tomorrow&&plan.tomorrow.id===r.id?'Tomorrow':'Recipe';
    var links=[];
    if(r.ingredients.length)links.push('<button data-ing>'+count(r.ingredients.length,'ingredient')+'</button>');
    if(r.steps.length)links.push('<button data-cook>'+count(r.steps.length,'step')+'</button>');
    if(quick.length)links.push('<button data-timers>Quick timers</button>');
    var name=r.name||'Untitled recipe';
    root.innerHTML='<section class="dish"><span>'+day+'</span><h1 class="'+(name.length>80?'extended':name.length>42?'long':name.length>27?'medium':'')+'">'+esc(name)+'</h1>'+
      (info(r)?'<div class="meta">'+esc(info(r))+'</div>':'')+'</section>'+
      '<div class="orbit">'+orbit()+photo(r,'large')+'<i class="sun"></i></div>'+
      '<div class="tools'+(links.length>1?' linked':'')+'">'+links.join('')+'</div>';
    dock.innerHTML=(r.steps.length?'<button class="primary" data-cook>'+icon('<path fill="currentColor" stroke="none" d="M6 3v18l15-9Z"/>')+'Start cooking</button>':
      r.ingredients.length?'<button class="primary" data-ing>Ingredients</button>':'')+
      '<button id="save" disabled></button>'+planLink();
    updateSave();
  }
  function updateSave(){
    var btn=$('save');if(!btn)return;
    var on=favorites&&favorites.some(function(r){return r.id===recipe.id;});
    btn.innerHTML=icon(heart)+(on?'Saved':'Save');
    btn.disabled=!favorites;btn.setAttribute('aria-pressed',String(!!on));
  }
  function save(){
    var btn=$('save'),on=btn.getAttribute('aria-pressed')!=='true';
    btn.disabled=true;
    HV.post('/api/meals/favorites',{id:recipe.id,on:on}).then(function(d){
      favorites=d.favorites;updateSave();
    },function(e){updateSave();HV.toast(e.message);});
  }
  function panel(title,content){
    sheet.innerHTML='<header><h2 id="sheet-title">'+title+'</h2><button class="close">Close</button></header>'+content;
    sheet.showModal();sheet.scrollTop=0;
  }
  function ingredients(){
    if(!recipe.ingredients.length){HV.toast('No ingredients listed');return;}
    panel('Ingredients',recipe.ingredients.map(function(g){
      return '<div class="ingredient"><span>'+esc(g.name)+'</span><b>'+esc(g.measure)+'</b></div>';
    }).join(''));
  }
  function timers(){
    panel('Quick timers',quick.map(function(t,i){
      return '<button class="quick" data-t="'+i+'">'+esc(t.label)+'<span>'+HV.mmss(t.seconds)+'</span></button>';
    }).join(''));
  }
  sheet.onclick=function(e){
    var b=e.target.closest('button');if(!b)return;
    sheet.close();
    if(b.hasAttribute('data-t')){
      var t=quick[+b.dataset.t];
      HV.post('/api/hv/timer',{action:'start',label:t.label,seconds:t.seconds}).then(function(){
        HV.toast(t.label+' timer started');HV.refreshState();
      },function(x){HV.toast(x.message);});
    }
  };
  function cook(i){
    var n=recipe.steps.length;
    if(!n){HV.toast('No steps listed');return;}
    step=i;
    if(!$('instruction')){
      document.body.setAttribute('data-idle','off');
      root.querySelector('.dish').remove();
      root.querySelector('.tools').remove();
      root.insertAdjacentHTML('beforeend','<section class="cooking" aria-live="polite"><div id="step"></div><article id="instruction"></article>'+
        '<div class="cook-tools">'+(recipe.ingredients.length?'<button data-ing>Ingredients</button>':'')+
        (quick.length?'<button data-timers>Quick timers</button>':'')+'</div></section>');
      dock.innerHTML='<button id="exit">Close</button><button id="previous">Back</button><button class="primary" id="next"></button>';
    }
    $('step').textContent='Step '+(i+1)+' of '+n;
    $('instruction').textContent=recipe.steps[i];
    $('instruction').scrollTop=0;
    $('previous').disabled=!i;
    $('next').textContent=i===n-1?'Finish':'Next';
    root.querySelector('.sun').style.transform='rotate('+((i+1)*360/n)+'deg)';
  }
  root.onclick=dock.onclick=function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-ing'))ingredients();
    else if(b.hasAttribute('data-cook'))cook(0);
    else if(b.hasAttribute('data-timers'))timers();
    else if(b.id==='save')save();
    else if(b.id==='previous')cook(step-1);
    else if(b.id==='next'&&step<recipe.steps.length-1)cook(step+1);
    else if(b.id==='exit'||b.id==='next'){document.body.removeAttribute('data-idle');show();}
  };

  message('Loading dinner');
  HVJson('/api/meals/plan').then(function(p){plan=p;},function(){}).then(function(){
    var id=query.get('id')||(plan&&plan.tonight&&plan.tonight.id);
    if(!id){if(plan)empty();else message('Meal plan unavailable');return;}
    HVJson('/api/meals/favorites').then(function(d){favorites=d.favorites||[];updateSave();},function(){HV.toast('Favorites unavailable');});
    HVJson('/api/meals/recipe?id='+encodeURIComponent(id)).then(function(d){
      recipe=d.recipe;
      if(!recipe){message('Recipe unavailable');return;}
      recipe.ingredients=recipe.ingredients||[];recipe.steps=recipe.steps||[];
      show();
      if(query.get('cook')==='1')cook(0);
      if(query.get('sheet')==='ing')ingredients();
    },function(){message('Recipe unavailable');});
  });
})();
