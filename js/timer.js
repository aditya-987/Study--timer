(function (S) {
  'use strict';
  const st = S.state,
    U = S.U;
  let tickId,
    audio,
    lastDay = U.dayKey(Date.now());
  function activeRecord(type, subject, at, extras = {}) {
    return {
      id: U.uid(),
      type,
      subject,
      start: at,
      topic: '',
      note: '',
      reason: type === 'break' ? 'Other' : '',
      target: 0,
      owner: S.Storage.instance,
      ...extras,
    };
  }
  function finish(at) {
    const r = st.active;
    if (!r) return;
    if (at < r.start)
      throw Error(
        'The system clock is earlier than the session start. Adjust the recovered session before saving.'
      );
    const record = { ...r, end: at, duration: (at - r.start) / 1000 };
    delete record.owner;
    const existing = st.data.sessions.find((x) => x.id === r.id);
    if (existing) return;
    const collision = st.data.sessions.find(
      (x) => U.overlap(r.start, at, x.start, x.end) > 0
    );
    if (collision)
      throw Error(
        'This timer overlaps recorded history. Use recovery to adjust its start or end before saving.'
      );
    st.data.sessions.push(record);
    st.data.sessions.sort((a, b) => a.start - b.start);
  }
  async function start(subject, extras = {}) {
    if (!st.data.subjects.some((s) => s.id === subject))
      return S.Subjects.choose();
    if (st.active?.type === 'study' && st.active.subject === subject) {
      st.focus = true;
      S.UI.close();
      S.App.render();
      return;
    }
    const at = Date.now();
    let ok;
    if (st.active)
      ok = await S.Storage.commit(
        'Subject switched',
        () => {
          finish(at);
          st.active = activeRecord('study', subject, at, extras);
          st.focus = true;
        },
        { undo: false, timer: true }
      );
    else
      ok = await S.Storage.active(() => {
        if (st.data.sessions.some((r) => r.end > at))
          throw Error(
            'Future records overlap this start. Correct them in Activity first.'
          );
        st.active = activeRecord('study', subject, at, extras);
        st.focus = true;
      });
    S.Storage.prefs({ lastSubject: subject, lastTopic: extras.topic || '' });
    if (ok) {
      S.UI.close();
      S.App.render();
    }
    unlockAudio();
  }
  function pause() {
    if (!st.active) return;
    if (st.active.type === 'study' && st.settings.breakAlerts)
      S.TimerNotification?.askForBreakPermission();
    return st.active.type === 'break' ? resume() : transition('break');
  }
  function transition(type) {
    const at = Date.now(),
      previous = st.active;
    if (!previous) return;
    return S.Storage.commit(
      type === 'break' ? 'Break started' : 'Study resumed',
      () => {
        finish(at);
        st.active = activeRecord(type, previous.subject, at, {
          topic: previous.topic,
          note: type === 'study' ? previous.studyNote || '' : '',
          target: previous.target,
          studyNote: type === 'break' ? previous.note : '',
          reason:
            type === 'break' ? st.settings.recentReasons[0] || 'Other' : '',
        });
      },
      { undo: false, timer: true }
    );
  }
  function resume() {
    return transition('study');
  }
  function end(discard = false, at = Date.now()) {
    return S.Storage.commit(
      discard ? 'Final break discarded' : 'Session saved',
      () => {
        if (!discard) finish(at);
        if (st.active?.type === 'study')
          S.Storage.prefs({
            lastSubject: st.active.subject,
            lastTopic: st.active.topic,
          });
        st.active = null;
        st.focus = false;
      },
      { undo: false, timer: true }
    );
  }
  function endDialog() {
    if (!st.active) return;
    const { dialog, button } = S.UI;
    dialog(
      'End this session?',
      `<p>${st.active.type === 'break' ? 'Save the final break before ending, or explicitly discard just this break. Your earlier study time is already saved.' : 'Your study time, topic and note will be saved. You can start another session whenever you are ready.'}</p>`,
      async () => {
        if (await end()) S.UI.close();
      },
      {
        save:
          st.active.type === 'break'
            ? 'Save break & end'
            : 'End & save session',
        footer:
          st.active.type === 'break'
            ? button('Discard final break', 'discard-break', '', 'danger')
            : '',
      }
    );
  }
  function reason(label) {
    return S.Storage.active(() => {
      st.active.reason = label || 'Other';
      S.Storage.prefs({
        recentReasons: [
          label,
          ...st.settings.recentReasons.filter((x) => x !== label),
        ].slice(0, 5),
      });
    });
  }
  function edit() {
    if (!st.active) return;
    const { dialog, topicFields, field } = S.UI;
    dialog(
      'Session details',
      `<div class="stack">${topicFields(st.active)}${field('Session target · minutes (0 = off)', 'target', st.active.target / 60, 'number', 'min="0" max="10080"')}${st.active.type === 'break' ? field('Break reason', 'reason', st.active.reason, 'text', 'required maxlength="200"') : ''}</div>`,
      async (f) => {
        if (
          await S.Storage.active(() => {
            Object.assign(st.active, {
              topic: f.get('topic'),
              note: f.get('note'),
              target: +f.get('target') * 60,
            });
            if (f.has('reason')) st.active.reason = f.get('reason');
            S.Storage.prefs({ lastTopic: st.active.topic });
          })
        )
          S.UI.close();
      }
    );
  }
  function prepare(id) {
    const { dialog, topicFields, field } = S.UI;
    dialog(
      `Start ${S.subject(id).name}`,
      `<div class="stack">${topicFields({ subject: id })}${field('Session target · minutes (0 = off)', 'target', 0, 'number', 'min="0" max="10080"')}</div>`,
      (f) =>
        start(id, {
          topic: f.get('topic'),
          note: f.get('note'),
          target: +f.get('target') * 60,
        }),
      { save: 'Start studying' }
    );
  }
  function recovery() {
    if (!st.active) return;
    const { dialog, field, button } = S.UI;
    dialog(
      'Recover your active session',
      `<p class="help">Elapsed time is reconstructed from timestamps. Chrome did not need to keep running. Review long sessions before saving them.</p><div class="stack" style="margin-top:18px">${field('Actual start', 'start', U.localInput(st.active.start), 'datetime-local', 'required step="0.001"')}${field('End at (used only when ending)', 'end', U.localInput(Date.now()), 'datetime-local', 'required step="0.001"')}<label>Action<select name="mode"><option value="continue">Adjust start & continue</option><option value="end">End at selected time</option></select></label></div>`,
      async (f) => {
        const start = new Date(f.get('start')).getTime(),
          endTime = new Date(f.get('end')).getTime();
        if (
          !Number.isFinite(start) ||
          start > Date.now() ||
          (f.get('mode') === 'end' &&
            (!Number.isFinite(endTime) ||
              endTime <= start ||
              endTime > Date.now()))
        )
          throw Error('Choose valid past times, with end after start.');
        const stop = f.get('mode') === 'end' ? endTime : Date.now();
        if (
          st.data.sessions.some(
            (r) => U.overlap(start, stop, r.start, r.end) > 0
          )
        )
          throw Error(
            'These times overlap a recorded session. Adjust them first.'
          );
        const ok = await S.Storage.active(
          () => {
            st.active.start = start;
            st.active.owner = S.Storage.instance;
          },
          { takeover: true }
        );
        if (ok && (f.get('mode') !== 'end' || (await end(false, endTime))))
          S.UI.close();
      },
      {
        save: 'Apply recovery',
        footer: button('Discard session', 'discard-active', '', 'danger'),
      }
    );
  }
  function discardDialog() {
    S.UI.dialog(
      'Discard active time?',
      `<p>This removes only the active ${st.active?.type} session. Already saved history is kept.</p>`,
      async () => {
        if (
          await S.Storage.active(() => {
            st.active = null;
            st.focus = false;
          })
        )
          S.UI.close();
      },
      { save: 'Discard active session' }
    );
  }
  function takeover() {
    S.UI.dialog(
      'Take over this timer?',
      `<p>The same session and start time will continue here. The other tab will become read-only for this timer when it synchronizes.</p><p class="help">Coordination depends on Chrome sharing file storage. Keep only one tracking tab open.</p>`,
      async () => {
        if (
          await S.Storage.active(
            () => {
              st.active.owner = S.Storage.instance;
            },
            { takeover: true }
          )
        ) {
          S.UI.close();
          if (
            (Date.now() - st.active.start) / 3600000 >=
            st.settings.recoveryHours
          )
            recovery();
        }
      },
      { save: 'Take over timer' }
    );
  }
  function focusHTML() {
    const { e, button, iconButton, progress } = S.UI,
      a = st.active,
      sub = S.subject(a.subject),
      isBreak = a.type === 'break';
    return `<div class="row between">${button('← Overview', 'nav', 'data-page="overview"', 'ghost')}<span class="pill live"><span class="dot"></span>${isBreak ? 'On a break' : 'Session in progress'}</span></div><section class="focus"><div class="subject-label"><span style="color:${sub.color}">${S.Subjects.icon(sub.icon)}</span>${e(isBreak ? `Break · ${sub.name}` : sub.name)}</div>${a.topic ? `<p class="topic">${e(a.topic)}</p>` : ''}<div class="stopwatch" data-live="elapsed">${U.clock((Date.now() - a.start) / 1000)}</div><p class="started">Started at ${U.time(a.start)} · ${U.dateLabel(U.dayKey(a.start))}</p><div class="focus-target" ${a.target && !isBreak ? '' : 'hidden'}>${progress(0, 1, 'data-target-progress')}<p class="help" data-live="target"></p></div><div class="live-stats"><div><small>Today · this subject</small><strong data-live="subject-study"></strong></div><div><small>Today · all study</small><strong data-live="study"></strong></div><div><small>Today · subject breaks</small><strong data-live="subject-break"></strong></div></div>${isBreak ? `<p class="help">What is this break for?</p><div class="row reasons">${[...new Set([...st.settings.recentReasons.filter((label) => !st.settings.reasons.some((r) => r.label === label && r.archived)), ...st.settings.reasons.filter((r) => !r.archived).map((r) => r.label)])].map((r) => button(e(r), 'reason', `data-reason="${e(r)}"`, a.reason === r ? 'active' : '')).join('')}${button('+ Custom reason', 'custom-reason')}</div><p class="help">Selected: ${e(a.reason)}</p>` : ''}<div class="row controls">${button(isBreak ? 'Resume studying' : 'Take a break', 'pause', '', 'primary')}${button('End & save session', 'end')}</div><div class="row secondary-controls">${button('Switch subject', 'choose', '', 'ghost')}${button(a.note || a.topic ? 'Edit details' : 'Add topic / note', 'active-details', '', 'ghost')}${button('Fullscreen', 'fullscreen', '', 'ghost')}</div>${a.note ? `<p class="help wrap-text">${e(a.note)}</p>` : ''}</section>`;
  }
  function mini() {
    const node = document.getElementById('mini'),
      a = st.active;
    if (!a || st.focus || !st.settings.mini) {
      node.innerHTML = '';
      return;
    }
    const { button, e, iconButton } = S.UI;
    node.innerHTML = `<div class="row"><span class="dot" style="color:${S.subject(a.subject).color}"></span><div class="grow mini-name">${e(a.type === 'break' ? 'Break · ' + S.subject(a.subject).name : S.subject(a.subject).name)}</div>${iconButton('chevron', st.settings.miniCollapsed ? 'Show controls' : 'Collapse timer', 'collapse-mini')}</div><div class="row between" style="margin-top:6px"><span class="mini-time" data-live="elapsed"></span>${button('Expand ↗', 'focus', '', 'small ghost')}</div>${st.settings.miniCollapsed ? '' : `<div class="mini-actions">${button(a.type === 'break' ? 'Resume' : 'Break', 'pause', '', 'primary')}${button('End', 'end')}${button('Switch', 'choose')}</div>`}`;
  }
  function tick() {
    S.TimerNotification?.update();
    S.Activity?.tick();
    const a = st.active,
      now = Date.now(),
      key = U.dayKey(now);
    if (key !== lastDay) {
      lastDay = key;
      if (st.page === 'overview' && !document.getElementById('dialog').open) {
        S.App.render();
        return;
      }
    }
    document
      .querySelectorAll('[data-clock-now]')
      .forEach((el) => (el.textContent = U.time(now)));
    document.querySelectorAll('[data-now-start]').forEach((el) => {
      const start = +el.dataset.nowStart,
        end = +el.dataset.nowEnd;
      el.hidden = now < start || now > end;
      if (!el.hidden) el.style.top = U.percent(now - start, end - start) + '%';
    });
    document.querySelectorAll('.time-block.active').forEach((el) => {
      const track = el.closest('.time-track');
      if (track && a) {
        const start = +track.dataset.start, end = +track.dataset.end;
        const elapsed = Math.min(now, end) - Math.max(a.start, start);
        el.style.height = `max(3px, ${U.percent(elapsed, end - start)}%)`;
      }
    });
    if (!a) {
      document.title = 'Study Timer';
      return;
    }
    const elapsed = Math.max(0, (now - a.start) / 1000),
      totals = S.Analytics.totals(key, now),
      subject = totals.subjects.find((s) => s.id === a.subject),
      subjectBreak = S.Analytics.day(
        key,
        { subjects: [a.subject], type: 'break' },
        now
      ).reduce((v, r) => v + (r.end - r.start) / 1000, 0),
      target = S.Sessions.target('', key).daily;
    const values = {
      elapsed: U.clock(elapsed),
      study: U.duration(totals.study),
      break: U.duration(totals.break),
      'subject-study': U.duration(subject?.seconds || 0),
      'subject-break': U.duration(subjectBreak),
      focus: Math.round(totals.focus) + '%',
      count: String(totals.count),
      remaining: target
        ? U.duration(Math.max(0, target - totals.study)) + ' remaining'
        : 'No daily target',
      progress: target
        ? Math.round(U.percent(totals.study, target)) + '%'
        : '—',
      target: a.target
        ? `${elapsed >= a.target ? 'Target reached' : 'Session target'} · ${U.duration(a.target)}`
        : '',
    };
    document.querySelectorAll('[data-live]').forEach((el) => {
      const value = values[el.dataset.live];
      if (value !== undefined) el.textContent = value;
    });
    document
      .querySelectorAll('[data-subject-live]')
      .forEach(
        (el) =>
          (el.textContent = U.duration(
            totals.subjects.find((s) => s.id === el.dataset.subjectLive)
              ?.seconds || 0
          ))
      );
    document.querySelectorAll('[data-subject-progress]').forEach((el) => {
      const seconds =
        totals.subjects.find((s) => s.id === el.dataset.subjectProgress)
          ?.seconds || 0;
      el.firstElementChild.style.width =
        Math.min(100, U.percent(seconds, +el.dataset.total)) + '%';
    });
    document
      .querySelectorAll('[data-daily-progress] span')
      .forEach(
        (el) =>
          (el.style.width =
            Math.min(100, U.percent(totals.study, target)) + '%')
      );
    document
      .querySelectorAll('[data-target-progress] span')
      .forEach(
        (el) =>
          (el.style.width = Math.min(100, U.percent(elapsed, a.target)) + '%')
      );
    if (document.querySelector('[data-week-study]')) {
      const week = S.Analytics.summarize(U.weekStart(key), key, {}, true, now);
      document
        .querySelectorAll('[data-week-study]')
        .forEach((el) => (el.textContent = U.duration(week.study)));
      document
        .querySelectorAll('[data-week-subject]')
        .forEach(
          (el) =>
            (el.textContent = U.duration(
              week.subjects.find((s) => s.id === el.dataset.weekSubject)
                ?.seconds || 0
            ))
        );
      document
        .querySelectorAll('[data-week-progress]')
        .forEach(
          (el) =>
            (el.firstElementChild.style.width =
              Math.min(100, U.percent(week.study, +el.dataset.total)) + '%')
        );
      document
        .querySelectorAll('[data-week-summary]')
        .forEach(
          (el) =>
            (el.textContent = `${Math.round(U.percent(week.study, +el.dataset.total))}% complete · ${U.duration(Math.max(0, +el.dataset.total - week.study))} remaining`)
        );
    }
    if (st.settings.tabTitle)
      document.title = `${U.clock(elapsed)} · ${a.type === 'break' ? 'Break' : S.subject(a.subject).name}`;
    else document.title = 'Study Timer';
    if (a.owner === S.Storage.instance) {
      if (a.type === 'break' && st.settings.breakAlerts) {
        const interval = st.settings.breakReminder;
        const periods = Math.floor(elapsed / (interval * 60));
        const period = st.settings.repeatBreakAlerts ? periods : Math.min(1, periods);
        const dueMinutes = interval * period;
        const reminder = `${a.id}:break:${dueMinutes}`;
        if (period > 0 && !st.reminded.has(reminder)) {
          st.reminded.add(reminder);
          if (S.Storage.claimBreakReminder(a, dueMinutes)) {
            const message = `You've been on break for ${U.duration(elapsed)}.`;
            S.UI.toast(message);
            beep();
            S.TimerNotification?.showBreakReminder(a.id, message);
          }
        }
      }
      const thresholds = [
        [
          'target',
          a.type === 'study' && st.settings.sessionReminders ? a.target : 0,
          'Session target reached. Keep going or take a break.',
        ],
        [
          'long',
          a.type === 'study' ? st.settings.longReminder * 60 : 0,
          'You have been studying for a while. Take a break when you are ready.',
        ],
      ];
      for (const [kind, limit, message] of thresholds)
        if (limit && elapsed >= limit && !st.reminded.has(a.id + kind)) {
          st.reminded.add(a.id + kind);
          S.UI.toast(message);
          beep();
        }
    }
  }
  async function fullscreen() {
    if (!st.active) return;
    st.focus = true;
    S.App.render();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      S.UI.toast('Fullscreen is unavailable here. Focus view is still active.');
    }
  }
  function unlockAudio() {
    if (!st.settings.sound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
    } catch {}
  }
  function beep() {
    if (!st.settings.sound) return;
    try {
      unlockAudio();
      const osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.08, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
      osc.start();
      osc.stop(audio.currentTime + 0.4);
    } catch {}
  }
  function init() {
    clearInterval(tickId);
    tickId = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        S.Storage.sync();
        tick();
      }
    });
  }
  S.Timer = {
    start,
    pause,
    resume,
    end,
    endDialog,
    reason,
    edit,
    prepare,
    recovery,
    discardDialog,
    takeover,
    focusHTML,
    mini,
    tick,
    fullscreen,
    init,
  };
})(window.ST);
