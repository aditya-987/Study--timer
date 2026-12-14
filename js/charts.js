(function (S) {
  'use strict';
  const U = S.U;
  function aggregate(days, mode = 'auto') {
    const grouping = mode === 'auto' ? (days.length > 365 ? 'month' : days.length > 60 ? 'week' : 'day') : mode;
    const size = grouping === 'month' ? 30 : grouping === 'week' ? 7 : 1, groups = new Map(), result = [];
    for (const d of days) {
      const key = grouping === 'month' ? d.key.slice(0,7) : grouping === 'week' ? U.weekStart(d.key) : d.key;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(d);
    }
    for (const chunk of groups.values()) {
      const
        row = {
          key: chunk[0].key,
          last: chunk.at(-1).key,
          study: 0,
          break: 0,
          target: 0,
          subjects: {},
          days: chunk.length,
        };
      for (const d of chunk) {
        row.study += d.study;
        row.break += d.break;
        row.target += d.target;
        for (const [id, seconds] of Object.entries(d.subjects))
          row.subjects[id] = (row.subjects[id] || 0) + seconds;
      }
      result.push(row);
    }
    return { rows: result, size };
  }
  function bars(days, type = 'subjects') {
    const { e, button } = S.UI,
      { rows, size } = aggregate(days),
      max = Math.max(
        1,
        ...rows.map((d) =>
          Math.max(d.study + (type === 'comparison' ? d.break : 0), d.target)
        )
      ),
      uniformTarget =
        rows.length && rows.every((r) => r.target === rows[0].target)
          ? rows[0].target
          : 0;
    const legend =
      type === 'comparison'
        ? `<span><i style="background:var(--accent)"></i>Study</span><span><i style="background:#b89b73"></i>Recorded break</span>`
        : [...new Set(rows.flatMap((r) => Object.keys(r.subjects)))]
            .map(
              (id) =>
                `<span><i style="background:${S.subject(id).color}"></i>${e(S.subject(id).name)}</span>`
            )
            .join('');
    return `<div class="bar-scroll"><div class="bar-chart" data-max="${e(U.duration(max))}" style="min-width:${Math.max(300, rows.length * 48)}px">${uniformTarget ? `<div class="chart-rule" style="bottom:${30 + (166 * uniformTarget) / max}px"><span>Target ${U.duration(uniformTarget)}</span></div>` : ''}${rows
      .map((r) => {
        const total = type === 'comparison' ? r.study + r.break : r.study,
          segments =
            type === 'comparison'
              ? [
                  ['Study', r.study, 'var(--accent)'],
                  ['Break', r.break, '#b89b73'],
                ]
              : Object.entries(r.subjects).map(([id, seconds]) => [
                  S.subject(id).name,
                  seconds,
                  S.subject(id).color,
                ]);
        const title = `${r.key}${r.last !== r.key ? ' to ' + r.last : ''}\n${segments.map(([name, s]) => `${name}: ${U.duration(s)}`).join('\n')}${r.target ? '\nTarget: ' + U.duration(r.target) : ''}`;
        return `<div class="bar-column">${button(
          `<span class="bar-total">${U.duration(total)}</span>${segments
            .reverse()
            .map(
              ([name, seconds, color]) =>
                `<span class="bar-segment" title="${e(name + ': ' + U.duration(seconds))}" style="height:${total ? (seconds / total) * 100 : 0}%;background:${color}"></span>`
            )
            .join('')}`,
          r.key === r.last ? 'day' : 'period',
          `data-day="${r.key}" data-from="${r.key}" data-to="${r.last}" title="${e(title)}" aria-label="${e(title)}" style="height:${Math.max(2, (total / max) * 166)}px"`
        )}<span class="bar-label">${new Date(U.dayStart(r.key)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div>`;
      })
      .join(
        ''
      )}</div></div><div class="legend">${legend}</div><p class="chart-note">${size === 1 ? 'Daily durations. Click a bar to open that day.' : `${size === 7 ? 'Calendar week' : 'Calendar month'} totals. Click to explore the period; hover for exact dates.`} ${!uniformTarget && days.some((d) => d.target) ? 'Targets vary across this range; exact targets are in each tooltip.' : ''}</p>`;
  }
  function horizontal(rows, total, kind = 'subjects', config = {}) {
    const { e } = S.UI;
    const mode = config.mode || 'seconds', max = Math.max(1,...rows.map(r=>r[mode] || r.seconds));
    const rendered = [...rows].sort((a,b)=>(b[mode] || b.seconds)-(a[mode] || a.seconds)).map((r) => {
      const sub = kind === 'subjects' ? S.subject(r.id) : null,
        label = sub ? sub.name : r.label;
      const value = mode === 'count' ? `${r.count} sessions` : mode === 'share' ? `${U.percent(r.seconds,total).toFixed(1)}%` : U.duration(mode === 'average' ? r.average : r.seconds);
      return `<div class="horizontal-row"><div class="row between"><span>${sub ? `<span style="color:${sub.color}">${S.Subjects.icon(sub.icon)}</span> ` : ''}${e(label)}</span><strong>${value}</strong></div><div class="progress"><span style="width:${U.percent(mode === 'count' || mode === 'average' ? r[mode] : r.seconds, mode === 'count' || mode === 'average' ? max : total)}%;background:${sub?.color || 'var(--muted)'}"></span></div><div class="row between" style="margin-top:6px"><small>${U.duration(r.seconds)} · ${U.percent(r.seconds, total).toFixed(1)}% · ${r.count} ${kind === 'subjects' ? 'sessions' : 'breaks'}</small><small>${U.duration(r.average)} average</small></div>${sub && config.day ? subjectTarget(sub.id, r.seconds, config.day) : ''}</div>`;
    });
    return rendered.length
      ? rendered.slice(0, 6).join('') +
          (rendered.length > 6
            ? `<details><summary>Show ${rendered.length - 6} more ${kind === 'subjects' ? 'subjects' : 'break reasons'}</summary><div class="break-extra">${rendered.slice(6).join('')}</div></details>`
            : '')
      : '<p class="empty">No recorded time in this range.</p>';
  }
  function subjectTarget(id, seconds, day) {
    const t = S.Sessions.target(id, day).daily;
    return t
      ? `<p class="help">Daily target: ${Math.round(U.percent(seconds, t))}% · ${U.duration(Math.max(0, t - seconds))} remaining</p>`
      : '';
  }
  function hourly(hours, mode = 'average') {
    const { e } = S.UI,
      max = Math.max(1, ...hours.flat());
    return `<div class="bar-scroll"><div class="hour-grid"><span></span>${Array.from({ length: 24 }, (_, h) => `<span class="hour-label">${(h + 5) % 24}:00</span>`).join('')}${hours.map((row, w) => `<span class="hour-label">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][w]}</span>${row.map((value, h) => `<button type="button" class="hour-cell heat-${value ? Math.max(1, Math.ceil((value / max) * 5)) : 0}" title="${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][w]}, ${(h + 5) % 24}:00–${(h + 6) % 24}:00: ${U.duration(value)} ${mode}" aria-label="${e(`${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][w]} ${(h + 5) % 24}:00, ${U.duration(value)} ${mode}`)}"></button>`).join('')}`).join('')}</div></div><p class="chart-note">${mode === "total" ? "Total study duration" : "Average study time per occurrence of each weekday, including zero days"} in the selected range. Hours run from 5 AM to 4 AM; each session is distributed across the hours it overlaps.</p>`;
  }
  function trend(days, filter, config = {}) {
    const mode = config.aggregation || 'day', metric = config.metric || 'study', window = +(config.rolling || 7);
    const { rows } = aggregate(days, mode);
    const history = S.Analytics.summarize(U.addDays(days[0].key, 1-window), days.at(-1).key, filter).daily;
    const map = new Map(history.map(d=>[d.key,d.study]));
    const rolling = rows.map(r=>U.days(r.key,r.last).reduce((sum,key)=>sum+U.days(U.addDays(key,1-window),key).reduce((n,k)=>n+(map.get(k)||0),0)/window,0));
    const raw = rows.map(r=> {
      if(metric==='study') return r.study;
      const t=S.Analytics.summarize(r.key,r.last,filter,!!S.state.active);
      if(metric==='distraction') return t.reasons.filter(x=>S.state.settings.reasons.some(reason=>reason.label===x.label&&reason.distraction===true)).reduce((n,x)=>n+x.seconds,0);
      return t[metric];
    });
    const targets=rows.map(r=>mode==='week'&&config.weeklyTargets?(S.Sessions.target('',r.key).weekly||r.target):r.target), hasRolling=metric==='study', hasTargets=hasRolling&&targets.some(Boolean);
    const max=Math.max(1,...raw.filter(v=>v!==null),...(hasRolling?rolling:[]),...(hasTargets?targets:[]));
    const x=i=>44+i*550/Math.max(1,rows.length-1), y=v=>180-v/max*150;
    const format=v=>v===null?'No study':metric==='focus'?v.toFixed(1)+'%':metric==='count'?String(v):metric==='first'?U.time(U.dayStart(days[0].key)+v*1000):U.duration(v);
    const points=arr=>arr.map((v,i)=>v===null?null:`${x(i)},${y(v)}`);
    const line=(arr,color,dash='')=>{let segments=[],segment=[];for(const point of points(arr)){if(point===null){if(segment.length)segments.push(segment);segment=[];}else segment.push(point);}if(segment.length)segments.push(segment);return segments.map(p=>`<polyline points="${p.join(' ')}" fill="none" stroke="${color}" stroke-width="2" ${dash?'stroke-dasharray="4 4"':''}/>`).join('');};
    return `<div class="bar-scroll"><svg class="chart-svg" viewBox="0 0 630 220" role="group" aria-label="${S.UI.e(config.label||'Study trend')}"><path d="M44 24V180H610" fill="none" stroke="var(--line)"/><text x="2" y="22">${format(max)}</text><text x="12" y="183">0</text>${hasTargets?line(targets,'var(--muted)',true):''}${line(raw,'var(--accent)')}${hasRolling?line(rolling,'#b89b73'):''}${rows.map((r,i)=>raw[i]===null?'':`<g role="button" tabindex="0" data-action="${r.key===r.last?'day':'period'}" data-day="${r.key}" data-from="${r.key}" data-to="${r.last}" aria-label="${r.key} to ${r.last}: ${format(raw[i])}. Open Activity."><title>${r.key} – ${r.last}: ${format(raw[i])}${hasRolling?' · Rolling reference '+format(rolling[i]):''}${hasTargets?' · Target '+format(targets[i]):''}</title><circle cx="${x(i)}" cy="${y(raw[i])}" r="10" fill="transparent"/><circle cx="${x(i)}" cy="${y(raw[i])}" r="3" fill="var(--accent)"/></g>`).join('')}<text x="44" y="208">${rows[0].key}</text><text x="600" y="208" text-anchor="end">${rows.at(-1).last}</text></svg></div><div class="legend"><span><i style="background:var(--accent)"></i>${S.UI.e(config.label||'Study total')}</span>${hasRolling?`<span><i style="background:#b89b73"></i>${window}-day rolling average${mode==='day'?'':' × days in each period'}</span>`:''}${hasTargets?'<span>┄ Effective target</span>':''}</div><p class="chart-note">${mode==='day'?'Daily':mode==='week'?'Calendar week':'Calendar month'} ${hasRolling?'totals':'values'}; boundary periods may be partial. Select a point to explore its exact range.${hasRolling?` Rolling average includes the preceding ${window-1} days.`:''}${hasTargets&&config.weeklyTargets&&mode==='week'?' Weekly target references use the full weekly target, including in partial weeks.':''}</p><details><summary>Chart data</summary><div class="table-wrap trend-data"><table><thead><tr><th>Dates</th><th>${S.UI.e(config.label||'Study')}</th>${hasRolling?'<th>Rolling reference</th>':''}</tr></thead><tbody>${rows.map((r,i)=>`<tr><td>${S.UI.button(r.key+(r.key===r.last?'':' – '+r.last),r.key===r.last?'day':'period',`data-day="${r.key}" data-from="${r.key}" data-to="${r.last}"`,'small ghost')}</td><td>${format(raw[i])}</td>${hasRolling?`<td>${format(rolling[i])}</td>`:''}</tr>`).join('')}</tbody></table></div></details>`;
  }
  function distribution(buckets, mode = 'count') {
    const labels = [
        'Under 15m',
        '15–30m',
        '30–60m',
        '60–90m',
        '90–120m',
        '120m+',
      ],
      max = Math.max(1, ...buckets);
    return buckets
      .map(
        (n, i) =>
          `<div class="horizontal-row"><div class="row between"><span>${labels[i]}</span><small>${mode === 'time' ? U.duration(n) : mode === 'percent' ? n.toFixed(1)+'%' : n+' sessions'}</small></div>${S.UI.progress(n, max)}</div>`
      )
      .join('');
  }
  function calendar(filter) {
    const { button } = S.UI,
      c = S.Filters.get('activity'), month = c.month,
      date = new Date(U.dayStart(month)),
      last = U.dateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0, 5)),
      days = S.Analytics.summarize(month, last, filter, true).daily,
      blanks = (date.getDay() + 6) % 7;
    const range = S.Filters.range(c);
    return `<div class="panel-head"><h2>${date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2><div class="row">${button('‹','calendar-month','data-delta="-1" aria-label="Previous calendar month"','small ghost')}${button('›','calendar-month','data-delta="1" aria-label="Next calendar month"','small ghost')}</div></div><label class="calendar-jump">Jump to month<input type="month" data-calendar-month value="${month.slice(0,7)}"></label><div class="week-labels">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<span>${x}</span>`).join('')}</div><div class="calendar">${'<span class="blank" aria-hidden="true"></span>'.repeat(blanks)}${days.map(d=>button(`<span>${+d.key.slice(-2)}</span><small>${d.study ? U.duration(d.study) : '—'}</small>`,'day',`data-day="${d.key}" aria-pressed="${c.mode === 'day' && c.day === d.key}" title="${d.key} · ${U.duration(d.study)} study" aria-label="${d.key}, ${U.duration(d.study)} study. Open Activity day."`,`heat-${d.study ? Math.min(5,Math.ceil(d.study/5760)) : 0} ${d.key === U.dayKey(Date.now()) ? 'today' : ''} ${c.mode === 'day' && d.key === c.day ? 'selected' : ''} ${c.mode === 'period' && d.key >= range.from && d.key <= range.to ? 'in-range' : ''}`)).join('')}</div><div class="heat-legend"><span>0h</span>${Array.from({length:6},(_,i)=>`<i class="heat-${i}"></i>`).join('')}<span>8h+</span></div><div class="row calendar-actions">${button('Today','activity-today','','small')}${button('View this month','calendar-period','data-kind="month"','small ghost')}${button('View selected week','calendar-period','data-kind="week"','small ghost')}</div>`;
  }
  S.Charts = {
    aggregate,
    bars,
    horizontal,
    hourly,
    trend,
    distribution,
    calendar,
  };
})(window.ST);
