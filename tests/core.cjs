/* Developer-only tests. Node is not required to run the application. */
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const root = path.resolve(__dirname, '..'),
  memory = new Map();
let failedWrites = false;
const context = {
  console,
  Date,
  Math,
  JSON,
  Map,
  Set,
  Number,
  String,
  Array,
  Object,
  Boolean,
  Infinity,
  Error,
  RegExp,
  Promise,
  crypto: require('node:crypto').webcrypto,
  localStorage: {
    getItem: (k) => memory.get(k) || null,
    setItem: (k, v) => {
      if (failedWrites) throw Error('QuotaExceededError');
      memory.set(k, v);
    },
    get length() {
      return memory.size;
    },
    key: (i) => [...memory.keys()][i],
  },
  navigator: {},
  sessionStorage: { getItem: () => null, setItem: () => {} },
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  document: {
    getElementById: () => ({ open: false }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
  },
  addEventListener: () => {},
};
context.window = context;
context.globalThis = context;
vm.createContext(context);
for (const name of [
  'utils',
  'state',
  'storage',
  'sessions',
  'analytics',
  'filters',
  'comparisons',
  'backup',
])
  vm.runInContext(
    fs.readFileSync(path.join(root, 'js', name + '.js'), 'utf8'),
    context,
    { filename: name + '.js' }
  );
const S = context.ST,
  U = S.U;
S.UI = { toast: () => {}, formError: () => {} };
S.App = { render: () => {}, alerts: () => {} };
const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}
function reset() {
  S.state.data = S.emptyData();
  S.state.active = null;
  S.state.revision = '';
  S.state.activeRevision = '';
  S.state.undo = [];
  S.state.blocked = false;
  S.state.dirty = false;
  S.state.unsaved = { history: false, active: false, settings: false };
  memory.clear();
  S.invalidate();
}
const subject = {
  id: 'a',
  name: 'DSA',
  color: '#5c4ee5',
  icon: '⌘',
  group: 'Programming',
  order: 0,
};
const stamp = (s) => new Date(s).getTime(),
  record = (id, start, end, type = 'study') => ({
    id,
    type,
    subject: 'a',
    start: stamp(start),
    end: stamp(end),
    duration: (stamp(end) - stamp(start)) / 1000,
    topic: 'Trees',
    note: 'Test',
    reason: 'Rest',
  });
