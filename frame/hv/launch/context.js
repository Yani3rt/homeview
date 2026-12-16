/* Home calendar and contextual dock slots. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id);}
  function text(id,value){
    var node=$(id);
    if(node.textContent!==value)node.textContent=value;
  }
  function link(node,url){
    if(node.getAttribute('href')!==url)node.href=url;
  }

  function dateKey(value){
    // Date-only all-day entries are already local calendar dates.
    if(typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value))return value;
    var t=HV.local(new Date(value));
    return t.y+'-'+HV.pad(t.mo)+'-'+HV.pad(t.d);
  }
  function yesterday(t){
    return new Date(Date.UTC(t.y,t.mo-1,t.d-1)).toISOString().slice(0,10);
  }

  var lastSchedule='';
  function showSchedule(frame,t,now){
    // nextDay starts after its reference date and includes overnight events.
    var visible=t.h>=5&&t.h<23,tomorrow=t.h>=15;
    var reference=tomorrow?dateKey(now):yesterday(t);
    var day=visible&&Solarium.nextDay(reference,frame.calendar_events||[],dateKey);
    var items=day&&day.offset===1?day.items:[];
    var html=items.map(function(e){
      var start=new Date(e.start);
      var when=e.all_day?'All day':HV.hm(start)+' '+HV.ampm(start);
      return '<span><i style="background-color:'+HV.esc(HV.calColor(e.cal))+'"></i>'+
        '<time>'+when+'</time><b>'+HV.esc(e.title)+'</b></span>';
    }).join('');
    var list=$('today-events'),url=HV.SCREENS.calendar+'?open='+(tomorrow?1:0);
    if(list.getAttribute('href')!==url)list.scrollTop=0;
    link(list,url);
    if(html!==lastSchedule)list.innerHTML=lastSchedule=html;
    list.hidden=!html;
    $('tomorrow-label').hidden=!html||!tomorrow;
  }

  function schedule(frame,now,t,tomorrow){
    // nextDay looks strictly after its reference date. Use yesterday during
    // daytime so today's remaining appointments and all-day reminders qualify.
    var reference=tomorrow?dateKey(now):yesterday(t);
    // Only start times count for tomorrow's appointments. An overnight
    // event isn't a new appointment. Feed timestamps may include a UTC offset.
    var events=(frame.calendar_events||[]).filter(function(e){
      return !HV.isHoliday(e.cal)&&(e.all_day||
        (Date.parse(e.start)>=now&&(!tomorrow||dateKey(e.start)>reference)));
    });
    var next=Solarium.nextDay(reference,events,dateKey);
    if(next&&!tomorrow)next.offset--;
    return next;
  }

  function school(items){
    var reminders=[],closed='';
    items.forEach(function(e){
      var rule=HV.packHit(e.title);
      if(!rule)return;
      if(rule.off)closed=rule.item;
      else if(reminders.indexOf(rule.item)<0)reminders.push(rule.item);
    });
    return closed||reminders.join(' · ');
  }

  Solarium.homeContext=function(data,failed,now){
    var t=HV.local(new Date(now)),h=t.h,quiet=h>=21||h<6;
    var frame=data.frame,evening=h>=17&&h<21,calendar=HV.SCREENS.calendar;
    if(frame)showSchedule(frame,t,now);
    var next=frame&&schedule(frame,now,t,h>=17);
    var label=h>=17?'Tomorrow':'Today',offset=h>=17?1:0;
    var summary=failed.frame?'Unavailable':'Loading…',extra=0,reminder='';
    if(next){
      offset=next.offset;
      label=offset===0?'Today':offset===1?'Tomorrow':
        HV.DAYS[next.dow].slice(0,3)+' '+HV.MONTHS[next.mo-1].slice(0,3)+' '+next.d;
      var timed=next.items.filter(function(e){return !e.all_day;});
      var first=timed[0]||next.items[0],start=new Date(first.start);
      summary=(first.all_day?'':HV.hm(start)+' '+HV.ampm(start)+' ')+first.title;
      extra=next.items.length-1;
      if(h>=6&&h<12&&!offset&&t.dow>0&&t.dow<6)reminder=school(next.items);
    }else if(frame){
      var missing=(frame.calendars||[]).some(function(cal){return cal.status!=='ok'&&!HV.isHoliday(cal.key);});
      summary=missing?'Calendar unavailable':'Nothing planned';
    }

    document.body.classList.toggle('quiet-home',quiet);
    link($('upcoming-link'),calendar+'?open='+offset);
    text('next-day',label);
    text('next-events',summary);
    $('next-more').hidden=!extra||quiet;
    if(extra)text('next-more','+'+extra);

    var action=$('context-link');
    action.hidden=quiet;
    if(quiet)return;
    if(evening){
      var meal=data.plan&&data.plan.tonight;
      link(action,meal?HV.SCREENS.dinner:HV.SCREENS.meals);
      text('context-title','Dinner');
      text('context-value',meal?meal.name:!data.plan&&!failed.plan?'Loading…':'Plan dinner');
    }else if(reminder&&reminder!==summary){
      link(action,calendar+'?open=0');
      text('context-title','School');
      text('context-value',reminder);
    }else{
      var shop=data.shop;
      var items=shop?shop.items.filter(function(item){return !item.checked;}):[];
      link(action,HV.SCREENS.shopping);
      text('context-title','Shopping'+(shop?' · '+shop.left:''));
      text('context-value',!shop?(failed.shop?'Unavailable':'Loading…'):items.length?items.slice(0,3).map(function(item){
        return item.name+(item.qty>1?' ('+item.qty+')':'');
      }).join(' · '):shop.items.length?'All checked off':'Add an item');
    }
  };
})();
