/* Shared time rules. All date keys are local YYYY-MM-DD; a study day starts at 05:00. */
window.ST = {};
(function (S) {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const dateKey = (value) => {
    const d = new Date(value);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const dayStart = (key) => new Date(`${key}T05:00:00`).getTime();
  const addDays = (key, n) => {
    const d = new Date(dayStart(key));
    d.setDate(d.getDate() + n);
    return dateKey(d);
  };
  const dayKey = (value) => {
    const d = new Date(value);
    if (d.getHours() < 5) d.setDate(d.getDate() - 1);
    return dateKey(d);
  };
  const weekStart = (key) =>
    addDays(key, -((new Date(dayStart(key)).getDay() + 6) % 7));
  const end = (r) => r.end ?? r.start + r.duration * 1000;
  const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
  const escape = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c]
    );
  const duration = (seconds) => {
    const n = Math.max(0, Math.floor(seconds || 0)),
      h = Math.floor(n / 3600),
      m = Math.floor((n % 3600) / 60);
    return h ? `${h}h${m ? ` ${m}m` : ''}` : m ? `${m}m` : `${n}s`;
  };
  const clock = (seconds) => {
    const n = Math.max(0, Math.floor(seconds || 0));
    return (
      (n >= 3600 ? `${pad(Math.floor(n / 3600))}:` : '') +
      `${pad(Math.floor((n % 3600) / 60))}:${pad(n % 60)}`
    );
  };
  const time = (ts) =>
    new Date(ts).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  const dateLabel = (key) =>
    new Date(dayStart(key)).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  const localInput = (ts) => {
    const d = new Date(ts);
    return `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  };
  const hash = (str) => {
    let h = 2166136261;
    for (const c of str) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  };
  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const days = (first, last) => {
    const result = [];
    for (let key = first; key <= last; key = addDays(key, 1)) {
      result.push(key);
      if (result.length > 37000)
        throw Error('Date range is longer than 100 years.');
    }
    return result;
  };
  const slices = (record, visit) => {
    const finish = end(record);
    for (let start = record.start; start < finish; ) {
      const key = dayKey(start),
        stop = Math.min(finish, dayStart(addDays(key, 1)));
      visit(key, start, stop);
      start = stop;
    }
  };
  const clone = (object) => JSON.parse(JSON.stringify(object));
  const percent = (part, total) => (total > 0 ? (part / total) * 100 : 0);
  S.U = {
    pad,
    dateKey,
    dayStart,
    addDays,
    dayKey,
    weekStart,
    end,
    overlap,
    escape,
    duration,
    clock,
    time,
    dateLabel,
    localInput,
    hash,
    uid,
    days,
    slices,
    clone,
    percent,
  };
})(window.ST);
