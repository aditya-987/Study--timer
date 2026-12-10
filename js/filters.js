/* Independent, persisted view contexts. No study records are migrated. */
(function (S) {
  'use strict';
  const U = S.U, st = S.state;
  const ranges = [['week','This week'],['lastweek','Last week'],['7d','Last 7 days'],['14d','Last 14 days'],['month','This month'],['lastmonth','Last month'],['30d','Last 30 days'],['90d','Last 90 days'],['all','All time'],['custom','Custom range']];
  function defaults(page) {
    const today = U.dayKey(Date.now());
    return { range: '30d', from: today, to: today, subjects: [], none: false, group: '',
      mode: 'day', day: today, month: today.slice(0,7) + '-01', type: '', query: '', topic: '', periodMemory: '',
      view: 'auto', offset: 0, historyOffset: 0, fit: false, dayFit: false, detail: 'editor',
      comparison: 'weekly', anchor: today, equivalent: true, previousFrom: '', previousTo: '',
      trendRange: '90d', aggregation: 'week', rolling: '7', metric: 'averageSession',
      hourly: 'average', weekday: 'average', distribution: 'count', allocation: 'seconds', breakSort: 'seconds' };
  }
  const enums = { range: ranges.map(x=>x[0]), mode:['day','period'], type:['','study','break'], view:['auto','week','strips','charts'], detail:['editor','list'], comparison:['daily','weekly','monthly','custom'], trendRange:['30d','90d','180d','365d'], aggregation:['day','week','month'], rolling:['7','30'], metric:['averageSession','averageBreak','count','focus','first','distraction'], hourly:['average','total'], weekday:['average','total'], distribution:['count','percent','time'], allocation:['seconds','share','count','average'], breakSort:['seconds','count','average','share'] };
  function normalize(input = {}) {
    const out = {};
    for (const page of ['activity','patterns','progress']) {
      const d = defaults(page), raw = input?.[page] || {};
      for (const k of Object.keys(d)) {
        if (k === 'subjects') { d[k] = Array.isArray(raw[k]) ? raw[k].filter(x=>typeof x === 'string') : []; continue; }
        if (typeof raw[k] !== typeof d[k]) continue;
        if (enums[k] && !enums[k].includes(raw[k])) continue;
        if (['from','to','day','month','anchor','previousFrom','previousTo'].includes(k)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(raw[k]) || !Number.isFinite(U.dayStart(raw[k])) || U.dateKey(U.dayStart(raw[k])) !== raw[k]) continue;
        }
        d[k] = typeof d[k] === 'number' ? Math.max(0, Math.floor(raw[k]) || 0) : raw[k];
      }
      d.month = d.month.slice(0,7) + '-01';
      out[page] = d;
    }
    return out;
  }
  function get(page = st.page) {
    if (!st.settings.pageContexts?.[page]) st.settings.pageContexts = normalize(st.settings.pageContexts);
    return st.settings.pageContexts[page] || defaults(page);
  }
  function set(page, patch, render = true) {
    const contexts = normalize({ ...st.settings.pageContexts, [page]: { ...get(page), ...patch } });
    S.Storage.prefs({ pageContexts: contexts });
    if (render) S.App.render();
  }
  function monthEnd(key) { const d = new Date(U.dayStart(key)); return U.dateKey(new Date(d.getFullYear(),d.getMonth()+1,0,5)); }
  function monthShift(key, n) { const d = new Date(U.dayStart(key)); return U.dateKey(new Date(d.getFullYear(),d.getMonth()+n,1,5)); }
  function range(c) {
    const today = U.dayKey(Date.now()); let from = today, to = today;
    if (c.range === 'week') { from = U.weekStart(today); to = U.addDays(from,6); }
    else if (c.range === 'lastweek') { from = U.addDays(U.weekStart(today),-7); to = U.addDays(from,6); }
    else if (c.range === 'month') { from = today.slice(0,7)+'-01'; to = monthEnd(from); }
    else if (c.range === 'lastmonth') { from = monthShift(today,-1); to = monthEnd(from); }
    else if (/^\d+d$/.test(c.range)) from = U.addDays(today,1-parseInt(c.range));
    else if (c.range === 'all') {
      const starts = st.data.sessions.map(r=>r.start); if (st.active) starts.push(st.active.start);
      from = starts.length ? U.dayKey(starts.reduce((a,b)=>Math.min(a,b),Date.now())) : today;
    } else if (c.range === 'custom') { from = c.from; to = c.to; }
    if (from > to) [from,to] = [to,from];
    return { from, to };
  }
  function filter(page = st.page) { const c = get(page); return { subjects: c.subjects, none: c.none, group: c.group }; }
  function selectedRange(page = st.page) {
    if (page === 'overview') return { from: U.dayKey(Date.now()), to: U.dayKey(Date.now()) };
    const c = get(page);
    if (page === 'activity' && c.mode === 'day') return { from: c.day, to: c.day };
    if (page === 'progress') return S.Comparisons.periods(c).current;
    return range(c);
  }
  function select(label, key, items, c, page, { hideLabel = false } = {}) {
    const control = `<select ${hideLabel ? `aria-label="${S.UI.e(label)}" ` : ''}data-context="${page}" data-field="${key}">${S.UI.options(items,c[key])}</select>`;
    return hideLabel ? control : `<label>${label}${control}</label>`;
  }
  function date(label,key,c,page) { return `<label>${label}<input type="date" data-context="${page}" data-field="${key}" value="${S.UI.e(c[key])}" ${key.startsWith('previous')?'':'required'}></label>`; }
  function subjects(page) {
    const c = get(page), e = S.UI.e;
    const label = c.none ? 'No subjects' : !c.subjects.length ? 'All subjects' : c.subjects.length <= 2 ? c.subjects.map(id=>S.subject(id).name).join(' + ') : `${c.subjects.length} subjects selected`;
    const list = [...st.data.subjects];
    for (const id of new Set(st.data.sessions.map(r=>r.subject))) if (!list.some(s=>s.id===id)) list.push(S.subject(id));
    return `<details class="subject-picker"><summary>Subjects: ${e(label)}</summary><div class="subject-menu"><label>Search subjects<input type="search" data-subject-search placeholder="Find a subject"></label><div class="row">${S.UI.button('Select all','filter-all',`data-page="${page}"`,'small')}${S.UI.button('Clear','filter-none',`data-page="${page}"`,'small ghost')}</div><div class="subject-options">${list.map(s=>`<label data-subject-option="${e(s.name.toLowerCase())}"><input type="checkbox" data-context="${page}" data-subject="${e(s.id)}" ${!c.none && (!c.subjects.length || c.subjects.includes(s.id)) ? 'checked' : ''}><span>${e(s.name)}${s.archived?' · archived':''}</span></label>`).join('') || '<p class="help">No subjects yet.</p>'}</div><p class="help">Subject and group filters intersect.</p></div></details>`;
  }
  function controls(page, withRange = true) {
    const c = get(page);
    return `<div class="filter-row">${withRange ? select('Date range','range',ranges,c,page) + (c.range === 'custom' ? date('From','from',c,page)+date('Through','to',c,page) : '') : ''}${subjects(page)}${select('Group','group',[['','All groups'],...st.data.groups.map(g=>[g,g])],c,page)}</div>`;
  }
  function scope(page) {
    const c = get(page);
    return `<p class="scope-note">${c.none || c.subjects.length || c.group ? 'Study and recorded breaks follow the selected subjects and group. Only breaks associated with those subjects are included. Untracked gaps and overall goals use all subjects.' : 'Focus ratio = study ÷ (study + recorded breaks). Untracked time is separate.'} Study days run from 5 AM to 5 AM.</p>`;
  }
  function init() {
    let searchTimer;
    const refocus = (page, field, position) => {
      const input = document.querySelector(`[data-context="${page}"][data-field="${field}"]`);
      input?.focus({preventScroll:true});
      if (typeof position === 'number') input?.setSelectionRange(position,position);
    };
    document.addEventListener('input', event => {
      const input = event.target;
      if (input.dataset.context && ['query','topic'].includes(input.dataset.field)) {
        clearTimeout(searchTimer);
        const page=input.dataset.context,field=input.dataset.field,value=input.value,position=input.selectionStart;
        searchTimer=setTimeout(()=>{set(page,{[field]:value,historyOffset:0});refocus(page,field,position);},220);
        return;
      }
      if (!event.target.matches('[data-subject-search]')) return;
      const q = event.target.value.toLowerCase();
      event.target.closest('.subject-menu').querySelectorAll('[data-subject-option]').forEach(el=>{ el.hidden = !el.dataset.subjectOption.includes(q); });
    });
    document.addEventListener('change', event => {
      const el = event.target, page = el.dataset.context;
      if (!page) return;
      if (el.dataset.subject) {
        const c = get(page), all = [...new Set([...st.data.subjects.map(s=>s.id),...st.data.sessions.map(r=>r.subject)])];
        const selected = new Set(c.none ? [] : c.subjects.length ? c.subjects : all);
        el.checked ? selected.add(el.dataset.subject) : selected.delete(el.dataset.subject);
        set(page,{ subjects:[...selected], none:!selected.size, historyOffset:0 },false);
        S.App.render();
        const menu = document.querySelector('.subject-picker'); if (menu) { menu.open = true; menu.querySelector(`[data-subject="${CSS.escape(el.dataset.subject)}"]`)?.focus(); }
      } else if (el.dataset.field) {
        clearTimeout(searchTimer);
        if (el.type === 'date' && !el.validity.valid) return;
        set(page,{ [el.dataset.field]: el.type === 'checkbox' ? el.checked : el.value, offset:0, historyOffset:0 });
        refocus(page,el.dataset.field);
      }
    });
    document.addEventListener('click', event=> {
      if (!event.target.closest('.subject-picker')) document.querySelectorAll('.subject-picker[open]').forEach(el=>{el.open=false;});
    });
    document.addEventListener('keydown', event=> { if (event.key==='Escape') document.querySelectorAll('.subject-picker[open]').forEach(el=>{el.open=false; el.querySelector('summary').focus();}); });
  }
  S.Filters = { defaults, normalize, get, set, range, filter, selectedRange, monthEnd, monthShift, select, date, controls, subjects, scope, init };
})(window.ST);
