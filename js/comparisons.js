/* Comparison windows use timestamps, including the elapsed part of the last day. */
(function(S){
  'use strict';
  const U=S.U,F=S.Filters;
  function periods(c,now=Date.now()) {
    let from=c.anchor,to=from,pfrom,pto;
    if(c.comparison==='weekly'){from=U.weekStart(from);to=U.addDays(from,6);pfrom=U.addDays(from,-7);pto=U.addDays(from,-1);}
    else if(c.comparison==='monthly'){from=from.slice(0,7)+'-01';to=F.monthEnd(from);pfrom=F.monthShift(from,-1);pto=F.monthEnd(pfrom);}
    else if(c.comparison==='custom'){
      from=c.from;to=c.to;if(from>to)[from,to]=[to,from];
      pto=U.addDays(from,-1);pfrom=U.addDays(from,-U.days(from,to).length);
      if(c.previousFrom&&c.previousTo){pfrom=c.previousFrom;pto=c.previousTo;if(pfrom>pto)[pfrom,pto]=[pto,pfrom];}
    } else {pfrom=pto=U.addDays(from,-1);}
    const start=U.dayStart(from),end=U.dayStart(U.addDays(to,1)),previousStart=U.dayStart(pfrom),previousEnd=U.dayStart(U.addDays(pto,1));
    const currentEnd=Math.max(start,Math.min(now,end)),partial=currentEnd<end;
    let aEnd=currentEnd,bEnd=previousEnd;
    if(c.equivalent){const elapsed=Math.min(currentEnd-start,previousEnd-previousStart);aEnd=start+elapsed;bEnd=previousStart+elapsed;}
    return {current:{from,to,start,end:aEnd},previous:{from:pfrom,to:pto,start:previousStart,end:bEnd},partial,equivalent:c.equivalent,clamped:c.equivalent && aEnd<currentEnd};
  }
  function summary(window,filter,now=Date.now()) {
    const last=window.end>window.start?U.dayKey(window.end-1):window.from;
    return S.Analytics.summarize(window.from,last,{...filter,start:window.start,end:window.end},true,now);
  }
  function difference(a,b,kind='time') {
    const delta=a-b,sign=delta>0?'+':delta<0?'−':'', format=v=>kind==='time'?U.duration(v):kind==='percent'?v.toFixed(1)+' pp':Number(v.toFixed(1)).toString();
    return `${sign}${format(Math.abs(delta))}${kind!=='percent'?(b?` (${sign}${Math.abs(delta/b*100).toFixed(1)}%)`:a?' · no previous baseline':''):''}`;
  }
  function goalSummary(t,subject='',now=Date.now()) {
    const today=U.dayKey(now),days=t.daily.filter(d=>S.Sessions.target(subject,d.key).daily>0),completed=days.filter(d=>d.key<today && U.dayStart(U.addDays(d.key,1)) <= t.cutoff),met=completed.filter(d=>d.study>=S.Sessions.target(subject,d.key).daily);
    return {days,completed,met,rate:U.percent(met.length,completed.length)};
  }
  S.Comparisons={periods,summary,difference,goalSummary};
})(window.ST);
