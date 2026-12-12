/* Shared checklist. One scroll area, with explicit quantity and removal controls in Edit. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  var root=$('root'),sheet=$('sheet'),esc=HV.esc,dock=HV.solariumShell({title:'Shopping'});
  var list=null,lastRows=null,completed=false,editing=false,busy=false,request=0,failed=false;
  var days=new URLSearchParams(location.search).get('days')==='14'?14:7;
  var staples=null,editStaples=false,armTimer;
  var plus='<path d="M12 3v18M3 12h18"/>',tick='<path d="M3 12l6 6L21 5"/>';
  var pencil='<path d="M3 21l1-5L17 3l4 4-13 13zM14 6l4 4"/>';
  function icon(path){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>';}
  function plural(n){return n+' item'+(n===1?'':'s');}
  function y(x){return 10+320*(x-.5)*(x-.5);}
  function meter(){
    var marks='';
    for(var i=1;i<40;i++){
      var h=y(i/40),dx=(.5-i/40)*6;
      marks+='M'+(25*i-dx)+' '+(h-6)+'l'+(2*dx)+' 12';
    }
    return '<div id="meter" role="progressbar" aria-label="Completed items" aria-valuemin="0">'+
      '<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 90Q500 -70 1000 90"/><path d="'+marks+'"/></svg><i></i></div>';
  }
  root.innerHTML='<div class="heading"><h1 id="title">Shopping</h1><span id="count"></span><span id="status" role="status"></span>'+
    '<button id="range" hidden></button></div><section id="rows" aria-label="Shopping list">Loading list</section>'+meter();
  dock.innerHTML='<button id="add">'+icon(plus)+'Add item</button><button id="toggle"></button>'+
    '<button id="edit">'+icon(pencil)+'Edit</button><button hidden id="clear"></button>';
  function controls(x){
    if(!x.added||!editing)return '';
    return '<div class="adjust" data-key="'+esc(x.key)+'">'+(x.checked?'':
      '<button data-step="-1" aria-label="One less"'+(x.qty<=1?' disabled':'')+'>−</button><span>'+x.qty+'</span>'+
      '<button data-step="1" aria-label="One more"'+(x.qty>=99?' disabled':'')+'>+</button>')+
      '<button data-remove aria-label="Remove '+esc(x.name)+'">×</button></div>';
  }
  function row(x){
    var note=[x.amount].concat(x.meals||[]).filter(Boolean).join(' · ');
    var qty=x.qty>1&&(!editing||x.checked)?' ('+x.qty+')':'';
    return '<div class="row"><button class="item" data-key="'+esc(x.key)+'" role="checkbox" aria-checked="'+x.checked+'">'+
      '<i>'+icon(tick)+'</i><span>'+esc(x.name)+qty+(note?'<small>'+esc(note)+'</small>':'')+'</span></button>'+controls(x)+'</div>';
  }
  function draw(reset){
    var rows=$('rows'),scroll=reset?0:rows.scrollTop;
    $('status').textContent=failed?'List offline':'';
    $('meter').hidden=!list||!list.items.length;
    $('add').hidden=editing;
    $('toggle').hidden=$('edit').hidden=!list;
    if(!list){lastRows=null;rows.textContent=failed?'':'Loading list';return;}
    var visible=list.items.filter(function(x){return !!x.checked===completed;});
    var done=list.items.length-list.left;
    $('title').textContent=completed?'Completed':'Shopping';
    $('count').textContent=plural(visible.length);
    $('toggle').hidden=editing;
    $('toggle').innerHTML=completed?'Shopping ('+list.left+')':icon(tick)+'Completed ('+done+')';
    $('edit').hidden=!editing&&!visible.length;
    $('edit').innerHTML=editing?icon(tick)+'Done':icon(pencil)+'Edit';
    $('clear').hidden=!editing||!visible.length;
    disarm();
    $('range').hidden=!list.from_meals||editing;
    $('range').textContent=days+' days'+(list.missing&&list.missing.length?' · Incomplete':'')+' ›';
    rows.className=editing?'editing':'';
    var mid=Math.ceil(visible.length/2);
    var html=visible.length?'<div>'+visible.slice(0,mid).map(row).join('')+'</div><div>'+visible.slice(mid).map(row).join('')+'</div>':
      '<span class="empty">'+(completed?'No completed items':done?'All checked off':'Nothing to buy')+'</span>';
    if(lastRows!==html){rows.innerHTML=html;lastRows=html;}
    rows.scrollTop=scroll;
    var x=.055+.89*done/Math.max(1,list.items.length);
    $('meter').setAttribute('aria-valuemax',list.items.length);
    $('meter').setAttribute('aria-valuenow',done);
    var marker=$('meter').querySelector('i');
    marker.style.transform='translate('+x*100+'vw,'+y(x)/10+'vh)';
  }
  function load(reset){
    var seq=++request;
    return HVJson('/api/meals/shopping?days='+days).then(function(d){
      if(seq!==request)return;
      failed=false;list=d;draw(reset);
    },function(){if(seq===request){failed=true;draw();}});
  }
  function error(e){
    if(sheet.open)$('error').textContent=e.message;
    else HV.toast(e.message);
  }
  function post(payload,after){
    if(busy)return;
    busy=true;request++;
    HV.post('/api/meals/shopping',payload).then(function(){
      if(after)after();
      return load(!!payload.add);
    },error).then(function(){busy=false;});
  }
  function disarm(){
    clearTimeout(armTimer);
    $('clear').textContent=completed?'Clear checked':'Clear list';
    $('clear').classList.remove('armed');
  }
  $('clear').onclick=function(){
    if(busy)return;
    if(!this.classList.contains('armed')){
      this.textContent=completed?'Confirm clear checked':'Confirm clear all';
      this.classList.add('armed');armTimer=setTimeout(disarm,4000);return;
    }
    post(completed?{clear_checked:true}:{clear_all:true,days:days},function(){editing=false;completed=false;});
  };
  $('toggle').onclick=function(){completed=!completed;draw(true);};
  $('edit').onclick=function(){editing=!editing;draw();};
  $('rows').onclick=function(e){
    var b=e.target.closest('button');if(!b||busy)return;
    var key=b.closest('[data-key]').dataset.key,x=list.items.filter(function(i){return i.key===key;})[0];
    if(!x)return;
    if(b.hasAttribute('data-remove'))post({remove:key});
    else if(b.dataset.step)post({key:key,qty:x.qty+Number(b.dataset.step)});
    else{
      // Only move a row after the server accepts the change. A failed write
      // leaves both counts and the original row intact.
      busy=true;request++;
      HV.post('/api/meals/shopping',{key:key,checked:!x.checked}).then(function(){
        x.checked=!x.checked;list.left+=x.checked?-1:1;
        b.setAttribute('aria-checked',String(x.checked));b.classList.add('checking');
        setTimeout(function(){busy=false;draw();},window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:200);
      },function(err){busy=false;error(err);});
    }
  };

  function panel(title,body){
    sheet.innerHTML='<header><h2 id="sheet-title">'+title+'</h2><button class="close">Close</button></header>'+
      '<div id="error" role="alert"></div>'+body;
    if(!sheet.open)sheet.showModal();
    sheet.scrollTop=0;
  }
  function shortDay(s){
    var d=new Date(s+'T00:00Z');
    return HV.DAYS[d.getUTCDay()].slice(0,3)+' '+d.getUTCDate();
  }
  $('range').onclick=function(){
    if(busy)return;
    var meals=list.meals.map(function(m){
      return '<div class="meal"><span>'+shortDay(m.date)+'</span>'+esc(m.name)+'</div>';
    }).join('');
    panel('Planned dinners','<div class="ranges">'+[7,14].map(function(n){
      return '<button data-days="'+n+'" aria-pressed="'+(n===days)+'">'+n+' days</button>';
    }).join('')+'<a class="k-action" href="'+HV.SCREENS.meals+'?view=week">Meal plan ›</a></div>'+
      (meals||'No dinners planned')+(list.missing.length?'<p>Unavailable: '+esc(list.missing.join(', '))+'</p>':''));
  };
  function drawStaples(){
    if(!$('staples'))return;
    if(!staples){$('staples').textContent='Loading';return;}
    var onList=Object.create(null);
    (list?list.items:[]).forEach(function(x){if(!x.checked)onList[x.key]=true;});
    $('staples').innerHTML=staples.filter(function(s){return editStaples||!onList[s.key];}).map(function(s){
      return '<button data-key="'+esc(s.key)+'" data-staple="'+esc(s.name)+'">'+(editStaples?'× ':'+ ')+esc(s.name)+'</button>';
    }).join('')||(staples.length?'Already on the list':'No saved items');
  }
  function addPanel(){
    panel(editStaples?'Buy again':'Add item','<form autocomplete="off"><input maxlength="'+(editStaples?40:60)+'" aria-label="Item name" placeholder="Item name" enterkeyhint="done" required>'+
      '<button class="k-action primary">'+(editStaples?'Save':'Add')+'</button></form>'+
      '<div class="again"><h3>'+(editStaples?'':'Buy again')+'</h3><button id="manage">'+(editStaples?'Done':'Edit')+'</button></div><div id="staples"></div>');
    drawStaples();sheet.querySelector('input').focus();
  }
  $('add').onclick=function(){
    if(busy)return;
    completed=false;editStaples=false;draw();addPanel();
    HVJson('/api/meals/staples').then(function(d){staples=d.items;drawStaples();},function(e){
      if(!staples&&$('staples'))$('staples').textContent='';
      error(e);
    });
  };
  function add(name,stapleKey){
    if(!name||busy)return;
    $('error').textContent='';
    if(!editStaples){
      var restore=stapleKey&&list&&list.items.some(function(x){return x.key===stapleKey&&x.checked;});
      post(restore?{key:stapleKey,checked:false}:{add:name},function(){sheet.close();});return;
    }
    busy=true;
    HV.post('/api/meals/staples',stapleKey?{remove:name}:{add:name}).then(function(d){
      staples=d.items;drawStaples();
      if(!stapleKey)sheet.querySelector('input').value='';
    },error).then(function(){busy=false;});
  }
  sheet.onsubmit=function(e){e.preventDefault();add(sheet.querySelector('input').value.trim(),false);};
  sheet.onclick=function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.classList.contains('close'))sheet.close();
    else if(busy)return;
    else if(b.id==='manage'){editStaples=!editStaples;addPanel();}
    else if(b.dataset.staple)add(b.dataset.staple,b.dataset.key);
    else if(b.dataset.days){
      sheet.close();days=+b.dataset.days;list=null;completed=false;draw();load(true);
    }
  };
  draw();load();
  setInterval(function(){if(!busy&&!editing&&!sheet.open&&!document.hidden)load();},30000);
})();
