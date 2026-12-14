(function (S) {
  'use strict';
  const U = S.U,
    st = S.state;
  const str = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
  const validTime = (n) =>
    Number.isFinite(n) && n >= 0 && new Date(n).getFullYear() <= 9998;
  function settings(input = {}) {
    const d = S.defaults();
    for (const key of Object.keys(d)) {
      if (typeof d[key] === 'boolean' && typeof input[key] === 'boolean')
        d[key] = input[key];
      else if (
        typeof d[key] === 'number' &&
        Number.isFinite(input[key]) &&
        input[key] >= 0
      )
        d[key] = input[key];
      else if (typeof d[key] === 'string' && typeof input[key] === 'string')
        d[key] = input[key];
    }
    // Older settings stored zero as the default for the in-app break reminder.
    if (d.breakReminder < 1) d.breakReminder = 60;
    for (const key of ['collapsed', 'insightSubjects', 'recentReasons'])
      if (Array.isArray(input[key]))
        d[key] = input[key].filter((x) => typeof x === 'string');
    if (Array.isArray(input.reasons))
      d.reasons = input.reasons
        .map((r) => ({
          id: str(r.id, U.uid()),
          label: str(r.label).trim(),
          archived: !!r.archived,
          distraction: r.distraction === true,
        }))
        .filter((r) => r.label);
    if (input.shortcuts && typeof input.shortcuts === 'object')
      for (const key of Object.keys(d.shortcuts))
        if (
          typeof input.shortcuts[key] === 'string' &&
          /^(?:[a-z0-9]|Space|Ctrl\+z)?$/.test(input.shortcuts[key])
        )
          d.shortcuts[key] = input.shortcuts[key];
    if (!['light', 'dark'].includes(d.theme)) d.theme = 'light';
    if (![1, 5, 15].includes(d.snap)) d.snap = 5;
    d.zoom = Math.min(4, Math.max(0.5, d.zoom));
    d.recoveryHours = Math.max(1, d.recoveryHours);
    for (const key of ['rangeStart', 'rangeEnd'])
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d[key]) || !validTime(U.dayStart(d[key])))
        d[key] = U.dayKey(Date.now());
    if (S.Filters) d.pageContexts = S.Filters.normalize(input.pageContexts);
    if (input.shortcuts) {
      if (!('activity' in input.shortcuts) && typeof input.shortcuts.timeline === 'string') d.shortcuts.activity = input.shortcuts.timeline;
      if (!('patterns' in input.shortcuts) && typeof input.shortcuts.insights === 'string') d.shortcuts.patterns = input.shortcuts.insights;
      if (!('progress' in input.shortcuts) && Object.entries(d.shortcuts).some(([k, v]) => k !== 'progress' && v === '4')) d.shortcuts.progress = '';
    }
    return d;
  }
  function fingerprint(r) {
    return JSON.stringify([
      r.type,
      r.subject,
      r.start,
      U.end(r),
      r.reason || '',
      r.topic || '',
      r.note || '',
    ]);
  }
  function normalize(input) {
    if (
      !input ||
      typeof input !== 'object' ||
      !Array.isArray(input.sessions) ||
      !Array.isArray(input.subjects)
    )
      throw Error('A backup must contain sessions and subjects arrays.');
    if (
      input.schemaVersion &&
      (!Number.isInteger(input.schemaVersion) || input.schemaVersion > S.SCHEMA)
    )
      throw Error('This backup uses an unsupported schema version.');
    const subjectIDs = new Set(),
      recordIDs = new Set();
    const subjects = input.subjects.map((r, i) => {
      if (!r || !str(r.id) || !str(r.name).trim() || subjectIDs.has(r.id))
        throw Error(`Invalid or duplicate subject at position ${i + 1}.`);
      subjectIDs.add(r.id);
      return {
        ...r,
        id: r.id,
        name: r.name,
        icon: str(r.icon, '◌'),
        color: /^#[\da-f]{6}$/i.test(r.color) ? r.color : '#777777',
        group: str(r.group),
        archived: !!r.archived,
        pinned: !!r.pinned,
        order: Number.isFinite(r.order) ? r.order : i,
      };
    });
    const sessions = input.sessions.map((r, i) => {
      if (!r || !['study', 'break'].includes(r.type) || !validTime(r.start))
        throw Error(`Invalid session ${i + 1}: type or start timestamp.`);
      const end = r.end ?? r.start + r.duration * 1000;
      if (
        !validTime(end) ||
        end < r.start ||
        (r.duration !== undefined &&
          (!Number.isFinite(r.duration) || r.duration < 0))
      )
        throw Error(`Invalid session ${i + 1}: end or duration.`);
      if (
        r.end !== undefined &&
        r.duration !== undefined &&
        Math.abs((end - r.start) / 1000 - r.duration) > 0.001
      )
        throw Error(
          `Session ${i + 1} has inconsistent end and duration fields.`
        );
      if (end - r.start > 100 * 366 * 86400000)
        throw Error(
          `Session ${i + 1} exceeds 100 years. Correct its timestamps before importing.`
        );
      const result = {
        ...r,
        subject: str(r.subject, 'unassigned'),
        start: r.start,
        end,
        duration: (end - r.start) / 1000,
        topic: str(r.topic),
        note: str(r.note),
        reason: str(r.reason),
      };
      result.id =
        str(r.id) ||
        str(r._key) ||
        `legacy-${U.hash(fingerprint(result))}-${U.hash(JSON.stringify([r.start, end, r.type, r.subject]))}`;
      if (recordIDs.has(result.id))
        throw Error(
          `Duplicate session ID in file: ${result.id}. No records were changed.`
        );
      recordIDs.add(result.id);
      if (!subjectIDs.has(result.subject)) {
        subjectIDs.add(result.subject);
        subjects.push({
          id: result.subject,
          name: `Recovered subject (${result.subject})`,
          icon: '◌',
          color: '#777777',
          group: 'Recovered',
          archived: true,
          order: subjects.length,
        });
      }
      delete result._key;
      return result;
    });
    const targets = Array.isArray(input.targets)
      ? input.targets.map((t) => {
          if (
            !t ||
            !/^\d{4}-\d{2}-\d{2}$/.test(t.effective) ||
            !validTime(U.dayStart(t.effective)) ||
            !Number.isFinite(t.daily) ||
            !Number.isFinite(t.weekly) ||
            t.daily < 0 ||
            t.weekly < 0
          )
            throw Error('Invalid target history.');
          const weeklyEffective = str(t.weeklyEffective, t.effective);
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(weeklyEffective) ||
            !validTime(U.dayStart(weeklyEffective))
          )
            throw Error('Invalid weekly target effective date.');
          return {
            subject: str(t.subject),
            effective: t.effective,
            weeklyEffective,
            daily: t.daily,
            weekly: t.weekly,
          };
        })
      : [];
    return {
      schemaVersion: 3,
      revision: str(input.revision),
      savedAt: validTime(input.savedAt) ? input.savedAt : 0,
      subjects,
      sessions: sessions.sort(
        (a, b) => a.start - b.start || a.id.localeCompare(b.id)
      ),
      groups: [
        ...new Set([
          ...(Array.isArray(input.groups)
            ? input.groups.filter((x) => typeof x === 'string')
            : []),
          ...subjects.map((s) => s.group).filter(Boolean),
        ]),
      ],
      targets,
      checkpoint: input.checkpoint,
    };
  }
  function normalizeActive(a, subjects) {
    if (
      !a ||
      !str(a.id) ||
      !['study', 'break'].includes(a.type) ||
      !validTime(a.start) ||
      !subjects.some((s) => s.id === a.subject)
    )
      throw Error('Invalid active session in backup.');
    return {
      ...a,
      topic: str(a.topic),
      note: str(a.note),
      reason: str(a.reason, 'Other'),
      target: Number.isFinite(a.target) && a.target >= 0 ? a.target : 0,
    };
  }
  // Sweep line reports overlaps without a quadratic scan. Exact timestamps are retained.
  function conflicts(records) {
    const sorted = [...records].sort(
        (a, b) => a.start - b.start || U.end(b) - U.end(a)
      ),
      result = [];
    let furthest = null;
    for (const r of sorted) {
      if (furthest && r.start < U.end(furthest) && U.end(r) > r.start)
        result.push({
          a: furthest.id,
          b: r.id,
          start: r.start,
          end: Math.min(U.end(r), U.end(furthest)),
        });
      if (!furthest || U.end(r) > U.end(furthest)) furthest = r;
    }
    return result;
  }
  function validate(records, remove = []) {
    const excluded = new Set(remove),
      others = st.data.sessions.filter((r) => !excluded.has(r.id));
    if (st.active) others.push({ ...st.active, end: Infinity });
    const ids = new Set(others.map((r) => r.id));
    for (const r of records) {
      if (!validTime(r.start) || !validTime(r.end) || r.end <= r.start)
        throw Error(
          'End must be after start. Use both dates for an overnight session.'
        );
      if (r.end > Date.now() + 1000)
        throw Error('Historical sessions cannot end in the future.');
      if (!st.data.subjects.some((s) => s.id === r.subject))
        throw Error('Choose a subject.');
      if (ids.has(r.id)) throw Error('A session with this ID already exists.');
      ids.add(r.id);
      const conflict = others.find(
        (x) => U.overlap(r.start, r.end, x.start, U.end(x)) > 0
      );
      if (conflict)
        throw Error(
          `Overlaps ${conflict.type === 'study' ? S.subject(conflict.subject).name : 'a break'} starting ${new Date(conflict.start).toLocaleString()}. Adjust the times first.`
        );
      others.push(r);
    }
  }
  function change(label, remove, records) {
    return S.Storage.commit(label, () => {
      validate(records, remove);
      const excluded = new Set(remove);
      st.data.sessions = st.data.sessions
        .filter((r) => !excluded.has(r.id))
        .concat(
          records.map((r) => ({
            ...r,
            duration: (r.end - r.start) / 1000,
            updatedAt: Date.now(),
          }))
        )
        .sort((a, b) => a.start - b.start);
    });
  }
  function save(r) {
    return change(
      'Session saved',
      st.data.sessions.some((x) => x.id === r.id) ? [r.id] : [],
      [r]
    );
  }
  function split(id, at) {
    const r = st.data.sessions.find((x) => x.id === id);
    if (!r || at <= r.start || at >= r.end)
      throw Error('Choose a split time inside the session.');
    return change(
      'Session split',
      [id],
      [
        { ...r, end: at },
        { ...r, id: U.uid(), start: at },
      ]
    );
  }
  function insertBreak(id, start, end, reason) {
    const r = st.data.sessions.find((x) => x.id === id);
    if (
      !r ||
      r.type !== 'study' ||
      start < r.start ||
      end > r.end ||
      start >= end
    )
      throw Error('The break must fit inside the study session.');
    const parts = [];
    if (start > r.start) parts.push({ ...r, end: start });
    parts.push({
      ...r,
      id: parts.length ? U.uid() : r.id,
      type: 'break',
      start,
      end,
      reason,
    });
    if (end < r.end) parts.push({ ...r, id: U.uid(), start: end });
    return change('Break inserted', [id], parts);
  }
  function merge(id) {
    const r = st.data.sessions.find((x) => x.id === id),
      next = st.data.sessions.find(
        (x) =>
          x.id !== id &&
          x.start === r.end &&
          x.subject === r.subject &&
          x.type === r.type &&
          (r.type !== 'break' || x.reason === r.reason)
      );
    if (!next)
      throw Error(
        'No immediately adjacent session of the same subject and type. Times must touch exactly; break reasons must match.'
      );
    return change(
      'Sessions merged',
      [id, next.id],
      [
        {
          ...r,
          end: next.end,
          topic: [...new Set([r.topic, next.topic].filter(Boolean))].join(
            ' / '
          ),
          note: [...new Set([r.note, next.note].filter(Boolean))].join('\n'),
        },
      ]
    );
  }
  function undo() {
    const entry = st.undo.at(-1);
    if (!entry) return S.UI.toast('Nothing to undo.');
    return S.Storage.commit(
      `Undid: ${entry.label}`,
      () => {
        if (
          st.active &&
          entry.data.sessions.some(
            (r) => U.overlap(r.start, r.end, st.active.start, Infinity) > 0
          )
        )
          throw Error('Undo would overlap the active timer. End it first.');
        if (
          st.active &&
          !entry.data.subjects.some((s) => s.id === st.active.subject)
        )
          throw Error('Undo would remove the active subject.');
        st.data = entry.data;
        st.undo.pop();
      },
      { undo: false }
    );
  }
  function target(subject, key) {
    const all = st.data.targets.filter((t) => t.subject === (subject || '')),
      eligible = all
        .filter((t) => t.effective <= key)
        .sort((a, b) => a.effective.localeCompare(b.effective)),
      weekly = all
        .filter((t) => (t.weeklyEffective || t.effective) <= U.weekStart(key))
        .sort((a, b) => a.effective.localeCompare(b.effective));
    return {
      daily: eligible.at(-1)?.daily || 0,
      weekly: weekly.at(-1)?.weekly || 0,
    };
  }
  function setTarget(subject, daily, weekly, key = U.dayKey(Date.now())) {
    st.data.targets = st.data.targets.filter(
      (t) => !(t.subject === subject && t.effective === key)
    );
    st.data.targets.push({
      subject,
      effective: key,
      weeklyEffective: U.addDays(U.weekStart(key), 7),
      daily,
      weekly,
    });
  }
  S.Sessions = {
    normalize,
    normalizeActive,
    settings,
    fingerprint,
    conflicts,
    validate,
    change,
    save,
    split,
    insertBreak,
    merge,
    undo,
    target,
    setTarget,
  };
})(window.ST);
