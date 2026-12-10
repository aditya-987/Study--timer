(function (S) {
  'use strict';
  const U = S.U, F = S.Filters, st = S.state;
  const panel = (title, body, extra='') => `<section class="panel ${extra}"><div class="panel-head"><h2>${title}</h2></div>${body}</section>`;
  function metrics(items, small = false) { return `<div class="${small ? 'metric-details compact-metrics' : 'stats analytics-stats'}">${items.map(([name,value,note='',key=''])=>small ? `<div><small>${name}</small><strong>${value}</strong></div>` : `<div class="stat"><div class="stat-label">${name}</div><div class="stat-value" ${key?`data-activity-live="${key}"`:''}>${value}</div><div class="stat-sub">${note}</div></div>`).join('')}</div>`; }
  function openDay(day, session) {
    const c = F.get('activity');
    const changingDay = st.page === 'activity' && !st.focus && c.mode === 'day';
    const patch = { day, mode:'day', month:day.slice(0,7)+'-01', query:'', topic:'' };
    if (c.mode === 'period') patch.periodMemory = JSON.stringify({ range:c.range, from:c.from, to:c.to, subjects:c.subjects, none:c.none, group:c.group, type:c.type, query:c.query, topic:c.topic, view:c.view, offset:c.offset, historyOffset:c.historyOffset });
    if (['patterns','progress'].includes(st.page)) Object.assign(patch,F.filter(st.page),{type:'',query:'',topic:''});
    if (st.page==='overview') Object.assign(patch,{subjects:[],none:false,group:'',type:'',query:'',topic:''});
    F.set('activity',patch,false); st.day = day;
    if (changingDay) S.App.render();
    else S.App.navigate('activity');
    if (session) S.Timeline.editor(session);
  }
  function openPeriod(from,to) { const source=['patterns','progress'].includes(st.page)?{...F.filter(st.page),type:'',query:'',topic:''}:{}; F.set('activity',{...source,mode:from===to?'day':'period',day:from,range:'custom',from,to,month:from.slice(0,7)+'-01',offset:0,historyOffset:0},false); S.App.navigate('activity'); }
  function restorePeriod() { const c=F.get('activity'); let patch={}; try { patch=JSON.parse(c.periodMemory||'{}'); } catch {} F.set('activity',{...patch,mode:'period'}); }
  function sessionRows(day, c) {
    const q = c.query.toLowerCase(), topic = c.topic.toLowerCase();
    return S.Analytics.day(day,{...F.filter('activity'),type:c.type}).filter(({record:r})=>`${S.subject(r.subject).name} ${S.subject(r.subject).group} ${r.topic || ''} ${r.note || ''} ${r.reason || ''}`.toLowerCase().includes(q) && (r.topic||'').toLowerCase().includes(topic));
  }
  function history(days,c) {
    const matches = days.map(d=>({key:d.key,study:d.study,rows:sessionRows(d.key,c)})).filter(d=>d.rows.length).reverse();
    // Bound both date groups and records, including a pathological single day.
    const flat = matches.flatMap(d=>d.rows.map(row=>({key:d.key,study:d.study,row}))), offset=Math.min(c.historyOffset,Math.max(0,Math.floor((flat.length-1)/60)*60));
    const page=flat.slice(offset,offset+60), grouped=new Map();
    for (const item of page) { if (!grouped.has(item.key)) grouped.set(item.key,[]); grouped.get(item.key).push(item.row); }
    return `<details class="panel session-history" data-disclosure="session-history"><summary>Session history · ${flat.length} entries</summary><div class="filter-row">${F.select('Session type','type',[['','All types'],['study','Study'],['break','Break']],c,'activity')}<label>Search history<input type="search" data-context="activity" data-field="query" value="${S.UI.e(c.query)}" placeholder="Subject, note, reason…"></label><label>Topic<input type="search" data-context="activity" data-field="topic" value="${S.UI.e(c.topic)}" placeholder="Filter topics"></label></div>${[...grouped].map(([key,rows])=>`<details class="history-day"><summary>${U.dateLabel(key)} · ${key} · ${U.duration(days.find(d=>d.key===key)?.study||0)} study</summary>${S.UI.button('Open day','day',`data-day="${key}"`,'small ghost')}${S.Timeline.ledger(rows)}</details>`).join('')||'<p class="empty">No matching sessions. Try another date, subject or search.</p>'}<div class="row">${S.UI.button('Previous','activity-history-page',`data-delta="-60" ${offset?'':'disabled'}`,'small')}${S.UI.button('Next','activity-history-page',`data-delta="60" ${offset+60<flat.length?'':'disabled'}`,'small')}<small>${flat.length?offset+1:0}–${Math.min(offset+60,flat.length)} of ${flat.length}</small></div></details>`;
  }
  function multiDay(t,c) {
    const automatic=t.daily.length===1?'day':t.daily.length<=7?'week':t.daily.length<=31?'strips':'charts', view=c.view==='auto'?automatic:c.view;
    const compact = { hideLabel: true };
    const select=F.select('Timeline view','view',[['auto','Automatic'],['week','Calendar grid'],['strips','Daily strips'],['charts','Aggregate charts']],c,'activity',compact);
    if (view==='charts') return `<div class="row between visualization-switch period-timeline">${select}<small>${t.daily.length} days · Aggregate charts below; choose strips to inspect schedules.</small></div>`;
    if (view==='day') return panel('Detailed timeline',S.Timeline.track());
    const size=view==='week'?7:31, offset=Math.min(c.offset,Math.max(0,Math.floor((t.daily.length-1)/size)*size)), days=t.daily.slice(offset,offset+size);
    const rows=days.map(d=>({day:d,rows:sessionRows(d.key,c)}));
    let low=0,high=86400000;
    if (view==='week'&&c.fit&&rows.some(d=>d.rows.length)) {
      const positions=rows.flatMap(d=>d.rows.map(r=>[r.start-U.dayStart(d.day.key),r.end-U.dayStart(d.day.key)]));
      low=Math.max(0,Math.floor(Math.min(...positions.map(x=>x[0]))/3600000)*3600000);
      high=Math.min(86400000,Math.max(low+3600000,Math.ceil(Math.max(...positions.map(x=>x[1]))/3600000)*3600000));
    }
    function block(r,key) {
      const start=U.dayStart(key), duration=U.dayStart(U.addDays(key,1))-start, a=(r.start-start)/duration*86400000, b=(r.end-start)/duration*86400000;
      const pos=U.percent(a-low,high-low), len=U.percent(b-a,high-low), sub=S.subject(r.record.subject), e=S.UI.e;
      const title=`${sub.name} · ${r.record.type === 'break'?r.record.reason||'Break':r.record.topic||'Study'} · ${U.time(r.start)}–${U.time(r.end)} · ${U.duration((r.end-r.start)/1000)}`;
      return S.UI.button(`<span>${e(r.record.type==='break'?r.record.reason||'Break':sub.name)}</span>`,'activity-session',`data-day="${key}" data-id="${e(r.record.id)}" title="${e(title)}" aria-label="${e(title)}" style="${view==='week'?`top:${pos}%;height:${len}%`:`left:${pos}%;width:${len}%`};--subject:${sub.color}"`,`schedule-block ${r.record.type==='break'?'break':''}`);
    }
    const ticks=[]; for(let h=low/3600000;h<=high/3600000;h+=view==='week'?2:4) ticks.push(`<span style="${view==='week'?'top':'left'}:${U.percent(h*3600000-low,high-low)}%">${U.pad((h+5)%24)}:00</span>`);
    const body=view==='week'?`<div class="schedule-scroll"><div class="week-schedule" style="--columns:${days.length};--time-step:${U.percent(7200000,high-low)}%"><div></div>${days.map(d=>S.UI.button(U.dateLabel(d.key),'day',`data-day="${d.key}"`,'small ghost')).join('')}<div class="week-axis">${ticks.join('')}</div>${rows.map(d=>`<div class="week-column">${d.rows.map(r=>block(r,d.day.key)).join('')}</div>`).join('')}</div></div>`:`<div class="schedule-scroll"><div class="strips"><div class="strip-row"><span></span><div class="strip-axis">${ticks.join('')}</div><small>Study</small></div>${rows.map(d=>`<div class="strip-row ${d.day.key===U.dayKey(Date.now())?'today':''}">${S.UI.button(U.dateLabel(d.day.key),'day',`data-day="${d.day.key}"`,'small ghost')}<div class="strip-track" role="button" tabindex="0" data-action="day" data-day="${d.day.key}" aria-label="Open ${d.day.key}">${d.rows.map(r=>block(r,d.day.key)).join('')}</div><strong>${U.duration(d.day.study)}</strong></div>`).join('')}</div></div>`;
    return panel('Multi-day activity',`<div class="row between visualization-switch">${select}${view==='week'?`<label class="check"><input type="checkbox" data-context="activity" data-field="fit" ${c.fit?'checked':''}> Fit to activity</label>`:''}${F.select('Session type','type',[['','All types'],['study','Study'],['break','Break']],c,'activity',compact)}</div>${body}<div class="legend"><span><i style="background:var(--accent)"></i>Subject-coloured study</span><span><i style="background:var(--muted)"></i>Recorded break (hatched)</span><span>Blank space is untracked</span></div><div class="row schedule-pagination">${S.UI.button('Previous','activity-timeline-page',`data-delta="-${size}" ${offset?'':'disabled'}`,'small')}${S.UI.button('Next','activity-timeline-page',`data-delta="${size}" ${offset+size<t.daily.length?'':'disabled'}`,'small')}<small>${days[0].key} – ${days.at(-1).key}</small></div>`, 'period-timeline');
  }
  function summary(t,day) {
    const key=day?F.get('activity').day:null, all=day?S.Analytics.totals(key):null, target=day?S.Sessions.target('',key).daily:0;
    return metrics([['Study time',U.duration(t.study),`${t.count} study sessions`,'study'],['Recorded breaks',U.duration(t.break),`${t.breakCount} breaks`,'break'],['Focus ratio',Math.round(t.focus)+'%','Study / tracked time','focus'],day?['Daily goal',target?`${Math.round(U.percent(all.study,target))}%`:'Not set',target?`${U.duration(all.study)} / ${U.duration(target)} · all subjects`:'Configure in Settings','goal']:['Daily average',U.duration(t.averageDay),`${t.activeDays} active / ${t.daily.length} calendar days`]]) + `<details class="secondary-metrics"><summary>More ${day?'day':'period'} metrics</summary>${metrics([['Average session',U.duration(t.averageSession)],['Longest session',U.duration(t.longest)],['Average break',U.duration(t.averageBreak)],['Breaks / calendar day',U.duration(t.break/t.daily.length)],...(day?[['First study start',t.first===null?'—':U.time(U.dayStart(key)+t.first*1000)],['Untracked gaps · all subjects',U.duration(all.gaps)]]:[['Average / active day',U.duration(t.averageActive)],['Study sessions',t.count],['Untracked gaps · all subjects',U.duration(S.Analytics.summarize(t.from,t.to,{},!!st.active).gaps)],['Most studied',t.subjects[0]?S.UI.e(S.subject(t.subjects[0].id).name):'—']])],true)}</details>`;
  }
  function render() {
    const c=F.get('activity'), f=F.filter('activity'), day=c.mode==='day', r=day?{from:c.day,to:c.day}:F.range(c), t=S.Analytics.summarize(r.from,r.to,f,!!st.active);
    st.day=day?c.day:r.from;
    st.timeline.fit=c.dayFit;
    const b=S.UI.button;
    const head=`<div class="page-head"><div><div class="eyebrow">Your study record</div><h1>Activity</h1><p class="selected-range">${day?`${U.dateLabel(c.day)} · ${c.day}`:`${r.from} – ${r.to} · ${t.daily.length} calendar days`}</p></div><div class="row"><div class="segmented">${['day','period'].map(mode=>b(mode==='day'?'Day':'Period','activity-mode',`data-mode="${mode}" aria-pressed="${c.mode===mode}"`,c.mode===mode?'active':'')).join('')}</div>${b('Export CSV','csv','','small ghost')}</div></div>`;
    const nav=`<div class="row date-navigation">${b('← Previous','activity-step','data-delta="-1"','small')}${day?F.date('Selected day','day',c,'activity'):''}${b('Next →','activity-step','data-delta="1"','small')}${b('Today','activity-today','','small ghost')}${day&&c.periodMemory?b('Back to Period','activity-back','','small'):''}${st.active?'<small>Live summary · charts include active time at refresh</small>':''}${b('Refresh','refresh','','small ghost')}</div>`;
    const top=`<div class="activity-top"><aside class="panel calendar-navigator">${S.Charts.calendar(f)}</aside><div class="activity-summary">${summary(t,day)}${panel('Study by subject',S.Charts.horizontal(t.subjects,t.study,'subjects',day?{day:c.day}:{}))}${day?`<details class="panel"><summary>Recorded breaks · ${t.breakCount}</summary>${S.Charts.horizontal(t.reasons,t.break,'reasons')}</details>`:''}</div></div>`;
    let content;
    if (day) {
      const dateArrows = `<div class="row timeline-date-arrows" role="group" aria-label="Change timeline day">${b('←','activity-step','data-delta="-1" aria-label="Previous day"','small')}${b('→','activity-step','data-delta="1" aria-label="Next day"','small')}</div>`;
      content=`<section class="day-detail"><div class="panel-head"><h2>Detailed timeline <small>· ${c.day}</small></h2><div class="row">${b('+ Add session','add-session','','small primary')}${b('Undo','undo','','small')}</div></div><div class="timeline-toolbar">${F.select('Display','detail',[['editor','Visual editor'],['list','Compact list']],c,'activity')}${F.select('Session type','type',[['','All types'],['study','Study'],['break','Break']],c,'activity')}${c.detail==='editor'?`${b(st.timeline.fit?'Full day':'Fit to sessions','fit','','small')}${b('−','zoom','data-delta="-0.5" aria-label="Zoom out"','small')}<small>${st.settings.zoom}×</small>${b('+','zoom','data-delta="0.5" aria-label="Zoom in"','small')}${dateArrows}${c.day===U.dayKey(Date.now())?b('Jump to now','jump-now','','small'):''}`:''}</div>${c.detail==='editor'?S.Timeline.track():panel('Sessions',S.Timeline.ledger(sessionRows(c.day,c)))}<p class="help">${c.detail==='editor'?'Drag to move or resize; drag empty space to add a session. ':''}Open a session for topics, notes, exact times, split, merge, conversion or forgotten breaks. ${st.settings.snap}-minute snapping.</p></section>`;
    } else content=`${multiDay(t,c)}<div class="analytics-grid">${panel('Study by date & subject',S.Charts.bars(t.daily.map(d=>({...d,target:0}))))}${panel('Study & recorded breaks',S.Charts.bars(t.daily.map(d=>({...d,target:0})),'comparison'))}</div>${history(t.daily,c)}`;
    return `<div class="analytics-page activity-page">${head}<div class="activity-toolbar">${nav}${F.controls('activity',!day)}</div>${F.scope('activity')}${top}${content}</div>`;
  }
  function tick() {
    if(st.page!=='activity'||st.focus) return;
    const c=F.get('activity'); if(c.mode!=='day'||c.day!==U.dayKey(Date.now())||!st.active) return;
    const t=S.Analytics.summarize(c.day,c.day,F.filter('activity'),true), all=S.Analytics.totals(c.day), goal=S.Sessions.target('',c.day).daily;
    const values={study:U.duration(t.study),break:U.duration(t.break),focus:Math.round(t.focus)+'%',goal:goal?Math.round(U.percent(all.study,goal))+'%':'Not set'};
    document.querySelectorAll('[data-activity-live]').forEach(el=>{el.textContent=values[el.dataset.activityLive];});
  }
  S.Activity={render,openDay,openPeriod,restorePeriod,tick,panel,metrics};
})(window.ST);
