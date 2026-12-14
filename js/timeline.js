(function (S) {
  'use strict';
  const st = S.state,
    U = S.U;
  let drag = null,
    suppressClick = false;
  function filter() {
    if (st.page === 'activity') return { ...S.Filters.filter('activity'), type: S.Filters.get('activity').type };
    return {
      subjects: st.timeline.subject ? [st.timeline.subject] : [],
      type: st.timeline.type,
      group: st.timeline.group,
    };
  }
  function editor(id = '', defaults = {}, day = '') {
    if (st.active?.id === id) return S.Timer.edit();
    const { dialog, field, subjectOptions, options, topicFields, button, e } =
        S.UI,
      date = day || st.day,
      r = st.data.sessions.find((x) => x.id === id) || {
        id: U.uid(),
        type: 'study',
        subject: st.settings.lastSubject || st.data.subjects[0]?.id,
        start: U.dayStart(date) + 4 * 3600000,
        end: U.dayStart(date) + 5 * 3600000,
        topic: '',
        note: '',
        reason: 'Other',
        ...defaults,
      };
    const timeFields = day
      ? field('Start time', 'start', U.localInput(r.start).slice(11), 'time', 'required step="0.001"') +
        field('End time', 'end', U.localInput(r.end).slice(11), 'time', 'required step="0.001"')
      : field('Start date & time', 'start', U.localInput(r.start), 'datetime-local', 'required step="0.001"') +
        field('End date & time', 'end', U.localInput(r.end), 'datetime-local', 'required step="0.001"');
    const toTimestamp = (value, isEnd = false) => {
      if (!day) return new Date(value).getTime();
      const closesStudyDay = isEnd && /^05:00(?::00(?:\.0+)?)?$/.test(value);
      const nextDate = Number(value.slice(0, 2)) < 5 || closesStudyDay;
      const calendarDay = nextDate ? U.addDays(day, 1) : day;
      return new Date(calendarDay + 'T' + value).getTime();
    };
    dialog(
      id ? 'Edit session' : 'Add past session',
      `${day ? '<p class="session-day"><strong>' + e(U.dateLabel(day)) + '</strong> <span>' + e(day) + '</span></p>' : ''}<div class="form-grid"><label>Session type<select name="type">${options(
        [
          ['study', 'Study'],
          ['break', 'Break'],
        ],
        r.type
      )}</select></label><label>Subject<select name="subject" required>${subjectOptions(r.subject)}</select></label>${timeFields}<div class="full stack">${topicFields(r)}${field('Break reason (used for breaks)', 'reason', r.reason, 'text', 'list="break-reasons" maxlength="200"')}<datalist id="break-reasons">${st.settings.reasons
        .filter((x) => !x.archived)
        .map((x) => `<option value="${e(x.label)}"></option>`)
        .join(
          ''
        )}</datalist></div></div><p class="help" style="margin-top:12px">${day ? 'Times before 5 AM fall on the next calendar date. An end time of 5 AM closes the study day.' : 'Use the actual calendar dates. Study days change at 5 AM and reports split duration automatically.'} Overlaps are rejected.</p>${id ? `<details><summary>Split, merge & other actions</summary><div class="row">${button('Split session', 'split-session', `data-id="${e(id)}"`)}${r.type === 'study' ? button('Insert forgotten break', 'insert-break', `data-id="${e(id)}"`) : ''}${button('Merge with next', 'merge-session', `data-id="${e(id)}"`)}${button('Duplicate at new time', 'duplicate-session', `data-id="${e(id)}"`)}${button('Delete session', 'delete-session', `data-id="${e(id)}"`, 'danger')}</div><p class="help">Change Session type above to convert between study and break. Save detail edits before using these actions.</p></details>` : ''}`,
      async (f) => {
        const updated = {
          ...r,
          type: f.get('type'),
          subject: f.get('subject'),
          start: toTimestamp(f.get('start')),
          end: toTimestamp(f.get('end'), true),
          topic: f.get('topic'),
          note: f.get('note'),
          reason: f.get('reason') || 'Other',
        };
        if (await S.Sessions.save(updated)) S.UI.close();
      },
      { save: id ? 'Save session' : 'Add session' }
    );
  }
  function splitDialog(id) {
    const r = st.data.sessions.find((x) => x.id === id);
    S.UI.dialog(
      'Split session',
      S.UI.field(
        'Split at',
        'at',
        U.localInput((r.start + r.end) / 2),
        'datetime-local',
        'required step="0.001"'
      ),
      async (f) => {
        if (await S.Sessions.split(id, new Date(f.get('at')).getTime()))
          S.UI.close();
      },
      { save: 'Split session' }
    );
  }
  function breakDialog(id) {
    const r = st.data.sessions.find((x) => x.id === id);
    S.UI.dialog(
      'Insert a forgotten break',
      `<div class="stack">${S.UI.field('Break start', 'start', U.localInput(r.start + (r.end - r.start) / 3), 'datetime-local', 'required step="0.001"')}${S.UI.field('Break end', 'end', U.localInput(r.start + ((r.end - r.start) * 2) / 3), 'datetime-local', 'required step="0.001"')}${S.UI.field('Reason', 'reason', 'Rest', 'text', 'required')}</div><p class="help">The original study record will be split around this break. Topics and notes are retained.</p>`,
      async (f) => {
        if (
          await S.Sessions.insertBreak(
            id,
            new Date(f.get('start')).getTime(),
            new Date(f.get('end')).getTime(),
            f.get('reason')
          )
        )
          S.UI.close();
      },
      { save: 'Insert break' }
    );
  }
  function duplicate(id) {
    const r = st.data.sessions.find((x) => x.id === id);
    editor('', {
      ...r,
      id: U.uid(),
      start: r.end,
      end: r.end + (r.end - r.start),
    });
  }
  function ledger(rows) {
    const { e, button } = S.UI;
    return (
      rows
        .map(({ record: r, start, end }) =>
          button(
            `<span class="entry-dot" style="--subject:${S.subject(r.subject).color}"></span><strong>${e(r.type === 'study' ? S.subject(r.subject).name : r.reason || 'Break')}</strong><br><small>${U.time(start)} – ${U.time(end)} · ${U.duration((end - start) / 1000)}${r.active ? ' · Active' : ''}</small>${r.topic ? `<p class="help wrap-text">${e(r.topic)}</p>` : ''}`,
            r.active ? 'focus' : 'edit-session',
            `data-id="${e(r.id)}"`,
            'ledger-entry'
          )
        )
        .join('') || '<p class="empty">No recorded sessions.</p>'
    );
  }
  function track() {
    const { e, button } = S.UI,
      rows = S.Analytics.day(st.day, filter()),
      start = U.dayStart(st.day),
      end = U.dayStart(U.addDays(st.day, 1));
    let a = start,
      b = end;
    if (st.timeline.fit && rows.length) {
      a = Math.max(start, Math.floor(rows[0].start / 3600000) * 3600000);
      b = Math.min(
        end,
        Math.ceil(Math.max(...rows.map((r) => r.end)) / 3600000) * 3600000
      );
      if (b - a < 3600000) b = a + 3600000;
    }
    const zoom = st.settings.zoom;
    // The Activity pane is 650px tall, including 50px of vertical padding.
    const naturalHeight = ((b - a) / 60000) * zoom;
    const height = zoom === 0.5 ? Math.min(naturalHeight, 600) : naturalHeight;
    const pixelsPerMs = height / (b - a);
    const ticks = [];
    for (let t = a; t <= b; t += 3600000)
      ticks.push(
        `<div class="time-tick" style="top:${U.percent(t - a, b - a)}%"><span>${U.time(t)}</span></div>`
      );
    let cursor = null;
    const blocks = rows
      .map(({ record: r, start: rs, end: re }, i) => {
        const sub = S.subject(r.subject),
          top = U.percent(rs - a, b - a),
          h = Math.max(3, (re - rs) * pixelsPerMs),
          overlapping = rows.some(
            (x, j) => j !== i && U.overlap(rs, re, x.start, x.end) > 0
          );
        const gap =
          st.settings.gaps && cursor !== null && rs - cursor >= 60000
            ? button(
                `+ ${U.duration((rs - cursor) / 1000)} untracked`,
                'gap-session',
                `data-start="${cursor}" data-end="${rs}" style="top:${U.percent(cursor - a, b - a)}%;height:${Math.max(1, (rs - cursor) * pixelsPerMs)}px"`,
                'time-gap'
              )
            : '';
        cursor = Math.max(cursor || rs, re);
        return (
          gap +
          `<div tabindex="0" role="button" aria-label="${e(`${sub.name}, ${r.type}, ${U.time(rs)} to ${U.time(re)}. Enter to edit.`)}" class="time-block ${r.type === 'break' ? 'break' : ''} ${r.active ? 'active' : ''}" data-record="${e(r.id)}" data-action="${r.active ? 'focus' : 'edit-session'}" data-id="${e(r.id)}" title="${e(`${sub.name} · ${r.topic || r.reason || r.type}\n${U.time(rs)}–${U.time(re)} · ${U.duration((re - rs) / 1000)}${overlapping ? ' · Imported overlap' : ''}`)}" style="--subject:${sub.color};top:${top}%;height:${h}px;${overlapping ? `left:${12 + (i % 3) * 25}%;right:${(2 - (i % 3)) * 25}%;` : ''}">${!r.active ? '<span class="resize-handle top" data-resize="start"></span>' : ''}${h > 20 ? `<strong>${e(r.type === 'study' ? sub.name : r.reason || 'Break')}</strong>` : ''}${h > 42 ? `<small>${U.time(rs)} – ${U.time(re)} · ${U.duration((re - rs) / 1000)}</small>` : ''}${h > 64 && r.topic ? `<small>${e(r.topic)}</small>` : ''}${!r.active ? '<span class="resize-handle bottom" data-resize="end"></span>' : ''}</div>`
        );
      })
      .join('');
    return `<div class="timeline-layout"><section class="panel" style="padding:0"><div class="timeline-scroll" id="timeline-scroll"><div class="time-track" id="time-track" data-start="${a}" data-end="${b}" style="height:${height}px">${ticks.join('')}${blocks}<div class="now-line" data-now-start="${a}" data-now-end="${b}" ${Date.now() < a || Date.now() > b ? 'hidden' : ''} style="top:${U.percent(Date.now() - a, b - a)}%"><span>Now</span></div></div></div></section><aside class="panel timeline-ledger"><div class="panel-head"><h2>Session details</h2><small>${rows.length} entries</small></div>${ledger(rows)}<p class="help" style="margin-top:16px">Short sessions are always accessible here.</p></aside></div>`;
  }
  function init() {
    document.addEventListener('pointerdown', (event) => {
      const track = event.target.closest('#time-track');
      if (!track || event.button !== 0 || event.target.closest('.time-gap'))
        return;
      const block = event.target.closest('[data-record]'),
        r =
          block && st.data.sessions.find((r) => r.id === block.dataset.record);
      if (block && !r) return;
      drag = {
        track,
        block,
        record: r,
        day: st.day,
        mode: event.target.dataset.resize || (r ? 'move' : 'create'),
        y: event.clientY,
        scroll: document.getElementById('timeline-scroll').scrollTop,
        start: +track.dataset.start,
        end: +track.dataset.end,
        height: track.getBoundingClientRect().height,
        rect: track.getBoundingClientRect(),
        moved: false,
      };
      // Capture only after the drag threshold; a plain click must still reach the block.
    });
    document.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const deltaY = event.clientY - drag.y;
      if (Math.abs(deltaY) < 5 && !drag.moved) return;
      if (!drag.moved) drag.track.setPointerCapture(event.pointerId);
      drag.moved = true;
      event.preventDefault();
      const unit = st.settings.snap * 60000,
        span = drag.end - drag.start,
        delta =
          Math.round(
            (((deltaY +
              (document.getElementById('timeline-scroll').scrollTop -
                drag.scroll)) /
              drag.height) *
              span) /
              unit
          ) * unit;
      let start = drag.record?.start,
        end = drag.record?.end;
      if (drag.mode === 'move') {
        start += delta;
        end += delta;
      } else if (drag.mode === 'start') start += delta;
      else if (drag.mode === 'end') end += delta;
      else {
        const anchor =
          drag.start +
          Math.round((((drag.y - drag.rect.top) / drag.height) * span) / unit) *
            unit;
        start = Math.min(anchor, anchor + delta);
        end = Math.max(anchor + unit, anchor + delta);
      }
      drag.proposed = { start, end };
      let preview = drag.track.querySelector('.drag-preview');
      if (!preview) {
        preview = document.createElement('div');
        preview.className = 'drag-preview';
        drag.track.append(preview);
      }
      preview.style.top = U.percent(start - drag.start, span) + '%';
      preview.style.height =
        Math.max(8, ((end - start) / span) * drag.height) + 'px';
      preview.textContent = U.time(start) + ' – ' + U.time(end);
    });
    document.addEventListener('pointerup', async () => {
      if (!drag) return;
      const current = drag;
      drag = null;
      current.track.querySelector('.drag-preview')?.remove();
      if (!current.moved) return;
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 100);
      if (current.mode === 'create') {
        const { start, end } = current.proposed;
        const withinDay = start >= U.dayStart(current.day) && end <= U.dayStart(U.addDays(current.day, 1));
        editor('', current.proposed, withinDay ? current.day : '');
      } else await S.Sessions.save({ ...current.record, ...current.proposed });
    });
    document.addEventListener('pointercancel', () => {
      drag?.track.querySelector('.drag-preview')?.remove();
      drag = null;
    });
  }
  S.Timeline = {
    track,
    ledger,
    editor,
    splitDialog,
    breakDialog,
    duplicate,
    init,
    suppress: () => suppressClick,
  };
})(window.ST);
