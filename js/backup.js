/* Portable JSON/CSV and optional user-selected file backups. No network access. */
(function (S) {
  'use strict';
  const U = S.U,
    st = S.state;
  let pending = null,
    handle = null,
    expectedText = null,
    backupTimer,
    writing = false,
    queued = false,
    status = 'Not linked',
    dbPromise;
  function payload() {
    return {
      schemaVersion: S.SCHEMA,
      appVersion: S.VERSION,
      createdAt: new Date().toISOString(),
      data: { ...st.data, checkpoint: undefined },
      settings: st.settings,
      active: st.active,
    };
  }
  function download(text, filename, type) {
    const url = URL.createObjectURL(new Blob([text], { type })),
      a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function exported() {
    S.Storage.prefs({ lastBackup: Date.now(), backupDismissed: 0 });
    S.App?.alerts();
  }
  function exportJSON(recovery = false) {
    if (recovery) {
      const raw = {};
      for (const key of Object.values(S.Storage.K)) {
        try {
          raw[key] = localStorage.getItem(key);
        } catch {}
      }
      download(
        JSON.stringify({ raw, memory: payload() }, null, 2),
        `study-timer-recovery-${U.dateKey(Date.now())}.json`,
        'application/json'
      );
      return;
    }
    download(
      JSON.stringify(payload(), null, 2),
      `study-timer-backup-${U.dateKey(Date.now())}.json`,
      'application/json'
    );
    // Browser download completion cannot be observed. Do not claim a successful backup yet.
    S.Storage.prefs({ lastExportRequested: Date.now() });
    S.UI.toast(
      'JSON download requested. Check Downloads, then confirm it in Backup settings.'
    );
  }
  function parse(text) {
    const input = JSON.parse(text),
      source = input.data || input,
      data = S.Sessions.normalize(source);
    if (input.schemaVersion > S.SCHEMA)
      throw Error('Unsupported backup schema.');
    const active = input.active
      ? S.Sessions.normalizeActive(input.active, data.subjects)
      : null;
    return {
      data,
      settings: input.settings ? S.Sessions.settings(input.settings) : null,
      active,
      schema: input.schemaVersion || source.schemaVersion || 'legacy v2',
    };
  }
  function preview(text) {
    try {
      pending = parse(text);
    } catch (error) {
      S.UI.toast(`Import rejected. ${error.message}`);
      return false;
    }
    const { dialog, e, button } = S.UI,
      records = pending.data.sessions,
      ids = new Map(st.data.sessions.map((r) => [r.id, r])),
      fingerprints = new Set(st.data.sessions.map(S.Sessions.fingerprint));
    const duplicates = records.filter(
        (r) => ids.has(r.id) || fingerprints.has(S.Sessions.fingerprint(r))
      ).length,
      conflicts = records.filter(
        (r) =>
          ids.has(r.id) &&
          S.Sessions.fingerprint(ids.get(r.id)) !== S.Sessions.fingerprint(r)
      ).length,
      metadata = pending.data.subjects.filter((s) => {
        const old = st.data.subjects.find((x) => x.id === s.id);
        return old && JSON.stringify(old) !== JSON.stringify(s);
      }).length,
      overlaps = S.Sessions.conflicts([
        ...st.data.sessions,
        ...records.filter(
          (r) => !ids.has(r.id) && !fingerprints.has(S.Sessions.fingerprint(r))
        ),
      ]),
      ownOverlaps = S.Sessions.conflicts(records),
      sum = (type) =>
        records
          .filter((r) => r.type === type)
          .reduce((a, r) => a + r.duration, 0);
    pending.overlaps = overlaps;
    pending.duplicates = duplicates;
    const dates = records.length
      ? `${U.dayKey(records[0].start)} – ${U.dayKey(Math.max(...records.map((r) => r.end)))}`
      : 'No sessions';
    dialog(
      'Preview JSON import',
      `<div class="notice">Nothing has been changed. Review this file before importing.</div><div class="metric-details" style="grid-template-columns:repeat(3,1fr)"><div><small>Study records</small><strong>${records.filter((r) => r.type === 'study').length}</strong></div><div><small>Break records</small><strong>${records.filter((r) => r.type === 'break').length}</strong></div><div><small>Subjects</small><strong>${pending.data.subjects.length}</strong></div></div><p class="help">Schema: ${e(pending.schema)} · ${dates}<br>Study: ${U.duration(sum('study'))} (${sum('study')} seconds) · Breaks: ${U.duration(sum('break'))} (${sum('break')} seconds)<br>Existing: ${st.data.sessions.length} records · Potential duplicates: ${duplicates}<br>Edited-ID conflicts: ${conflicts} · Subject metadata differences: ${metadata}<br>Overlapping pairs after merge: ${overlaps.length} · Within imported file: ${ownOverlaps.length}</p>${
        overlaps.length || ownOverlaps.length
          ? `<details><summary>Review overlapping records</summary><p class="help">Preserving overlaps keeps every record, but totals may double-count their shared time until you correct them in Timeline.</p>${(overlaps.length
              ? overlaps
              : ownOverlaps
            )
              .slice(0, 20)
              .map(
                (c) =>
                  `<p class="help wrap-text">${e(c.a)} ↔ ${e(c.b)} · ${new Date(c.start).toLocaleString()} · ${U.duration((c.end - c.start) / 1000)}</p>`
              )
              .join(
                ''
              )}<p class="help">Showing up to 20 pairs. Use Timeline to adjust or delete unwanted entries after import.</p></details>`
          : ''
      }<div class="stack" style="margin-top:20px"><label>Import mode<select name="mode"><option value="merge">Merge with existing data</option><option value="replace">Replace existing data</option></select></label><label>Conflicting edited records and subject metadata<select name="conflicts"><option value="existing">Keep existing values</option><option value="imported">Use imported values</option></select></label><label>Imported overlaps<select name="overlaps"><option value="preserve">Keep all and review in Timeline</option><option value="skip">Skip incoming entries that overlap retained entries</option></select></label><label class="check"><input type="checkbox" name="settings" ${pending.settings ? 'checked' : ''} ${pending.settings ? '' : 'disabled'}> Import preferences and break reasons</label>${pending.active ? `<label class="check"><input type="checkbox" name="active"> Restore active ${e(pending.active.type)} session (${U.duration((Date.now() - pending.active.start) / 1000)} elapsed)</label>` : ''}<label class="check"><input type="checkbox" name="replace-confirm"> I understand Replace removes the current dataset; a pre-import JSON download will be requested first.</label></div>`,
      async (f) => {
        const recovering = st.blocked,
          mode = f.get('mode');
        if (mode === 'replace' && !f.has('replace-confirm'))
          throw Error(
            'Confirm replacement using the checkbox, or choose Merge.'
          );
        if (mode === 'replace' && st.active)
          throw Error('End or discard the active timer before replacing data.');
        if (f.has('active') && st.active)
          throw Error(
            'End the current timer before restoring another active session.'
          );
        const plan = merge(
          pending,
          mode,
          f.get('conflicts'),
          f.get('overlaps')
        );
        if (
          st.active &&
          plan.data.sessions.some((r) => r.end > st.active.start)
        )
          throw Error(
            'Incoming records overlap the running timer. End it before importing.'
          );
        let active = f.has('active') ? pending.active : st.active;
        if (active && plan.data.sessions.some((r) => r.id === active.id))
          active = null;
        if (active && plan.data.sessions.some((r) => r.end > active.start))
          throw Error(
            'The imported active session overlaps history. Import without restoring it, then correct the records.'
          );
        if (mode === 'replace') {
          if (st.blocked) exportJSON(true);
          else
            download(
              JSON.stringify(payload(), null, 2),
              `study-timer-before-import-${Date.now()}.json`,
              'application/json'
            );
        }
        const ok = await S.Storage.commit(
          `Imported ${plan.data.sessions.length} total records; skipped ${plan.skipped} incoming records`,
          () => {
            st.data = plan.data;
            st.active = active
              ? { ...active, owner: S.Storage.instance }
              : null;
            st.undo = [];
          },
          { undo: false, allowBlocked: mode === 'replace' }
        );
        if (ok) {
          if (f.has('settings') && pending.settings)
            S.Storage.prefs(
              { ...pending.settings, lastBackup: st.settings.lastBackup },
              { replace: mode === 'replace' }
            );
          else if (recovering) S.Storage.prefs(st.settings, { replace: true });
          S.UI.close();
          S.App.render();
          if (st.active) S.Timer.recovery();
        }
      },
      {
        save: 'Import data',
        wide: true,
        footer: button('Export current JSON', 'export-json'),
      }
    );
    return true;
  }
  function merge(imported, mode, policy, overlapPolicy) {
    const base = mode === 'replace' ? S.emptyData() : U.clone(st.data),
      map = new Map(base.sessions.map((r) => [r.id, r])),
      fingerprints = new Set(base.sessions.map(S.Sessions.fingerprint));
    let skipped = 0;
    for (const r of imported.data.sessions) {
      const current = map.get(r.id);
      if (current) {
        if (policy === 'imported' || mode === 'replace') map.set(r.id, r);
        else skipped++;
      } else if (fingerprints.has(S.Sessions.fingerprint(r))) skipped++;
      else {
        map.set(r.id, r);
        fingerprints.add(S.Sessions.fingerprint(r));
      }
    }
    let records = [...map.values()];
    if (overlapPolicy === 'skip') {
      const importedIDs = new Set(imported.data.sessions.map((r) => r.id)),
        protectedIDs = new Set(
          mode === 'merge' ? st.data.sessions.map((r) => r.id) : []
        ),
        retained = records
          .filter((r) => protectedIDs.has(r.id))
          .sort((a, b) => a.start - b.start),
        incoming = records
          .filter((r) => importedIDs.has(r.id) && !protectedIDs.has(r.id))
          .sort((a, b) => a.start - b.start);
      for (const r of incoming) {
        if (retained.some((x) => U.overlap(r.start, r.end, x.start, x.end) > 0))
          skipped++;
        else retained.push(r);
      }
      records = retained;
    }
    const subjects = new Map(base.subjects.map((s) => [s.id, s]));
    for (const sub of imported.data.subjects)
      if (!subjects.has(sub.id) || policy === 'imported' || mode === 'replace')
        subjects.set(sub.id, sub);
    const targets = new Map(
      base.targets.map((t) => [t.subject + '|' + t.effective, t])
    );
    for (const t of imported.data.targets)
      if (
        !targets.has(t.subject + '|' + t.effective) ||
        policy === 'imported' ||
        mode === 'replace'
      )
        targets.set(t.subject + '|' + t.effective, t);
    const data = {
      ...base,
      sessions: records.sort((a, b) => a.start - b.start),
      subjects: [...subjects.values()],
      groups: [...new Set([...base.groups, ...imported.data.groups])],
      targets: [...targets.values()],
    };
    return { data, skipped };
  }
  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))
      text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  const csvText = (rows) =>
    '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  function csvRows(kind, from, to, subjects = [], extraFilter = {}) {
    const f = { subjects, ...extraFilter },
      start = U.dayStart(from),
      end = U.dayStart(U.addDays(to, 1)),
      t = S.Analytics.summarize(from, to, f);
    if (kind === 'daily')
      return [
        [
          'Study date',
          'Study seconds',
          'Break seconds',
          'Study minutes',
          'Break minutes',
          'Session count',
          'Focus ratio (%)',
          'Daily target seconds',
        ],
        ...t.daily.map((d) => [
          d.key,
          d.study,
          d.break,
          d.study / 60,
          d.break / 60,
          d.count,
          U.percent(d.study, d.study + d.break),
          d.target,
        ]),
      ];
    if (kind === 'subject')
      return [
        [
          'Subject',
          'Group',
          'Study seconds',
          'Study minutes',
          'Sessions',
          'Average seconds',
          'Share (%)',
        ],
        ...t.subjects.map((r) => [
          S.subject(r.id).name,
          S.subject(r.id).group,
          r.seconds,
          r.seconds / 60,
          r.count,
          r.average,
          U.percent(r.seconds, t.study),
        ]),
      ];
    if (kind === 'break')
      return [
        [
          'Break reason',
          'Duration seconds',
          'Duration minutes',
          'Occurrences',
          'Average seconds',
          'Share (%)',
        ],
        ...t.reasons.map((r) => [
          r.label,
          r.seconds,
          r.seconds / 60,
          r.count,
          r.average,
          U.percent(r.seconds, t.break),
        ]),
      ];
    return [
      [
        'Session ID',
        'Logical study date',
        'Subject',
        'Subject group',
        'Session type',
        'Topic',
        'Start date and time (local)',
        'End date and time (local)',
        'Duration seconds',
        'Duration minutes',
        'Break reason',
        'Session note',
      ],
      ...st.data.sessions
        .filter(
          (r) =>
            r.start < end &&
            r.end > start &&
            S.Analytics.matches(r, f)
        )
        .map((r) => [
          r.id,
          U.dayKey(r.start),
          S.subject(r.subject).name,
          S.subject(r.subject).group,
          r.type,
          r.topic,
          U.localInput(r.start).replace('T', ' '),
          U.localInput(r.end).replace('T', ' '),
          r.duration,
          r.duration / 60,
          r.type === 'break' ? r.reason : '',
          r.note,
        ]),
    ];
  }
  function csvDialog() {
    const { dialog, field, e, options } = S.UI,
      { from, to } = S.Filters ? S.Filters.selectedRange() : S.Analytics.range(),
      context = S.Filters && st.page !== 'overview' ? S.Filters.get(st.page) : { subjects: [], group: '', type: '', none: false };
    dialog(
      'Export CSV',
      `<div class="stack"><label>Export<select name="kind">${options(
        [
          ['sessions', 'Session history'],
          ['daily', 'Daily summary'],
          ['subject', 'Subject summary'],
          ['break', 'Break summary'],
        ],
        'sessions'
      )}</select></label><label>Range<select name="scope"><option value="range">Selected page dates below</option><option value="all">Complete history</option></select></label><div class="form-grid">${field('From', 'from', from, 'date', 'required')}${field('Through', 'to', to, 'date', 'required')}</div><label>Subject scope<select name="subjectScope">${options([['page','Use current page subjects & group'],['choose','Choose subjects below'],['all','All subjects']], 'page')}</select></label><label>Subjects (for Choose subjects; none = all)<select name="subjects" multiple size="4">${st.data.subjects.map((s) => `<option value="${e(s.id)}" ${context.subjects.includes(s.id) ? 'selected' : ''}>${e(s.name)}${s.archived?' (archived)':''}</option>`).join('')}</select></label><label>Session type<select name="type">${options([['','All types'],['study','Study'],['break','Break']],st.page==='activity'?context.type:'')}</select></label><p class="help">Defaults to this page's dates and subject/group filters. Progress exports the selected calendar dates, not an elapsed comparison cutoff. Session exports retain original records, including sessions crossing 5 AM. Daily summaries distribute time across logical days. Active timers are included in JSON backups, but not CSV history.</p></div>`,
      (f) => {
        let first = f.get('from'),
          last = f.get('to');
        if (f.get('scope') === 'all') {
          first = st.data.sessions.length
            ? U.dayKey(st.data.sessions[0].start)
            : U.dayKey(Date.now());
          last = st.data.sessions.length
            ? U.dayKey(Math.max(...st.data.sessions.map((r) => r.end)))
            : first;
        }
        if (first > last) throw Error('Start date must be before end date.');
        download(
          csvText(csvRows(f.get('kind'), first, last, f.get('subjectScope') === 'page' ? context.subjects : f.get('subjectScope') === 'choose' ? f.getAll('subjects') : [], { group:f.get('subjectScope') === 'page' ? context.group : '', none:f.get('subjectScope') === 'page' && context.none, type:f.get('type') })),
          `study-timer-${f.get('kind')}-${first}-${last}.csv`,
          'text/csv;charset=utf-8'
        );
        S.UI.close();
      },
      { save: 'Download CSV' }
    );
  }
  function db() {
    if (!dbPromise)
      dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB)
          return reject(Error('Handle storage unavailable.'));
        const request = indexedDB.open('study-timer-backup-handle', 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore('files');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    return dbPromise;
  }
  async function handleStore(value) {
    const database = await db();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(
          'files',
          value === undefined ? 'readonly' : 'readwrite'
        ),
        store = tx.objectStore('files'),
        request =
          value === undefined
            ? store.get('backup')
            : value === null
              ? store.delete('backup')
              : store.put(value, 'backup');
      let result;
      request.onsuccess = () => (result = request.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function connect(create = false) {
    if (writing) {
      S.UI.toast(
        'Wait for the current backup write to finish before linking another file.'
      );
      return;
    }
    if (!window.showOpenFilePicker || !window.showSaveFilePicker) {
      S.UI.toast(
        'Linked files are unavailable in this context. Use manual JSON export.'
      );
      return;
    }
    try {
      const candidate = create
        ? await showSaveFilePicker({
            suggestedName: 'study-data.json',
            types: [
              {
                description: 'Study Timer JSON',
                accept: { 'application/json': ['.json'] },
              },
            ],
          })
        : (
            await showOpenFilePicker({
              multiple: false,
              types: [
                {
                  description: 'Study Timer JSON',
                  accept: { 'application/json': ['.json'] },
                },
              ],
            })
          )[0];
      const text = await (await candidate.getFile()).text();
      let existing = null;
      if (text.trim()) existing = parse(text);
      const activate = async () => {
        handle = candidate;
        expectedText = text;
        status = 'Linked · permission required';
        try {
          await handleStore({
            handle,
            signature: U.hash(text),
            length: text.length,
          });
        } catch {
          status = 'Linked for this visit only';
        }
        S.UI.close();
        await backupNow();
      };
      if (existing) {
        S.UI.dialog(
          'Link an existing backup',
          `<p><strong>${S.UI.e(candidate.name)}</strong> contains ${existing.data.sessions.length} sessions and ${existing.data.subjects.length} subjects. This app contains ${st.data.sessions.length} sessions.</p><p class="help">Link & replace authorizes future automatic updates to this file with the current app data. Restore first if the file has the history you want to keep. A copy of its existing contents will be downloaded before the first overwrite.</p><div class="row" style="margin-top:16px">${S.UI.button('Preview restore from this file', 'restore-candidate')}</div>`,
          async () => {
            if (existing.data.sessions.length && !st.data.sessions.length)
              throw Error(
                'An empty history cannot overwrite a populated backup. Restore first.'
              );
            download(
              text,
              `study-timer-before-link-${Date.now()}.json`,
              'application/json'
            );
            await activate();
          },
          { save: 'Link & replace backup' }
        );
        pendingCandidateText = text;
      } else await activate();
    } catch (error) {
      if (error.name !== 'AbortError') {
        status = `Could not link: ${error.message}`;
        S.UI.toast(status);
      }
    }
  }
  let pendingCandidateText = '';
  function schedule() {
    if (!handle) return;
    clearTimeout(backupTimer);
    backupTimer = setTimeout(() => flush(), 1200);
  }
  async function flush() {
    queued = true;
    if (writing) return;
    writing = true;
    const work = async () => {
      while (queued) {
        queued = false;
        if (!handle || st.dirty || st.blocked) {
          status = 'Backup paused: resolve unsaved data first';
          break;
        }
        if (
          (S.Storage.read(S.Storage.K.data)?.revision || '') !== st.revision ||
          (S.Storage.read(S.Storage.K.active)?.revision || '') !==
            st.activeRevision
        ) {
          status =
            'Backup paused: another tab has newer data. Reload before backing up.';
          break;
        }
        if (
          (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted'
        ) {
          status = 'Permission required · click Backup now';
          break;
        }
        const file = await handle.getFile(),
          current = await file.text();
        if (expectedText === null || current !== expectedText) {
          status =
            'File changed outside this app. Relink and review before overwriting.';
          break;
        }
        if (
          current.trim() &&
          parse(current).data.sessions.length &&
          !st.data.sessions.length
        ) {
          status =
            'Backup paused: empty history cannot overwrite a populated backup.';
          break;
        }
        const text = JSON.stringify(payload(), null, 2),
          writable = await handle.createWritable();
        try {
          await writable.write(text);
          await writable.close();
        } catch (error) {
          try {
            await writable.abort();
          } catch {}
          throw error;
        }
        expectedText = text;
        status = 'Linked · last write succeeded';
        // Persist backup status without recursively queuing another backup.
        const savedHandle = handle;
        handle = null;
        exported();
        handle = savedHandle;
        try {
          await handleStore({
            handle,
            signature: U.hash(text),
            length: text.length,
          });
        } catch {
          status += ' · reconnect after reopening';
        }
      }
    };
    try {
      if (navigator.locks?.request)
        await navigator.locks.request('study-timer-v3-backup', work);
      else await work();
    } catch (error) {
      status = `Backup failed: ${error.message}`;
      S.UI.toast(status);
    } finally {
      writing = false;
      S.App?.alerts();
    }
  }
  async function backupNow() {
    if (!handle) return exportJSON();
    try {
      if (
        (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted' &&
        (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted'
      ) {
        status = 'Backup permission was not granted';
        S.UI.toast(status);
        return;
      }
      await flush();
      S.UI.toast(status);
    } catch (error) {
      status = `Backup failed: ${error.message}`;
      S.UI.toast(status);
    }
  }
  async function restore() {
    if (!handle) {
      document.getElementById('import-file').click();
      return;
    }
    try {
      if (
        (await handle.queryPermission({ mode: 'read' })) !== 'granted' &&
        (await handle.requestPermission({ mode: 'read' })) !== 'granted'
      )
        throw Error('Read permission denied.');
      preview(await (await handle.getFile()).text());
    } catch (error) {
      S.UI.toast(error.message);
    }
  }
  async function disconnect() {
    clearTimeout(backupTimer);
    if (writing) {
      S.UI.toast('Wait for the current backup write to finish.');
      return;
    }
    handle = null;
    expectedText = null;
    status = 'Not linked';
    try {
      await handleStore(null);
    } catch {}
    S.Settings.open('backup');
  }
  async function init() {
    try {
      const saved = await handleStore();
      if (saved?.handle) {
        handle = saved.handle;
        if (
          (await handle.queryPermission({ mode: 'readwrite' })) === 'granted'
        ) {
          const text = await (await handle.getFile()).text();
          if (
            U.hash(text) === saved.signature &&
            text.length === saved.length
          ) {
            expectedText = text;
            status = 'Linked · permission granted';
          } else status = 'File changed since last visit. Relink to review.';
        } else status = 'Linked · permission required';
      }
    } catch {
      status = 'Not linked · file handle persistence unavailable';
    }
  }
  function reminder() {
    const { button } = S.UI,
      days = st.settings.backupDays;
    if (
      !days ||
      Date.now() -
        Math.max(st.settings.lastBackup, st.settings.backupDismissed) <
        days * 86400000
    )
      return '';
    return `<div class="backup-reminder"><span class="grow">${st.settings.lastBackup ? `Last backup / export was ${Math.floor((Date.now() - st.settings.lastBackup) / 86400000)} days ago.` : 'Keep a copy of your study history. Create your first JSON backup.'}</span>${button('Back up now', 'backup-now', '', 'small ghost')}${button('Dismiss', 'dismiss-backup', '', 'small ghost')}</div>`;
  }
  function confirmDownload() {
    S.UI.dialog(
      'Confirm downloaded backup',
      '<p>Check that the JSON file exists in your Downloads folder and has finished saving before confirming.</p>',
      () => {
        exported();
        S.UI.close();
        S.App.render();
        S.UI.toast('Backup confirmed.');
      },
      { save: 'I checked the saved file' }
    );
  }
  S.Backup = {
    payload,
    download,
    exportJSON,
    parse,
    preview,
    merge,
    csvCell,
    csvText,
    csvRows,
    csvDialog,
    connect,
    schedule,
    backupNow,
    restore,
    disconnect,
    init,
    reminder,
    confirmDownload,
    status: () => ({
      name: handle?.name || '',
      status,
      supported: !!window.showOpenFilePicker,
    }),
    restoreCandidate: () => preview(pendingCandidateText),
  };
})(window.ST);
