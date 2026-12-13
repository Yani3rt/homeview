(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  var root=$('root'),sheet=$('sheet'),esc=HV.esc;
  var list=null,lastRows=null,editing=false,busy=false,request=0,failed=false;
  var days=new URLSearchParams(location.search).get('days')==='14'?14:7;
  var staples=null,lastStaples=null,editStaples=false,armTimer;
  var plus='<path d="M12 3v18M3 12h18"/>',tick='<path d="M3 12l6 6L21 5"/>';
  function icon(path){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>';}
  root.innerHTML='<section class="list"><header><a href="'+HV.SCREENS.launcher+'">'+icon('<path d="M21 12H3m7-7-7 7 7 7"/>')+'Home</a>'+
    '<button id="add">'+icon(plus)+'Add item</button></header>'+
    '<div class="heading"><h1>Shopping <b id="count"></b></h1><button id="edit">Edit</button></div>'+
    '<div class="meta"><span id="status" role="status"></span><button id="range" hidden></button><button hidden id="clear"></button></div>'+
    '<div id="rows" aria-label="Shopping list"></div></section>'+
    '<aside><header><time id="clock"></time><a id="timer" hidden href="'+HV.SCREENS.timer+'"></a></header>'+
    '<div class="again"><h2>Buy again<span> · Staples</span></h2><button id="manage">Edit</button></div>'+
    '<form id="save" hidden autocomplete="off"><input maxlength="40" aria-label="New staple" placeholder="New staple" required><button>Save</button></form>'+
    '<div id="staples">Loading</div></aside>';
  function clock(){
    $('clock').textContent=HV.hm(HV.now());
    var t=HV.timers()[0];
    $('timer').hidden=!t;
    if(t){
      var info=HV.timerInfo(t);
      $('timer').textContent=(t.label||'Timer')+' '+(info.paused?'Ⅱ ':'')+info.text;
    }
  }
  HV.on(clock);clock();setInterval(clock,1000);
  var sync='';
  function status(){
    $('status').textContent=failed?'List offline':list? (list.items.length-list.left)+' checked'+sync:'';
  }
  function refreshSync(){
    HVJson('/api/reminders/status').then(function(d){
      sync=d.enabled?(d.ok?' · Synced with Apple Reminders':' · Reminders sync pending'):'';
      status();
    },function(){sync='';status();});
  }
  function controls(x){
    if(!x.added||(x.checked&&!editing))return '';
    return '<div class="adjust" data-key="'+esc(x.key)+'">'+(x.checked?'':
      '<button data-step="-1" aria-label="One less"'+(x.qty<=1?' disabled':'')+'>−</button><span>'+x.qty+'</span>'+
      '<button data-step="1" aria-label="One more"'+(x.qty>=99?' disabled':'')+'>+</button>')+
      (editing?'<button data-remove aria-label="Remove '+esc(x.name)+'">×</button>':'')+'</div>';
  }
  function row(x,firstChecked){
    var note=[x.amount].concat(x.meals||[]).filter(Boolean).join(' · ');
    var qty=x.qty>1&&x.checked?' ('+x.qty+')':'';
    return '<div class="row"><button class="item" data-key="'+esc(x.key)+'" role="checkbox" aria-checked="'+x.checked+'">'+
      '<i>'+icon(tick)+'</i><span>'+esc(x.name)+qty+(note?'<small>'+esc(note)+'</small>':'')+'</span></button>'+controls(x)+(firstChecked&&!editing?'<button id="checked">Clear checked</button>':'')+'</div>';
  }
  function draw(reset){
    var rows=$('rows'),scroll=reset?0:rows.scrollTop;
    status();
    $('edit').hidden=!list||!list.items.length;
    $('edit').textContent=editing?'Done':'Edit';
    $('clear').hidden=!editing;
    disarm();
    $('count').textContent=list?list.left:'';
    $('range').hidden=!list||!list.from_meals||editing;
    if(!list){lastRows=null;rows.textContent=failed?'':'Loading list';return;}
    $('range').textContent=days+' days'+(list.missing.length?' · Incomplete':'')+' ›';
    var seenChecked=false;
    var html=list.items.slice().sort(function(a,b){return Number(a.checked)-Number(b.checked);}).map(function(x){
      var first=x.checked&&!seenChecked;
      if(x.checked)seenChecked=true;
      return row(x,first);
    }).join('')||'<span class="empty">Nothing to buy</span>';
    if(lastRows!==html){rows.innerHTML=html;lastRows=html;}
    rows.scrollTop=scroll;
    drawStaples();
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
    if($('checked'))$('checked').textContent='Clear checked';
    $('clear').textContent='Clear list';
    $('clear').classList.remove('armed');
  }
  $('clear').onclick=function(){
    if(busy)return;
    if(!this.classList.contains('armed')){
      this.textContent='Confirm clear all';
      this.classList.add('armed');armTimer=setTimeout(disarm,4000);return;
    }
    post({clear_all:true,days:days},function(){editing=false;});
  };
  $('edit').onclick=function(){editing=!editing;draw();};
  $('rows').onclick=function(e){
    var b=e.target.closest('button');if(!b||busy)return;
    if(b.id==='checked'){
      if(b.textContent==='Clear checked'){
        b.textContent='Confirm clear';armTimer=setTimeout(disarm,4000);
      }else post({clear_checked:true});
      return;
    }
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
        b.setAttribute('aria-checked',String(x.checked));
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
  var rail=root.querySelector('aside'),grid=$('staples'),swipe=null,dragged=false;
  rail.addEventListener('pointerdown',function(e){
    if(!e.isPrimary||e.button!==0)return;
    dragged=false;
    if(e.target.closest('input'))return;
    swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.target.setPointerCapture(e.pointerId);
  });
  rail.addEventListener('pointercancel',function(){swipe=null;});
  rail.addEventListener('pointerup',function(e){
    if(!swipe||e.pointerId!==swipe.id)return;
    var dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    swipe=null;
    dragged=Math.max(Math.abs(dx),Math.abs(dy))>10;
    if(Math.abs(dy)<32||Math.abs(dy)<=Math.abs(dx)||!grid.firstElementChild)return;
    var height=grid.firstElementChild.getBoundingClientRect().height;
    var page=Math.round(grid.scrollTop/height)+(dy<0?1:-1);
    grid.scrollTo({top:page*height,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  });
  // A swipe starting on a tile must never add or delete that product.
  rail.addEventListener('click',function(e){
    if(dragged&&e.detail){e.preventDefault();e.stopPropagation();}
  },true);

  function drawStaples(){
    if(!staples)return;
    var active=new Set((list?list.items:[]).filter(function(x){return !x.checked;}).map(function(x){return x.key;}));
    var tiles=staples.map(function(s){
      var on=active.has(s.key);
      return '<button data-key="'+esc(s.key)+'" data-staple="'+esc(s.name)+'"'+
        (editStaples?' aria-label="Remove '+esc(s.name)+' from Buy again"':on?' disabled aria-label="'+esc(s.name)+' already on list"':'')+'>'+
        productIcon(s.key)+'<span>'+esc(s.name)+'</span></button>';
    });
    var html='';
    for(var i=0;i<tiles.length;i+=8){
      html+='<div class="staple-page">'+tiles.slice(i,i+8).join('')+'</div>';
    }
    if(lastStaples!==html){grid.innerHTML=html||'No saved items';lastStaples=html;}
  }
  function setStaples(d){
    staples=d.items.sort(function(a,b){return a.name.localeCompare(b.name,'en',{sensitivity:'base'});});
    drawStaples();
  }
  function loadStaples(){
    HVJson('/api/meals/staples').then(setStaples,function(){if(!staples)$('staples').textContent='Buy again offline';});
  }
  $('manage').onclick=function(){
    editStaples=!editStaples;
    this.textContent=editStaples?'Done':'Edit';
    $('save').hidden=!editStaples;
    $('staples').classList.toggle('editing',editStaples);
    drawStaples();
  };
  function saveStaple(payload){
    if(busy)return;
    busy=true;
    HV.post('/api/meals/staples',payload).then(function(d){
      setStaples(d);
      if(payload.add)$('save').reset();
    },error).then(function(){busy=false;});
  }
  $('save').onsubmit=function(e){
    e.preventDefault();
    var name=this.querySelector('input').value.trim();
    if(name)saveStaple({add:name});
  };
  $('staples').onclick=function(e){
    var b=e.target.closest('button');
    if(!b||busy)return;
    if(editStaples){saveStaple({remove:b.dataset.staple});return;}
    if(!list)return;
    var key=b.dataset.key;
    var restore=list.items.some(function(x){return x.key===key&&x.checked;});
    post(restore?{key:key,checked:false}:{add:b.dataset.staple},function(){$('rows').scrollTop=0;});
  };
  $('add').onclick=function(){
    panel('Add item','<form autocomplete="off"><input maxlength="60" aria-label="Item name" placeholder="Item name" required>'+
      '<button class="k-action primary">Add</button></form>');
    sheet.querySelector('input').focus();
  };
  sheet.onsubmit=function(e){
    e.preventDefault();
    var name=sheet.querySelector('input').value.trim();
    if(name)post({add:name},function(){sheet.close();});
  };
  sheet.onclick=function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.classList.contains('close'))sheet.close();
    else if(!busy&&b.dataset.days){
      sheet.close();days=+b.dataset.days;list=null;draw();load(true);
    }
  };
  function refresh(){load();loadStaples();refreshSync();}
  draw();refresh();
  setInterval(function(){if(!busy&&!editing&&!editStaples&&!sheet.open&&!document.hidden)refresh();},30000);
})();
