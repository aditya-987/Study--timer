(function (S) {
  'use strict';
  const st = S.state,
    U = S.U;
  const sections = [
    ['appearance', 'Appearance'],
    ['targets', 'Study targets'],
    ['timer', 'Timer & recovery'],
    ['timeline', 'Timeline'],
    ['reasons', 'Break reasons'],
    ['shortcuts', 'Keyboard shortcuts'],
    ['data', 'Data & storage'],
    ['backup', 'Backup'],
    ['about', 'About'],
  ];
  function check(label, key, help = '') {
    return `<div class="settings-row"><div><strong>${label}</strong>${help ? `<p>${help}</p>` : ''}</div><input aria-label="${label}" type="checkbox" name="${key}" ${st.settings[key] ? 'checked' : ''}></div>`;
  }
  function number(label, key, help = '', max = 10080) {
    return `<div class="settings-row"><div><strong>${label}</strong>${help ? `<p>${help}</p>` : ''}</div><input aria-label="${label}" type="number" name="${key}" value="${st.settings[key]}" min="0" max="${max}"></div>`;
  }
  function content(section) {
    const { button, options, field, e, progress } = S.UI;
    if (section === 'appearance')
      return `<label>Theme<select name="theme">${options(
        [
          ['light', 'Warm light'],
          ['dark', 'Warm dark'],
        ],
        st.settings.theme
      )}</select></label>${check('Show mini timer', 'mini', 'A compact timer while you browse other pages.')}${check('Timer in Chrome tab title', 'tabTitle', 'Background title refresh may be throttled; elapsed time remains timestamp-based.')}`;
    if (section === 'targets') {
      const t = S.Sessions.target('', U.dayKey(Date.now()));
      t.weekly =
        st.data.targets
          .filter((x) => !x.subject)
          .sort((a, b) => a.effective.localeCompare(b.effective))
          .at(-1)?.weekly ?? t.weekly;
      return `<div class="stack">${field('Daily target · hours (0 = off)', 'daily', t.daily / 3600, 'number', 'min="0" max="24" step="0.25"')}${field('Weekly target · hours (0 = off)', 'weekly', t.weekly / 3600, 'number', 'min="0" max="168" step="0.25"')}<p class="help">Daily changes apply from today. Weekly changes apply from next Monday, so the current week keeps its original target. Historical targets are retained. Set subject targets using Edit subject.</p>${button('Manage subject targets', 'manage-subjects')}</div>`;
    }
    if (section === 'timer') {
      const notification = S.TimerNotification
        ? check(
            'Show elapsed time in notifications',
            'timerNotification',
            'Updates silently every minute during study and breaks. Updates may pause when Chrome suspends the app.'
          )
        : '';
      const breakOptions = [
        check('Break reminders', 'breakAlerts', 'Get a reminder during each break. Allow Chrome notifications for alerts outside the app.'),
        number('Remind after · minutes', 'breakReminder', 'Enter at least 1 minute.'),
        check('Repeat during the break', 'repeatBreakAlerts', 'Repeat at the same interval. Leave off for one reminder per break.'),
      ].join('');
      return `${notification}${check('Session target reminders', 'sessionReminders', 'A reminder when your stopwatch reaches its optional target.')}${breakOptions}${number('Long study reminder · minutes', 'longReminder', '0 disables the reminder. Timers never pause automatically.')}${check('Notification sounds', 'sound', 'A quiet tone generated locally. Chrome may require a click before audio can play.')}${number('Review recovered sessions after · hours', 'recoveryHours', 'Longer sessions open a recovery editor. Short sessions resume from their timestamps.', 8760)}<p class="help" style="margin-top:16px">Refresh and browser closure do not stop time accumulation. Your machine may sleep or hibernate; elapsed time is calculated as current timestamp minus start timestamp.</p>${st.active ? button('Review active session', 'recover', '', 'small') : ''}`;
    }
    if (section === 'timeline')
      return `<div class="stack"><label>Activity day display<select name="activityDetail">${options(
        [
          ['editor', 'Visual timeline editor'],
          ['list', 'Compact session list'],
        ],
        S.Filters.get('activity').detail
      )}</select></label><label>Time snapping<select name="snap">${options(
        [
          [1, '1 minute'],
          [5, '5 minutes'],
          [15, '15 minutes'],
        ],
        st.settings.snap
      )}</select></label><label>Zoom<select name="zoom">${options(
        [
          [0.5, '0.5×'],
          [1, '1×'],
          [1.5, '1.5×'],
          [2, '2×'],
          [3, '3×'],
          [4, '4×'],
        ],
        st.settings.zoom
      )}</select></label>${check('Show untracked gaps', 'gaps', 'Gaps are never counted as breaks.')}</div>`;
    if (section === 'reasons')
      return `<p class="help">Edit labels here and save. Historical break labels stay unchanged. Save label edits before reordering or archiving.</p>${st.settings.reasons.map((r, i) => `<div class="reason-row"><input aria-label="Reason ${i + 1}" name="reason-${e(r.id)}" value="${e(r.label)}" maxlength="200" required ${r.archived ? 'disabled' : ''}>${r.archived ? '<small>Archived</small>' : ''}${button('↑', 'reason-move', `data-id="${e(r.id)}" data-delta="-1" aria-label="Move reason up"`, 'small')}${button('↓', 'reason-move', `data-id="${e(r.id)}" data-delta="1" aria-label="Move reason down"`, 'small')}${button(r.archived ? 'Restore' : 'Archive', 'reason-archive', `data-id="${e(r.id)}"`, 'small')}</div>`).join('')}${button('+ Add break reason', 'add-reason', '', 'small')}`;
    if (section === 'shortcuts')
      return `<p class="help">Shortcuts work only in this page, and are ignored while typing. Enter a key (for example b), Space, or Ctrl+z. Leave a field empty to disable it. Escape always closes the dialog or focus view.</p>${Object.entries(
        S.defaultShortcuts
      )
        .map(
          ([key]) =>
            `<label class="shortcut-row">${{ pause: 'Break / resume', end: 'End session (asks first)', switch: 'Switch subject', fullscreen: 'Fullscreen focus', overview: 'Overview', activity: 'Activity', patterns: 'Patterns', progress: 'Progress', undo: 'Undo last modification' }[key]}<input name="shortcut-${key}" value="${e(st.settings.shortcuts[key])}" maxlength="20"></label>`
        )
        .join('')}${button('Reset defaults', 'reset-shortcuts', '', 'small')}`;
    if (section === 'data') {
      const usage = S.Storage.usage(),
        records = st.data.sessions,
        study = records.filter((r) => r.type === 'study').length;
      return `<div class="stack"><div><h3>Storage usage</h3><p>${(usage.bytes / 1048576).toFixed(2)} MiB used · approximate 5 MiB limit</p>${progress(usage.bytes, 5 * 1048576)}<p class="help" style="margin-top:8px">${Math.round(usage.ratio * 100)}% estimated localStorage usage (UTF-16). Browser quota and encoding may differ. Records are never automatically deleted.</p>${usage.ratio >= 0.75 ? `<p class="error">${usage.ratio >= 0.9 ? 'Storage is nearly full.' : 'Storage is approaching its estimated limit.'} Export a backup. New writes may fail.</p>` : ''}</div><div class="row"><span class="pill">${study} study</span><span class="pill">${records.length - study} breaks</span><span class="pill">${records.length} records</span></div><p class="help">Recorded study: ${U.duration(records.filter((r) => r.type === 'study').reduce((a, r) => a + r.duration, 0))}<br>Recorded breaks: ${U.duration(records.filter((r) => r.type === 'break').reduce((a, r) => a + r.duration, 0))}<br>Last history save: ${st.data.savedAt ? new Date(st.data.savedAt).toLocaleString() : 'No saved history yet'}<br>Last successful / confirmed backup: ${st.settings.lastBackup ? new Date(st.settings.lastBackup).toLocaleString() : 'Never'}</p><div class="row">${button('Export JSON', 'export-json', '', 'primary')}${button('Import JSON', 'import-json')}${button('Export CSV', 'csv')}</div>${st.dirty || st.blocked ? `<div class="notice error">${e(st.error)}</div>${button('Export raw recovery data', 'export-recovery')}${button('Retry unsaved data', 'retry-save')}` : ''}<p class="help">Moving or renaming the app can change its storage scope. Export before moving; import afterward. The original study-timer.html and its storage are untouched.</p></div>`;
    }
    if (section === 'backup') {
      const backup = S.Backup.status();
      return `<div class="stack"><div class="notice"><strong>${e(backup.name || 'No backup file linked')}</strong><br>${e(backup.status)}</div><div class="row">${button('Link backup file', 'link-backup')}${button('Create backup file', 'create-backup')}${button('Restore from backup', 'restore-backup')}${button('Back up now', 'backup-now', '', 'primary')}${backup.name ? button('Disconnect file', 'disconnect-backup', '', 'danger') : ''}</div>${number('Backup reminder · days', 'backupDays', '0 disables reminders. Default: 7 days.', 365)}<p class="help">Last successful / confirmed backup: ${st.settings.lastBackup ? new Date(st.settings.lastBackup).toLocaleString() : 'Never'}<br>Manual downloads count only after you confirm the saved file. Linked-file timestamps update only after a successful write.</p><p class="help">Linked backups require Chrome's file picker and explicit permission. Handle persistence uses IndexedDB only for the handle. Reopening may require permission again. If another app changes the file, automatic writes stop until you relink and review it. Use manual JSON export when this feature is unavailable.</p>${!backup.supported ? '<p class="notice">This browser context does not expose the file picker API. Manual import and export work offline.</p>' : ''}</div>`;
    }
    return `<div class="stack"><h3>Study Timer ${S.VERSION}</h3><p>A personal stopwatch, study timeline, and record of your practice.</p><p class="help">Runs entirely offline from index.html. No server, account, CDN, or build step. All dates use the computer's local timezone; study days begin at 5 AM, and weeks begin Monday.</p><p class="help">localStorage keeps history in this Chrome profile. Clearing browsing data can remove it. File URL storage and cross-tab coordination are browser-dependent; keep one tracking tab open and maintain JSON backups. Coordination is best effort, not a guaranteed lock across folders or browser profiles.</p><p class="help">Session records are the source of all totals. Imported overlaps remain editable. Analytics counts overlapping time once, assigning it to the earliest-starting record (ID breaks ties). A running stopwatch counts time while Chrome is closed, asleep, or in the background.</p><a href="README.md" target="_blank" rel="noopener">Open the README</a></div>`;
  }
  function open(section = 'appearance') {
    const { dialog, button, e } = S.UI;
    st.settingsSection = section;
    const writable = !['data', 'about'].includes(section);
    dialog(
      'Settings',
      `<div class="settings-layout"><nav class="settings-nav" aria-label="Settings categories">${sections.map(([id, label]) => button(label, 'settings-section', `data-section="${id}"`, id === section ? 'active' : '')).join('')}</nav><section class="settings-content"><h3>${e(sections.find((x) => x[0] === section)?.[1])}</h3>${content(section)}${section === 'backup' && st.settings.lastExportRequested ? button('Confirm downloaded backup', 'confirm-download') : ''}</section></div>`,
      writable
        ? async (f) => {
            const patch = {};
            if (section === 'appearance') {
              patch.theme = f.get('theme');
              for (const k of ['mini', 'tabTitle']) patch[k] = f.has(k);
            }
            if (section === 'timer') {
              patch.breakAlerts = f.has('breakAlerts');
              patch.repeatBreakAlerts = f.has('repeatBreakAlerts');
              if (+f.get('breakReminder') < 1)
                throw Error('Enter a break reminder interval of at least 1 minute.');
              if (S.TimerNotification) {
                patch.timerNotification = f.has('timerNotification');
                if (patch.timerNotification)
                  await S.TimerNotification.requestPermission();
                else if (patch.breakAlerts)
                  S.TimerNotification.askForBreakPermission();
              }
              for (const k of ['sessionReminders', 'sound'])
                patch[k] = f.has(k);
              for (const k of [
                'breakReminder',
                'longReminder',
                'recoveryHours',
              ])
                patch[k] = +f.get(k);
              patch.recoveryHours = Math.max(1, patch.recoveryHours);
            }
            if (section === 'timeline') {
              patch.pageContexts = { ...st.settings.pageContexts, activity: { ...S.Filters.get('activity'), detail: f.get('activityDetail') } };
              patch.snap = +f.get('snap');
              patch.zoom = +f.get('zoom');
              patch.gaps = f.has('gaps');
            }
            if (section === 'backup') patch.backupDays = +f.get('backupDays');
            if (section === 'targets') {
              const daily = +f.get('daily') * 3600,
                weekly = +f.get('weekly') * 3600,
                today = U.dayKey(Date.now());
              if (
                !(await S.Storage.commit('Study targets updated', () => {
                  S.Sessions.setTarget('', daily, weekly, today);
                }))
              )
                return;
              patch.dailyTarget = daily;
              patch.weeklyTarget = weekly;
            }
            if (section === 'reasons') {
              patch.reasons = st.settings.reasons.map((r) => ({
                ...r,
                label: f.has('reason-' + r.id)
                  ? f.get('reason-' + r.id).trim()
                  : r.label,
              }));
              if (patch.reasons.some((r) => !r.label))
                throw Error('Break reasons cannot be empty.');
            }
            if (section === 'shortcuts') {
              patch.shortcuts = {};
              for (const key of Object.keys(S.defaultShortcuts))
                patch.shortcuts[key] = S.Shortcuts.normalize(
                  f.get('shortcut-' + key)
                );
              const values = Object.values(patch.shortcuts).filter(Boolean);
              if (new Set(values).size !== values.length)
                throw Error('Assign a different key to each shortcut.');
            }
            if (S.Storage.prefs(patch)) {
              S.UI.close();
              S.App.render();
              S.UI.toast('Settings saved');
            } else S.UI.formError(st.error);
          }
        : null,
      { wide: true, save: 'Save settings' }
    );
  }
  function addReason() {
    S.UI.dialog(
      'Add break reason',
      S.UI.field('Reason', 'label', '', 'text', 'required maxlength="200"'),
      (f) => {
        const label = f.get('label').trim();
        if (!label) throw Error('Enter a reason.');
        S.Storage.prefs({
          reasons: [
            ...st.settings.reasons,
            { id: U.uid(), label, archived: false },
          ],
        });
        open('reasons');
      },
      { save: 'Add reason' }
    );
  }
  function reasonAction(id, delta) {
    const list = U.clone(st.settings.reasons),
      i = list.findIndex((r) => r.id === id);
    if (i < 0) return;
    if (delta === null) list[i].archived = !list[i].archived;
    else {
      const next = i + delta;
      if (next < 0 || next >= list.length) return;
      [list[i], list[next]] = [list[next], list[i]];
    }
    S.Storage.prefs({ reasons: list });
    open('reasons');
  }
  S.Settings = { open, addReason, reasonAction };
})(window.ST);
