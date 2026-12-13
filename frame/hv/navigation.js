/* The browser always follows the link immediately. Only the destination moves. */
(function(){
  'use strict';
  var root=document.documentElement,home='/frame/hv/',key='hv-arrival';
  var path=location.pathname.replace(/index\.html$/,'');
  var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');

  // Remember the actual tap target, including the position of the Home sun.
  // A query string can select another calendar day, so match the entire URL.
  if(path===home)document.addEventListener('click',function(e){
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||reduced.matches)return;
    var link=e.target.closest('a[href]');
    if(!link||link.origin!==location.origin||link.target||link.hasAttribute('download'))return;
    var next={url:link.href,at:Date.now()};
    if(link.id==='now'){
      var r=link.getBoundingClientRect();
      next.moon=!!document.querySelector('.ambient[data-night]');
      next.x=r.left+r.width/2;
      next.y=r.top+r.height/2;
    }else if(link.pathname!==home+'shopping/'&&link.pathname!==home+'weather/')return;
    try{sessionStorage.setItem(key,JSON.stringify(next));}catch(err){}
  });

  function land(sun){
    var day=document.querySelector('#dates [aria-current="date"] b');
    if(!day||reduced.matches)return;
    var r=day.getBoundingClientRect();
    var dot=document.createElement('span');
    dot.className=sun.moon?'landing-sun moon':'landing-sun';
    dot.setAttribute('aria-hidden','true');
    dot.style.left=r.left+r.width/2+'px';
    dot.style.top=r.top+r.height/2+'px';
    dot.style.setProperty('--dx',sun.x-r.left-r.width/2+'px');
    dot.style.setProperty('--dy',sun.y-r.top-r.height/2+'px');
    document.body.appendChild(dot);
    setTimeout(function(){dot.remove();},500);
  }

  function enter(restored){
    var next;
    try{
      next=JSON.parse(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
    }catch(err){}
    if(reduced.matches)return;
    if(path===home){
      if(restored||document.referrer.indexOf(location.origin+home)===0)root.dataset.arrival='home';
    }else if(next&&next.url===location.href&&Date.now()-next.at<5000){
      if(path===home+'calendar/'&&next.x!=null){
        if(restored)land(next);
        else document.addEventListener('DOMContentLoaded',function(){land(next);});
      }
      if(path===home+'shopping/')root.dataset.arrival='shopping';
      if(path===home+'weather/')root.dataset.arrival='weather';
    }
  }
  enter(false);
  // Redrawing the forecast later must never replay the entrance.
  document.addEventListener('animationend',function(e){
    if(e.animationName==='expand-weather')delete root.dataset.arrival;
  });
  window.addEventListener('pagehide',function(){delete root.dataset.arrival;});
  window.addEventListener('pageshow',function(e){if(e.persisted)enter(true);});
})();
