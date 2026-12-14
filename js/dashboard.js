(function (S) {
  'use strict';
  const U = S.U,
    st = S.state;
  function stats(t, insights = false) {
    const { progress } = S.UI,
      target = S.Sessions.target('', U.dayKey(Date.now())).daily;
    const cards = insights
      ? [
          [
            'Study time',
            U.duration(t.study),
            `${t.count} study sessions`,
            'study',
          ],
          [
            'Recorded breaks',
            U.duration(t.break),
            `${t.breakCount} breaks`,
            'break',
          ],
          [
            'Average session',
            U.duration(t.averageSession),
            'Within the selected range',
            '',
          ],
          [
            'Focus ratio',
            `${Math.round(t.focus)}%`,
            'Study ÷ (study + recorded breaks)',
            'focus',
          ],
        ]
      : [
          [
            'Study time',
            U.duration(t.study),
            `<span data-live="count">${t.count}</span> study sessions`,
            'study',
          ],
          [
            'Recorded breaks',
            U.duration(t.break),
            'A little room to recharge',
            'break',
          ],
          [
            'Focus ratio',
            `${Math.round(t.focus)}%`,
            'Of your recorded time',
            'focus',
          ],
          [
            'Daily target',
            target ? `${Math.round(U.percent(t.study, target))}%` : '—',
            `<span data-live="remaining">${target ? U.duration(Math.max(0, target - t.study)) + ' remaining' : 'Set a target in Settings'}</span>`,
            'progress',
          ],
        ];
    return `<div class="stats">${cards.map(([label, value, sub, live], i) => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value" ${!insights && live ? `data-live="${live}"` : ''}>${value}</div><div class="stat-sub">${sub}</div>${i === 3 && !insights && target ? progress(t.study, target, 'data-daily-progress') : ''}</div>`).join('')}</div>`;
  }
  function activity(key) {
    const { e, button, icon } = S.UI,
      rows = S.Analytics.day(key),
      visible = rows.slice(-14);
    let cursor = null;
    return rows.length
      ? `<div class="activity">${visible
          .map(({ record: r, start, end }) => {
            const sub = S.subject(r.subject);
            const gap =
              cursor && start - cursor >= 60000
                ? `<div class="activity-gap">${U.duration((start - cursor) / 1000)} untracked</div>`
                : '';
            cursor = Math.max(cursor || start, end);
            return `${st.settings.gaps ? gap : ''}<div class="activity-row"><span class="activity-time">${U.time(start)}</span><div class="activity-body" style="--subject:${r.type === 'break' ? '#9b927f' : sub.color}"><h3>${button(e(r.type === 'study' ? sub.name : r.reason || 'Break'), r.active ? 'focus' : 'edit-session', `data-id="${e(r.id)}"`, 'ghost')}</h3><small>${r.topic && r.type === 'study' ? e(r.topic) + ' · ' : ''}${U.duration((end - start) / 1000)}${r.active ? ' · In progress' : ''}</small></div></div>`;
          })
          .join(
            ''
          )}</div>${rows.length > 14 ? `<p class="help">Showing the latest 14 of ${rows.length} entries.</p>` : ''}`
      : `<div class="empty">${icon('book')}<p>Your day starts here.</p><small>Choose a subject to begin, or add a past session.</small></div>`;
  }
  function render() {
    const { e, button, iconButton, progress } = S.UI,
      key = U.dayKey(Date.now()),
      t = S.Analytics.totals(key),
      week = S.Analytics.summarize(U.weekStart(key), key, {}, true),
      weeklyTarget =
        S.Sessions.target('', U.weekStart(key)).weekly ||
        S.Sessions.target('', key).weekly;
    const subjects = st.data.subjects
        .filter(
          (s) =>
            !s.archived &&
            `${s.name} ${s.group}`
              .toLowerCase()
              .includes(st.subjectSearch.toLowerCase())
        )
        .sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order
        ),
      groups = [
        ...new Set(
          subjects.map((s) =>
            s.pinned ? 'Pinned' : s.group || 'Your subjects'
          )
        ),
      ];
    const last = st.data.sessions.filter((r) => r.type === 'study').at(-1),
      lastSubject = st.settings.lastSubject || last?.subject;
    return `<div class="page-head"><div><div class="eyebrow">A little progress, every day</div><h1>Your study day</h1><p>${U.dateLabel(key)} · Your day runs from 5 AM to 5 AM</p></div><div class="row">${button('Add past session', 'add-session', '', 'ghost')}${button('Manage subjects', 'manage-subjects')}</div></div>${stats(t)}<div class="dashboard-grid"><section class="panel"><div class="panel-head"><h2>Subjects <span class="muted" style="font-size:13px;font-weight:400">/ ${subjects.length}</span></h2><label class="sr-only" for="subject-search">Search subjects</label><input class="subject-search" id="subject-search" placeholder="Find a subject…" value="${e(st.subjectSearch)}"></div>${groups
      .map(
        (group) =>
          `<div class="group-title">${button(`${st.settings.collapsed.includes(group) ? '▸' : '▾'} &nbsp; ${e(group)}`, 'collapse-group', `data-group="${e(group)}" aria-expanded="${!st.settings.collapsed.includes(group)}"`)}</div>${
            st.settings.collapsed.includes(group)
              ? ''
              : `<div class="subject-list">${subjects
                  .filter(
                    (s) =>
                      (s.pinned ? 'Pinned' : s.group || 'Your subjects') ===
                      group
                  )
                  .map((sub) => {
                    const total =
                        t.subjects.find((x) => x.id === sub.id)?.seconds || 0,
                      target = S.Sessions.target(sub.id, key),
                      weekTotal =
                        week.subjects.find((x) => x.id === sub.id)?.seconds ||
                        0;
                    return `<article class="subject-card" draggable="true" data-subject-drag="${e(sub.id)}" style="--subject:${sub.color}"><div class="subject-icon">${S.Subjects.icon(sub.icon)}</div><div class="grow"><h3>${e(sub.name)}</h3><small>${target.daily ? `<span data-subject-live="${e(sub.id)}">${U.duration(total)}</span> / ${U.duration(target.daily)} today` : 'Ready when you are'}</small>${target.daily ? progress(total, target.daily, `data-subject-progress="${e(sub.id)}" data-total="${target.daily}"`) : ''}${target.weekly ? `<p class="help">Week: <span data-week-subject="${e(sub.id)}">${U.duration(weekTotal)}</span> / ${U.duration(target.weekly)}</p>` : ''}</div><div><div class="subject-time" data-subject-live="${e(sub.id)}">${U.duration(total)}</div>${button(st.active?.subject === sub.id && st.active?.type === 'study' ? 'Open ↗' : st.active ? 'Switch →' : 'Start →', 'start', `data-id="${e(sub.id)}"`, 'start')}</div><div class="subject-controls">${iconButton('edit', 'Edit ' + sub.name, 'edit-subject', `data-id="${e(sub.id)}"`)}${iconButton('plus', 'Start with topic or target', 'prepare-session', `data-id="${e(sub.id)}"`)}</div></article>`;
                  })
                  .join('')}</div>`
          }`
      )
      .join(
        ''
      )}${!subjects.length ? `<p class="empty">${st.subjectSearch ? 'No matching subjects.' : 'Add a subject or import your backup to get started.'}</p>` : ''}${button('+ Add a subject', 'add-subject', '', 'add-subject')}<div class="week-progress"><div class="row between"><small>This week · Monday–Sunday</small><strong class="mono"><span data-week-study>${U.duration(week.study)}</span>${weeklyTarget ? ` <small>/ ${U.duration(weeklyTarget)}</small>` : ''}</strong></div>${weeklyTarget ? progress(week.study, weeklyTarget, `data-week-progress data-total="${weeklyTarget}"`) : ''}${weeklyTarget ? `<p class="help" style="margin-top:8px" data-week-summary data-total="${weeklyTarget}">${Math.round(U.percent(week.study, weeklyTarget))}% complete · ${U.duration(Math.max(0, weeklyTarget - week.study))} remaining</p>` : ''}</div></section><section class="panel"><div class="panel-head"><h2>Today's activity</h2><span class="pill">${t.count + t.breakCount} entries</span></div>${activity(key)}<div class="activity-now"><span class="dot"></span>Now · <span data-clock-now>${U.time(Date.now())}</span></div><div class="activity-footer">${button('View full activity &nbsp; →', 'day', `data-day="${key}"`)}</div></section></div>${lastSubject && st.data.subjects.some((s) => s.id === lastSubject) ? `<section class="continue-card"><div><div class="eyebrow">Pick up where you left off</div><h3>${e(S.subject(lastSubject).name)}${st.settings.lastTopic ? ' · ' + e(st.settings.lastTopic) : ''}</h3><small>${last ? `${U.dateLabel(U.dayKey(last.start))} · ${U.duration(last.duration)} in your last session` : 'Your last selected subject'}</small></div>${button('Resume →', 'continue', `data-id="${e(lastSubject)}"`, 'primary')}</section>` : ''}${S.Backup.reminder()}`;
  }
  S.Dashboard = { render, stats, activity };
})(window.ST);
