/* One delegated event layer. Navigation changes views, never timer state. */
(function (S) {
  'use strict';
  const st = S.state,
    U = S.U;
  let dragSubject = '',
    debounce, renderedView = '';
  function header() {
    const { button, iconButton, e } = S.UI;
    document.getElementById('header').innerHTML =
      `<div class="header-inner"><div class="brand"><img src="assets/icons/study-timer-32.png" srcset="assets/icons/study-timer-64.png 2x, assets/icons/study-timer-128.png 4x" alt="" width="32" height="32">Study Timer</div><nav class="nav" aria-label="Main navigation">${[
        ['overview', 'Overview'],
        ['activity', 'Activity'],
        ['patterns', 'Patterns'],
        ['progress', 'Progress'],
      ]
        .map(([page, label]) =>
          button(
            label,
            'nav',
            `data-page="${page}" ${!st.focus && st.page === page ? 'aria-current="page"' : ''}`,
            !st.focus && st.page === page ? 'active' : ''
          )
        )
        .join(
          ''
        )}</nav><div class="header-right"><span class="local-badge"><span class="dot"></span>Local & offline</span>${st.active ? button('Timer ↗', 'focus', '', 'small ghost') : ''}${iconButton(st.settings.theme === 'dark' ? 'sun' : 'moon', 'Toggle theme', 'theme')}${iconButton('settings', 'Settings', 'settings')}</div></div>`;
  }
  function alerts() {
    const { e, button } = S.UI;
    let html = '';
    if (st.error)
      html += `<div class="notice row"><span class="grow error">${e(st.error)}</span>${button('Export JSON now', 'export-json', '', 'small')}${button('Reload stored data', 'reload-data', '', 'small')}</div>`;
    if (st.foreign)
      html += `<div class="notice row"><span class="grow">${st.otherAlive ? 'Another tab is tracking this session.' : 'A recovered session belongs to another browser tab.'} Time continues; take over to control it here.</span>${button('Take over timer', 'takeover', '', 'small')}</div>`;
    if (!st.leaseAvailable)
      html +=
        '<div class="notice">This browser could not coordinate local tabs. Keep only one tracking instance open.</div>';
    const backup = S.Backup.status();
    if (/failed|changed|paused/i.test(backup.status))
      html += `<div class="notice row"><span class="grow">${e(backup.status)}</span>${button('Backup settings', 'backup-settings', '', 'small')}</div>`;
    document.getElementById('alerts').innerHTML = html;
  }
  function render() {
    const view = st.page + (st.page === 'activity' ? S.Filters.get('activity').mode : '') + st.focus;
    const disclosures = view === renderedView ? [...document.querySelectorAll('#main details')].map(el=>({label:el.dataset.disclosure || el.querySelector('summary')?.textContent,open:el.open})) : [];
    renderedView = view;
    const root = document.documentElement;
    if (root.dataset.theme !== st.settings.theme) {
      root.dataset.theme = st.settings.theme;
      document.querySelector('meta[name="theme-color"]').content =
        getComputedStyle(root).getPropertyValue('--bg').trim();
    }
    header();
    alerts();
    document.getElementById('main').innerHTML =
      st.focus && st.active
        ? S.Timer.focusHTML()
        : st.page === 'activity'
          ? S.Activity.render()
          : st.page === 'patterns'
            ? S.Patterns.render()
            : st.page === 'progress' ? S.Progress.render()
            : S.Dashboard.render();
    for (const el of document.querySelectorAll('#main details')) {
      const saved = disclosures.find(d=>d.label===(el.dataset.disclosure || el.querySelector('summary')?.textContent));
      if(saved) el.open=saved.open;
    }
    S.Timer.mini();
    S.Timer.tick();
  }
  function navigate(page) {
    page = ({timeline:'activity',insights:'patterns'})[page] || page;
    if (!['overview','activity','patterns','progress'].includes(page)) page='overview';
    st.focus = false;
    st.page = page;
    render();
    window.scrollTo(0, 0);
    document.getElementById('main').focus({preventScroll:true});
  }
  const actions = {
    nav: (el) => navigate(el.dataset.page),
    day: (el) => S.Activity.openDay(el.dataset.day),
    period: el => S.Activity.openPeriod(el.dataset.from,el.dataset.to),
    'activity-session': el => S.Activity.openDay(el.dataset.day,el.dataset.id),
    'activity-mode': el => { if(el.dataset.mode===S.Filters.get('activity').mode)return; el.dataset.mode === 'period' ? S.Activity.restorePeriod() : S.Activity.openDay(S.Filters.get('activity').day); },
    'activity-back': () => S.Activity.restorePeriod(),
    'activity-today': () => S.Activity.openDay(U.dayKey(Date.now())),
    'activity-step': el => {
      const c=S.Filters.get('activity'),delta=+el.dataset.delta;
      if(c.mode==='day') S.Activity.openDay(U.addDays(c.day,delta));
      else { const r=S.Filters.range(c),count=U.days(r.from,r.to).length;
        if(r.from.endsWith('-01')&&r.to===S.Filters.monthEnd(r.from)) {const from=S.Filters.monthShift(r.from,delta);S.Activity.openPeriod(from,S.Filters.monthEnd(from));}
        else S.Activity.openPeriod(U.addDays(r.from,delta*count),U.addDays(r.to,delta*count));
      }
    },
    'calendar-month': el => { const c=S.Filters.get('activity'); S.Filters.set('activity',{month:S.Filters.monthShift(c.month,+el.dataset.delta)}); },
    'calendar-period': el => { const c=S.Filters.get('activity'),from=el.dataset.kind==='month'?c.month:U.weekStart(c.day);S.Activity.openPeriod(from,el.dataset.kind==='month'?S.Filters.monthEnd(from):U.addDays(from,6)); },
    'activity-timeline-page': el => S.Filters.set('activity',{offset:Math.max(0,S.Filters.get('activity').offset + +el.dataset.delta)}),
    'activity-history-page': el => S.Filters.set('activity',{historyOffset:Math.max(0,S.Filters.get('activity').historyOffset + +el.dataset.delta)}),
    'filter-all': el => S.Filters.set(el.dataset.page,{subjects:[],none:false,historyOffset:0}),
    'filter-none': el => S.Filters.set(el.dataset.page,{subjects:[],none:true,historyOffset:0}),
    'progress-today': () => S.Filters.set('progress',{anchor:U.dayKey(Date.now())}),
    'progress-step': el => {const c=S.Filters.get('progress'),n=+el.dataset.delta;S.Filters.set('progress',{anchor:c.comparison==='monthly'?S.Filters.monthShift(c.anchor,n):U.addDays(c.anchor,n*(c.comparison==='weekly'?7:1))});},
    focus: () => {
      if (st.active) {
        st.focus = true;
        render();
      }
    },
    theme: () => {
      S.Storage.prefs({
        theme: st.settings.theme === 'light' ? 'dark' : 'light',
      });
      render();
    },
    settings: () => S.Settings.open(),
    'settings-section': (el) => S.Settings.open(el.dataset.section),
    'backup-settings': () => S.Settings.open('backup'),
    close: () => S.UI.close(),
    refresh: () => render(),
    'add-subject': () => S.Subjects.editor(),
    'edit-subject': (el) => S.Subjects.editor(el.dataset.id),
    'manage-subjects': () => S.Subjects.manager(),
    'archive-subject': (el) => S.Subjects.archive(el.dataset.id),
    'subject-move': (el) => S.Subjects.move(el.dataset.id, +el.dataset.delta),
    start: (el) => S.Timer.start(el.dataset.id),
    continue: (el) =>
      S.Timer.start(el.dataset.id, { topic: st.settings.lastTopic }),
    'prepare-session': (el) => S.Timer.prepare(el.dataset.id),
    choose: () => S.Subjects.choose(),
    pause: () => S.Timer.pause(),
    end: () => S.Timer.endDialog(),
    'discard-break': async () => {
      if (await S.Timer.end(true)) S.UI.close();
    },
    'active-details': () => S.Timer.edit(),
    reason: (el) => S.Timer.reason(el.dataset.reason),
    'custom-reason': () =>
      S.UI.dialog(
        'Custom break reason',
        S.UI.field(
          'Reason',
          'reason',
          st.active.reason,
          'text',
          'required maxlength="200"'
        ),
        async (f) => {
          if (await S.Timer.reason(f.get('reason').trim())) S.UI.close();
        },
        { save: 'Use reason' }
      ),
    fullscreen: () => S.Timer.fullscreen(),
    recover: () => S.Timer.recovery(),
    takeover: () => S.Timer.takeover(),
    'discard-active': () => S.Timer.discardDialog(),
    'collapse-mini': () => {
      S.Storage.prefs({ miniCollapsed: !st.settings.miniCollapsed });
      S.Timer.mini();
      S.Timer.tick();
    },
    'collapse-group': (el) => {
      const g = el.dataset.group;
      S.Storage.prefs({
        collapsed: st.settings.collapsed.includes(g)
          ? st.settings.collapsed.filter((x) => x !== g)
          : [...st.settings.collapsed, g],
      });
      render();
    },
    'add-session': () => {
      const activity = S.Filters.get('activity');
      S.Timeline.editor('', {}, st.page === 'activity' && activity.mode === 'day' ? activity.day : '');
    },
    'edit-session': (el) => S.Timeline.editor(el.dataset.id),
    'split-session': (el) => S.Timeline.splitDialog(el.dataset.id),
    'insert-break': (el) => S.Timeline.breakDialog(el.dataset.id),
    'merge-session': async (el) => {
      if (await S.Sessions.merge(el.dataset.id)) S.UI.close();
    },
    'duplicate-session': (el) => S.Timeline.duplicate(el.dataset.id),
    'delete-session': (el) => {
      const id = el.dataset.id;
      S.UI.dialog(
        'Delete this session?',
        '<p>This removes the selected record. You can undo the deletion during this visit.</p>',
        async () => {
          if (await S.Sessions.change('Session deleted', [id], []))
            S.UI.close();
        },
        { save: 'Delete session' }
      );
    },
    'gap-session': (el) =>
      S.Timeline.editor('', { start: +el.dataset.start, end: +el.dataset.end }, S.Filters.get('activity').day),
    undo: () => S.Sessions.undo(),
    fit: () => {
      S.Filters.set('activity', { dayFit: !S.Filters.get('activity').dayFit });
    },
    zoom: (el) => {
      S.Storage.prefs({
        zoom: Math.max(0.5, Math.min(4, st.settings.zoom + +el.dataset.delta)),
      });
      render();
    },
    'jump-now': () => {
      st.day = U.dayKey(Date.now());
      S.Filters.set('activity',{day:st.day,mode:'day',dayFit:false},false);
      st.timeline.fit = false;
      render();
      document.querySelector('.now-line')?.scrollIntoView({ block: 'center' });
    },
    'export-json': () => S.Backup.exportJSON(),
    'confirm-download': () => S.Backup.confirmDownload(),
    'export-recovery': () => S.Backup.exportJSON(true),
    'import-json': () => document.getElementById('import-file').click(),
    csv: () => S.Backup.csvDialog(),
    'link-backup': () => S.Backup.connect(false),
    'create-backup': () => S.Backup.connect(true),
    'backup-now': () => S.Backup.backupNow(),
    'restore-backup': () => S.Backup.restore(),
    'disconnect-backup': () => S.Backup.disconnect(),
    'restore-candidate': () => S.Backup.restoreCandidate(),
    'dismiss-backup': () => {
      S.Storage.prefs({ backupDismissed: Date.now() });
      render();
    },
    'add-reason': () => S.Settings.addReason(),
    'reason-move': (el) =>
      S.Settings.reasonAction(el.dataset.id, +el.dataset.delta),
    'reason-archive': (el) => S.Settings.reasonAction(el.dataset.id, null),
    'reset-shortcuts': () => {
      S.Storage.prefs({ shortcuts: { ...S.defaultShortcuts } });
      S.Settings.open('shortcuts');
    },
    'retry-save': () =>
      S.Storage.commit('Unsaved changes saved', () => {}, { undo: false }),
    'reload-data': () =>
      S.UI.dialog(
        'Reload stored data?',
        '<p>Export any unsaved in-memory changes first. Reloading will use the latest saved records from this Chrome storage scope.</p>',
        () => location.reload(),
        {
          save: 'Reload',
          footer: S.UI.button('Export JSON first', 'export-json'),
        }
      ),
    'import-legacy': () => {
      try {
        S.Backup.preview(localStorage.getItem('studytimer_v2'));
      } catch (error) {
        S.UI.toast(error.message);
      }
    },
  };
  function bind() {
    document.addEventListener('click', async (event) => {
      const el = event.target.closest('[data-action]');
      if (!el || el.disabled || S.Timeline.suppress()) return;
      const handler = actions[el.dataset.action];
      if (!handler) return;
      try {
        await handler(el, event);
      } catch (error) {
        S.UI.formError(error);
      }
    });
    document.addEventListener('change', (event) => {
      const el = event.target,
        id = el.id,
        value = el.value;
      if(el.matches('[data-calendar-month]') && /^\d{4}-\d{2}$/.test(value)) S.Filters.set('activity',{month:value+'-01'});
    });
    document.addEventListener('input', (event) => {
      const id = event.target.id;
      if (id !== 'subject-search') return;
      const value = event.target.value,
        selection = event.target.selectionStart;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        st.subjectSearch = value;
        render();
        const field = document.getElementById(id);
        field?.focus();
        field?.setSelectionRange(selection, selection);
      }, 220);
    });
    document
      .getElementById('import-file')
      .addEventListener('change', async (event) => {
        const file = event.target.files[0];
        if (file) {
          try {
            S.Backup.preview(await file.text());
          } catch (error) {
            S.UI.toast(error.message);
          }
        }
        event.target.value = '';
      });
    document.addEventListener('dragstart', (event) => {
      const card = event.target.closest('[data-subject-drag]');
      if (card) {
        dragSubject = card.dataset.subjectDrag;
        event.dataTransfer.setData('text/plain', dragSubject);
        event.dataTransfer.effectAllowed = 'move';
      }
    });
    document.addEventListener('dragover', (event) => {
      if (event.target.closest('[data-subject-drag]')) event.preventDefault();
    });
    document.addEventListener('drop', (event) => {
      const card = event.target.closest('[data-subject-drag]');
      if (card && dragSubject) {
        event.preventDefault();
        S.Subjects.reorder(dragSubject, card.dataset.subjectDrag);
        dragSubject = '';
      }
    });
  }
  async function init() {
    S.Storage.load();
    const today = U.dayKey(Date.now());
    const activity = S.Filters.get('activity');
    if (activity.mode === 'period') activity.periodMemory = '';
    Object.assign(activity, { mode: 'day', day: today, month: today.slice(0, 7) + '-01' });
    S.UI.init();
    S.Filters.init();
    bind();
    S.Timeline.init();
    S.Shortcuts.init();
    S.Storage.startCoordination();
    S.Timer.init();
    render();
    await S.Backup.init();
    alerts();
    if (st.active) {
      if (st.active.owner !== S.Storage.instance) S.Timer.takeover();
      else if (
        (Date.now() - st.active.start) / 3600000 >=
        st.settings.recoveryHours
      )
        S.Timer.recovery();
    } else if (!st.data.sessions.length && !st.data.subjects.length) {
      try {
        if (localStorage.getItem('studytimer_v2'))
          S.UI.dialog(
            'Original history found',
            '<p>Review and import the original timer data. The original storage will remain untouched.</p>' +
              S.UI.button(
                'Preview original data',
                'import-legacy',
                '',
                'primary'
              )
          );
      } catch {}
    }
  }
  S.App = { render, alerts, navigate, actions };
  init().catch((error) => {
    document.getElementById('alerts').textContent =
      'Unable to start: ' + error.message;
    console.error(error);
  });
})(window.ST);
