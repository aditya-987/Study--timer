/* Historical day index is rebuilt only after data changes. Active time is a temporary slice. */
(function (S) {
  'use strict';
  const U = S.U,
    st = S.state;
  let index = null,
    summaryCache = new Map();
  function clear() {
    index = null;
    summaryCache.clear();
  }
  function build() {
    if (index) return index;
    index = new Map();
    for (const r of st.data.sessions)
      U.slices(r, (key, start, end) => {
        if (!index.has(key)) index.set(key, []);
        index.get(key).push({ record: r, start, end });
      });
    for (const list of index.values()) list.sort((a, b) => a.start - b.start);
    return index;
  }
  function matches(r, filter = {}) {
    const subject = S.subject(r.subject);
    return (
      !filter.none && (!filter.subjects?.length || filter.subjects.includes(r.subject)) &&
      (!filter.group || subject.group === filter.group) &&
      (!filter.type || r.type === filter.type)
    );
  }
  function day(key, filter = {}, now = Date.now(), live = true) {
    const rows = (build().get(key) || [])
      .filter((x) => matches(x.record, filter))
      .slice();
    if (live && st.active && matches(st.active, filter)) {
      const start = Math.max(st.active.start, U.dayStart(key)),
        end = Math.min(now, U.dayStart(U.addDays(key, 1)));
      if (end > start)
        rows.push({
          record: { ...st.active, end: now, active: true },
          start,
          end,
        });
    }
    return rows.sort((a, b) => a.start - b.start);
  }
  function range(name = st.settings.range) {
    const today = U.dayKey(Date.now());
    let from = today,
      to = today;
    if (name === 'yesterday') from = to = U.addDays(today, -1);
    else if (name === 'week') from = U.weekStart(today);
    else if (name === 'month') from = today.slice(0, 7) + '-01';
    else if (/^(7|14|30|90)d$/.test(name))
      from = U.addDays(today, 1 - parseInt(name));
    else if (name === 'all') {
      from = st.data.sessions.length
        ? U.dayKey(st.data.sessions[0].start)
        : today;
      if (st.active)
        from =
          from < U.dayKey(st.active.start) ? from : U.dayKey(st.active.start);
    } else if (name === 'custom') {
      from = st.settings.rangeStart;
      to = st.settings.rangeEnd;
    }
    if (from > to) [from, to] = [to, from];
    return { from, to };
  }
  function summarize(from, to, filter = {}, live = false, now = Date.now()) {
    const cacheKey = JSON.stringify([from, to, filter]);
    if (!live && summaryCache.has(cacheKey)) return summaryCache.get(cacheKey);
    const daily = [],
      subjects = new Map(),
      reasons = new Map(),
      studyIds = new Map(),
      breakIds = new Map(),
      hours = Array.from({ length: 7 }, () => Array(24).fill(0)),
      weekdayCounts = Array(7).fill(0);
    let study = 0,
      breakTime = 0,
      gaps = 0;
    const firstStarts = [];
    for (const key of U.days(from, to)) {
      // Assign overlapping time once, to the earliest-starting record (ID breaks ties).
      // Keep original rows intact for inspection/editing; filter after allocation.
      const raw = day(key, {}, now, live).sort((a,b)=>a.record.start-b.record.start || a.record.id.localeCompare(b.record.id));
      let covered = -Infinity;
      const rows = raw.map(row => {
        const start = Math.max(row.start, covered, filter.start ?? -Infinity), end = Math.min(row.end, filter.end ?? Infinity);
        covered = Math.max(covered, row.end);
        return { ...row, start, end };
      }).filter(row=>row.end > row.start && matches(row.record,filter)),
        weekday = (new Date(U.dayStart(key)).getDay() + 6) % 7;
      weekdayCounts[weekday]++;
      const d = {
        key,
        study: 0,
        break: 0,
        subjects: {},
        gaps: 0,
        first: null,
        target: S.Sessions.target('', key).daily,
      };
      let cursor = null;
      const dailyStudyIds = new Set();
      for (const { record: r, start, end } of rows) {
        const seconds = (end - start) / 1000;
        if (cursor !== null && start > cursor)
          d.gaps += (start - cursor) / 1000;
        cursor = Math.max(cursor || start, end);
        if (r.type === 'study') {
          dailyStudyIds.add(r.id);
          d.study += seconds;
          d.subjects[r.subject] = (d.subjects[r.subject] || 0) + seconds;
          studyIds.set(r.id, (studyIds.get(r.id) || 0) + seconds);
          if (d.first === null) d.first = start;
          const sub = subjects.get(r.subject) || {
            id: r.subject,
            seconds: 0,
            ids: new Set(),
          };
          sub.seconds += seconds;
          sub.ids.add(r.id);
          subjects.set(r.subject, sub);
          for (let t = start; t < end; ) {
            const date = new Date(t),
              hour = date.getHours();
            date.setMinutes(60, 0, 0);
            const stop = Math.min(end, date.getTime());
            hours[weekday][(hour + 19) % 24] += (stop - t) / 1000;
            t = stop;
          }
        } else {
          d.break += seconds;
          breakIds.set(r.id, (breakIds.get(r.id) || 0) + seconds);
          const reason = r.reason || 'Other',
            value = reasons.get(reason) || {
              label: reason,
              seconds: 0,
              ids: new Set(),
            };
          value.seconds += seconds;
          value.ids.add(r.id);
          reasons.set(reason, value);
        }
      }
      if (d.first !== null)
        firstStarts.push((d.first - U.dayStart(key)) / 1000);
      d.count = dailyStudyIds.size;
      study += d.study;
      breakTime += d.break;
      gaps += d.gaps;
      daily.push(d);
    }
    const activeDays = daily.filter((d) => d.study > 0).length,
      buckets = Array(6).fill(0), bucketTime = Array(6).fill(0);
    for (const duration of studyIds.values()) {
      const b =
        duration < 900
          ? 0
          : duration < 1800
            ? 1
            : duration < 3600
              ? 2
              : duration < 5400
                ? 3
                : duration < 7200
                  ? 4
                  : 5;
      buckets[b]++;
      bucketTime[b] += duration;
    }
    for (let w = 0; w < 7; w++)
      for (let h = 0; h < 24; h++) hours[w][h] /= weekdayCounts[w] || 1;
    const durations = [...studyIds.values()].sort((a,b)=>a-b), mid = Math.floor(durations.length/2);
    const result = {
      from,
      to,
      cutoff: filter.end ?? now,
      daily,
      study,
      break: breakTime,
      gaps,
      count: studyIds.size,
      breakCount: breakIds.size,
      activeDays,
      averageDay: study / daily.length,
      averageActive: activeDays ? study / activeDays : 0,
      averageSession: studyIds.size ? study / studyIds.size : 0,
      longest: [...studyIds.values()].reduce((max,value)=>Math.max(max,value),0),
      averageBreak: breakIds.size ? breakTime / breakIds.size : 0,
      focus: U.percent(study, study + breakTime),
      first: firstStarts.length
        ? firstStarts.reduce((a, b) => a + b, 0) / firstStarts.length
        : null,
      subjects: [...subjects.values()]
        .map((x) => ({
          ...x,
          count: x.ids.size,
          average: x.seconds / x.ids.size,
        }))
        .sort((a, b) => b.seconds - a.seconds),
      reasons: [...reasons.values()].map((x) => ({
        ...x,
        count: x.ids.size,
        average: x.seconds / x.ids.size,
      })),
      hours,
      weekdayCounts,
      bucketTime,
      median: durations.length ? (durations.length % 2 ? durations[mid] : (durations[mid-1]+durations[mid])/2) : 0,
      buckets,
      goals: daily.filter((d) => d.target > 0),
      goalsMet: daily.filter((d) => d.target > 0 && d.study >= d.target).length,
    };
    if (!live) {
      if (summaryCache.size > 30) summaryCache.clear();
      summaryCache.set(cacheKey, result);
    }
    return result;
  }
  function totals(key, now = Date.now()) {
    return summarize(key, key, {}, true, now);
  }
  S.Analytics = { clear, build, day, range, summarize, totals, matches };
})(window.ST);