test('Legacy backup preserves all records, IDs, subjects and durations', () => {
  const original = JSON.parse(
      fs.readFileSync(path.join(root, 'study-timer-backup-2026-12-08.json'))
    ),
    m = S.Sessions.normalize(original);
  assert.equal(m.sessions.length, original.sessions.length);
  assert.equal(m.subjects.length, original.subjects.length);
  for (const r of original.sessions) {
    const n = m.sessions.find((x) => x.id === r._key);
    assert(n);
    assert.equal(n.start, r.start);
    assert.equal(n.duration, r.duration);
    assert.equal(n.subject, r.subject);
    assert.equal(n.reason, r.reason || '');
  }
  console.log(
    '  migration:',
    m.sessions.length,
    'records;',
    m.subjects.length,
    'subjects; overlaps:',
    S.Sessions.conflicts(m.sessions).length
  );
});
test('5 AM, midnight, month and year boundaries distribute time without changing originals', () => {
  reset();
  S.state.data.subjects = [subject];
  const r = record('cross', '2025-12-31T23:00:00', '2026-01-01T06:00:00');
  S.state.data.sessions = [r];
  S.invalidate();
  assert.equal(U.dayKey(stamp('2026-01-01T02:00:00')), '2025-12-31');
  assert.equal(S.Analytics.summarize('2025-12-31', '2025-12-31').study, 21600);
  assert.equal(S.Analytics.summarize('2026-01-01', '2026-01-01').study, 3600);
  assert.equal(r.duration, 25200);
});
test('Hourly heatmap distributes partial hours and averages weekday occurrences', () => {
  reset();
  S.state.data.subjects = [subject];
  S.state.data.sessions = [
    record('hour', '2026-06-01T09:30:00', '2026-06-01T11:15:00'),
  ];
  S.invalidate();
  const t = S.Analytics.summarize('2026-06-01', '2026-06-08');
  assert.equal(t.hours[0][4], 900);
  assert.equal(t.hours[0][5], 1800);
  assert.equal(t.hours[0][6], 450);
});
test('Live totals include only active overlap in the selected day', () => {
  reset();
  S.state.data.subjects = [subject];
  S.state.active = {
    id: 'active',
    type: 'study',
    subject: 'a',
    start: stamp('2026-06-02T04:00:00'),
  };
  const now = stamp('2026-06-02T06:00:00');
  assert.equal(
    S.Analytics.summarize('2026-06-01', '2026-06-01', {}, true, now).study,
    3600
  );
  assert.equal(
    S.Analytics.summarize('2026-06-02', '2026-06-02', {}, true, now).study,
    3600
  );
});
test('Focus ratio excludes gaps; break reasons respect range and subject', () => {
  reset();
  S.state.data.subjects = [subject, { ...subject, id: 'b' }];
  S.state.data.sessions = [
    record('s', '2026-06-01T10:00:00', '2026-06-01T11:00:00'),
    record('b', '2026-06-01T11:30:00', '2026-06-01T12:00:00', 'break'),
    {
      ...record('old', '2026-05-01T10:00:00', '2026-05-01T12:00:00', 'break'),
      reason: 'Phone',
    },
    {
      ...record('other', '2026-06-01T13:00:00', '2026-06-01T14:00:00', 'break'),
      subject: 'b',
      reason: 'Meal',
    },
  ];
  S.invalidate();
  const t = S.Analytics.summarize('2026-06-01', '2026-06-01', {
    subjects: ['a'],
  });
  assert.equal(t.gaps, 1800);
  assert(Math.abs(t.focus - (100 * 3600) / 5400) < 1e-10);
  assert.equal(t.reasons.length, 1);
  assert.equal(t.reasons[0].label, 'Rest');
});
test('Overlap validator rejects study/break collisions and protects active sessions', () => {
  reset();
  S.state.data.subjects = [subject];
  S.state.data.sessions = [
    record('s', '2026-06-01T10:00:00', '2026-06-01T11:00:00'),
  ];
  assert.throws(() =>
    S.Sessions.validate([
      record('overlap', '2026-06-01T10:30:00', '2026-06-01T11:30:00', 'break'),
    ])
  );
  S.state.active = {
    id: 'active',
    type: 'study',
    subject: 'a',
    start: stamp('2026-06-01T12:00:00'),
  };
  assert.throws(() =>
    S.Sessions.validate([
      record('active-overlap', '2026-06-01T12:30:00', '2026-06-01T13:00:00'),
    ])
  );
});
test('Invalid import is rejected; IDs without legacy keys are deterministic', () => {
  assert.throws(() =>
    S.Sessions.normalize({
      sessions: [{ start: NaN, type: 'study' }],
      subjects: [subject],
    })
  );
  const raw = {
    subjects: [subject],
    sessions: [record(undefined, '2026-01-01T10:00:00', '2026-01-01T11:00:00')],
  };
  assert.equal(
    S.Sessions.normalize(raw).sessions[0].id,
    S.Sessions.normalize(raw).sessions[0].id
  );
  assert.throws(() =>
    S.Sessions.normalize({
      subjects: [subject],
      sessions: [...raw.sessions, ...raw.sessions],
    })
  );
});
test('Split, insert break, merge and undo preserve total time and metadata', async () => {
  reset();
  S.state.data.subjects = [subject];
  S.state.data.sessions = [
    record('s', '2026-06-01T10:00:00', '2026-06-01T12:00:00'),
  ];
  await S.Storage.commit('seed', () => {}, { undo: false });
  assert(await S.Sessions.split('s', stamp('2026-06-01T11:00:00')));
  assert.equal(S.state.data.sessions.length, 2);
  assert(await S.Sessions.merge('s'));
  assert.equal(S.state.data.sessions.length, 1);
  assert(
    await S.Sessions.insertBreak(
      's',
      stamp('2026-06-01T10:30:00'),
      stamp('2026-06-01T10:45:00'),
      'Water'
    )
  );
  assert.equal(S.state.data.sessions.length, 3);
  assert.equal(
    S.state.data.sessions.reduce((a, r) => a + r.duration, 0),
    7200
  );
  assert(
    S.state.data.sessions.every((r) => r.note === 'Test' && r.topic === 'Trees')
  );
  await S.Sessions.undo();
  assert.equal(S.state.data.sessions.length, 1);
});
test('Merge keeps edited conflicts by default and rejects duplicate copies', () => {
  reset();
  S.state.data.subjects = [subject];
  const r = record('s', '2026-06-01T10:00:00', '2026-06-01T12:00:00');
  S.state.data.sessions = [r];
  const input = {
    data: {
      ...S.emptyData(),
      subjects: [subject],
      sessions: [{ ...r, note: 'edited' }],
    },
  };
  assert.equal(
    S.Backup.merge(input, 'merge', 'existing', 'preserve').data.sessions[0]
      .note,
    'Test'
  );
  assert.equal(
    S.Backup.merge(input, 'merge', 'imported', 'preserve').data.sessions[0]
      .note,
    'edited'
  );
  assert.equal(
    S.Backup.merge({ data: S.state.data }, 'merge', 'existing', 'preserve').data
      .sessions.length,
    1
  );
});
test('CSV escapes formula injection, commas, quotes and multiline notes', () => {
  assert.equal(S.Backup.csvCell('=SUM(A1)'), `"'=SUM(A1)"`);
  assert.equal(S.Backup.csvCell(' \t+cmd'), `"' \t+cmd"`);
  assert.equal(
    S.Backup.csvCell('hello, "world"\nnext'),
    '"hello, ""world""\nnext"'
  );
  assert.equal(S.Backup.csvText([['a']]).charCodeAt(0), 0xfeff);
});
test('Daily CSV splits at 5 AM while session CSV retains the whole record', () => {
  reset();
  S.state.data.subjects = [subject];
  S.state.data.sessions = [
    record('csv', '2026-06-01T04:00:00', '2026-06-01T06:00:00'),
  ];
  S.invalidate();
  assert.equal(
    S.Backup.csvRows('daily', '2026-05-31', '2026-06-01')[1][1],
    3600
  );
  assert.equal(
    S.Backup.csvRows('daily', '2026-05-31', '2026-06-01')[2][1],
    3600
  );
  assert.equal(
    S.Backup.csvRows('sessions', '2026-06-01', '2026-06-01')[1][8],
    7200
  );
});
test('Failed save retains memory, preserves stored history and reports failure', async () => {
  reset();
  S.state.data.subjects = [subject];
  await S.Storage.commit('seed', () => {}, { undo: false });
  const previous = memory.get(S.Storage.K.data),
    savedAt = S.state.data.savedAt;
  failedWrites = true;
  const ok = await S.Storage.commit('modify', () =>
    S.state.data.sessions.push(
      record('new', '2026-06-01T04:00:00', '2026-06-01T06:00:00')
    )
  );
  failedWrites = false;
  assert.equal(ok, false);
  assert.equal(S.state.dirty, true);
  assert.equal(S.state.data.sessions.length, 1);
  assert.equal(memory.get(S.Storage.K.data), previous);
  assert.equal(S.state.data.savedAt, savedAt);
  assert.match(S.state.error, /could not be saved/);
});
test('Revision guard blocks stale writes without overwriting newer data', async () => {
  reset();
  S.state.data.subjects = [subject];
  await S.Storage.commit('seed', () => {}, { undo: false });
  const stored = JSON.parse(memory.get(S.Storage.K.data));
  stored.revision = 'another-tab';
  memory.set(S.Storage.K.data, JSON.stringify(stored));
  const ok = await S.Storage.commit(
    'stale',
    () => (S.state.data.subjects = [])
  );
  assert.equal(ok, false);
  assert.equal(S.state.data.subjects.length, 1);
  assert.equal(
    JSON.parse(memory.get(S.Storage.K.data)).revision,
    'another-tab'
  );
});
test('History checkpoint restores the next timer after an interrupted transition', () => {
  reset();
  const a = {
      id: 'next',
      type: 'break',
      subject: 'a',
      start: stamp('2026-06-01T12:00:00'),
      owner: 'old',
    },
    data = {
      ...S.emptyData(),
      revision: 'new',
      subjects: [subject],
      sessions: [
        record('finished', '2026-06-01T11:00:00', '2026-06-01T12:00:00'),
      ],
      checkpoint: { active: a },
    };
  memory.set(S.Storage.K.data, JSON.stringify(data));
  memory.set(
    S.Storage.K.active,
    JSON.stringify({
      revision: 'old',
      historyRevision: 'old',
      value: { ...a, id: 'finished' },
    })
  );
  S.Storage.load();
  assert.equal(S.state.active.id, 'next');
});
test('Targets preserve earlier daily achievement and apply weekly changes next Monday', () => {
  reset();
  S.Sessions.setTarget('', 3600, 18000, '2026-06-01');
  S.Sessions.setTarget('', 7200, 36000, '2026-06-03');
  assert.equal(S.Sessions.target('', '2026-06-02').daily, 3600);
  assert.equal(S.Sessions.target('', '2026-06-04').daily, 7200);
  assert.equal(S.Sessions.target('', '2026-06-07').weekly, 0);
  assert.equal(S.Sessions.target('', '2026-06-08').weekly, 36000);
});
test('Successful writes in one domain cannot hide unsaved preferences', async () => {
  reset();
  S.state.data.subjects = [subject];
  failedWrites = true;
  assert.equal(S.Storage.prefs({ theme: 'dark' }), false);
  failedWrites = false;
  await S.Storage.commit('history saved', () => {}, { undo: false });
  assert.equal(S.state.dirty, true);
  assert.equal(S.state.unsaved.settings, true);
  assert.equal(S.Storage.prefs({}), true);
  assert.equal(S.state.dirty, false);
});
test('Explicit validated replacement can recover corrupt stored JSON', async () => {
  reset();
  memory.set(S.Storage.K.data, '{corrupt');
  S.Storage.load();
  assert.equal(S.state.blocked, true);
  assert.equal(memory.get(S.Storage.K.data), '{corrupt');
  assert.equal(
    await S.Storage.commit(
      'recover',
      () => {
        S.state.data = { ...S.emptyData(), subjects: [subject] };
      },
      { undo: false, allowBlocked: true }
    ),
    true
  );
  assert.equal(S.state.blocked, false);
  assert.equal(JSON.parse(memory.get(S.Storage.K.data)).subjects[0].id, 'a');
});
test('Import rejects inconsistent duration and unsupported shortcut combinations', () => {
  assert.throws(() =>
    S.Sessions.normalize({
      subjects: [subject],
      sessions: [
        {
          ...record(
            'inconsistent',
            '2026-01-01T10:00:00',
            '2026-01-01T11:00:00'
          ),
          duration: 5,
        },
      ],
    })
  );
  assert.equal(
    S.Sessions.settings({ shortcuts: { end: 'Ctrl+l' } }).shortcuts.end,
    's'
  );
});
test('Page contexts persist independently, validate dates, and preserve legacy shortcuts', () => {
  reset(); S.state.settings = S.defaults();
  S.Filters.set('activity',{range:'custom',from:'2026-11-01',to:'2026-11-30',subjects:['a'],mode:'period'},false);
  S.Filters.set('patterns',{range:'90d',subjects:['b']},false);
  S.Filters.set('progress',{comparison:'monthly',anchor:'2026-10-12'},false);
  const restored=S.Sessions.settings(S.state.settings);
  assert.equal(restored.pageContexts.activity.from,'2026-11-01');
  assert.equal(restored.pageContexts.patterns.range,'90d');
  assert.equal(restored.pageContexts.progress.comparison,'monthly');
  assert.equal(S.Sessions.settings({shortcuts:{timeline:'t',insights:'i'}}).shortcuts.activity,'t');
  assert.equal(S.Filters.normalize({activity:{day:'2026-02-31'}}).activity.day,U.dayKey(Date.now()));
});
test('Overlaps count once before subject filters; records remain editable and unchanged', () => {
  reset(); S.state.data.subjects=[subject,{...subject,id:'b',group:'Other'}];
  S.state.data.sessions=[record('a','2026-01-01T10:00:00','2026-01-01T12:00:00'),{...record('b','2026-01-01T11:00:00','2026-01-01T13:00:00'),subject:'b'}];
  const original=JSON.stringify(S.state.data.sessions),t=S.Analytics.summarize('2026-01-01','2026-01-01');
  assert.equal(t.study,10800); assert.equal(S.Analytics.summarize('2026-01-01','2026-01-01',{subjects:['b']}).study,3600);
  assert.equal(S.Analytics.day('2026-01-01').length,2); assert.equal(JSON.stringify(S.state.data.sessions),original);
  assert.equal(S.Analytics.summarize('2026-01-01','2026-01-01',{subjects:['a'],group:'Other'}).study,0);
  assert.equal(S.Analytics.summarize('2026-01-01','2026-01-01',{none:true}).study,0);
});
test('Duration buckets have exclusive upper boundaries; median and weekday zero days are correct', () => {
  reset(); const durations=[899,900,1800,3600,5400,7200];
  S.state.data.sessions=durations.map((seconds,i)=>{const start=stamp('2026-01-05T06:00:00')+i*86400000;return {...record(String(i),'2026-01-01T10:00:00','2026-01-01T11:00:00'),start,end:start+seconds*1000,duration:seconds};});
  const t=S.Analytics.summarize('2026-01-05','2026-01-18');
  assert.deepEqual(Array.from(t.buckets),[1,1,1,1,1,1]); assert.equal(t.median,2700);
  assert.equal(t.hours[0][1],899/2); assert.equal(t.averageDay,durations.reduce((a,b)=>a+b)/14);
  assert.equal(t.averageActive,durations.reduce((a,b)=>a+b)/6);
});
test('Overlap priority survives 5 AM clipping and an active/saved duplicate is counted once', () => {
  reset();S.state.data.sessions=[record('z-overnight','2026-01-01T23:00:00','2026-01-02T06:00:00','break'),record('a-later','2026-01-02T05:00:00','2026-01-02T07:00:00')];
  const t=S.Analytics.summarize('2026-01-02','2026-01-02');assert.equal(t.break,3600);assert.equal(t.study,3600);
  reset();const r=record('same','2026-01-02T08:00:00','2026-01-02T09:00:00');S.state.data.sessions=[r];S.state.active={...r,end:undefined};
  const live=S.Analytics.summarize('2026-01-02','2026-01-02',{},true,stamp('2026-01-02T09:00:00'));assert.equal(live.study,3600);assert.equal(live.count,1);
});
test('Weekly comparisons clip both periods at equivalent elapsed timestamps', () => {
  reset(); const now=stamp('2026-12-09T14:00:00'),c={...S.Filters.defaults('progress'),anchor:'2026-12-09',comparison:'weekly',equivalent:true};
  const w=S.Comparisons.periods(c,now);
  assert.equal(w.current.start,stamp('2026-12-07T05:00:00'));assert.equal(w.current.end,now);
  assert.equal(w.previous.end,stamp('2026-12-02T14:00:00'));
  S.state.data.sessions=[record('prior','2026-12-02T13:00:00','2026-12-02T16:00:00')];
  assert.equal(S.Comparisons.summary(w.previous,{},now).study,3600);
  assert.equal(S.Comparisons.periods({...c,equivalent:false},now).previous.end,stamp('2026-12-07T05:00:00'));
});
test('Monthly comparison uses the shorter duration; custom windows and zero baselines are safe', () => {
  reset(); const w=S.Comparisons.periods({...S.Filters.defaults('progress'),anchor:'2026-03-31',comparison:'monthly'},stamp('2026-03-31T14:00:00'));
  assert.equal(w.current.end-w.current.start,w.previous.end-w.previous.start);assert.equal(w.clamped,true);
  const c=S.Comparisons.periods({...S.Filters.defaults('progress'),comparison:'custom',from:'2026-11-10',to:'2026-11-16'},stamp('2026-12-09T14:00:00'));
  assert.equal(c.previous.from,'2026-11-03'); assert.equal(c.previous.to,'2026-11-09');
  assert(!/Infinity|NaN/.test(S.Comparisons.difference(3600,0)));assert.equal(S.Comparisons.difference(70,60,'percent'),'+10.0 pp');
});
test('Goal rates exclude unconfigured and incomplete days, including clipped previous days', () => {
  reset(); S.state.data.targets=[{subject:'',effective:'2026-12-02',daily:3600,weekly:0}];
  const t=S.Analytics.summarize('2026-12-01','2026-12-03',{end:stamp('2026-12-03T14:00:00')});
  const g=S.Comparisons.goalSummary(t,'',stamp('2026-12-09T14:00:00'));
  assert.equal(g.days.length,2);assert.equal(g.completed.length,1); assert.equal(g.rate,0);
});
test('Typical first start averages after-midnight starts within the logical day', () => {
  reset();S.state.data.sessions=[record('late','2026-01-02T01:00:00','2026-01-02T02:00:00'),record('early','2026-01-02T23:00:00','2026-01-03T00:00:00')];
  const t=S.Analytics.summarize('2026-01-01','2026-01-02');assert.equal(t.first,19*3600);
});
test('CSV daily counts agree with overlap-adjusted summaries and session-type filters', () => {
  reset();S.state.data.sessions=[record('a','2026-01-02T08:00:00','2026-01-02T09:00:00'),record('b','2026-01-02T08:00:00','2026-01-02T09:00:00'),record('c','2026-01-02T09:00:00','2026-01-02T10:00:00','break')];
  const rows=S.Backup.csvRows('daily','2026-01-02','2026-01-02');assert.equal(rows[1][5],1);assert.equal(rows[1][1],3600);
  const breaks=S.Backup.csvRows('daily','2026-01-02','2026-01-02',[],{type:'break'});assert.equal(breaks[1][5],0);assert.equal(breaks[1][2],3600);
});
(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log('PASS', name);
    } catch (error) {
      failed++;
      console.error('FAIL', name, error);
    }
  }
  console.log(`${tests.length - failed}/${tests.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
})();
