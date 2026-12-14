(function (S) {
  'use strict';
  const st = S.state,
    U = S.U;
  // Only these local paths are rendered as SVG. Custom symbols remain plain text.
  const icons = new Map([
    ['code', 'Code', 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16'],
    ['terminal', 'Terminal', 'M3 4h18v16H3zM6 9l3 3-3 3m6 0h5'],
    ['cpu', 'Processor', 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3'],
    ['network', 'Networks', 'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4'],
    ['tree', 'Binary tree', 'M10 3h4v4h-4zM3 16h5v5H3zM16 16h5v5h-5zM11 7l-5 9M13 7l5 9'],
    ['stack', 'Stack', 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'],
    ['array', 'Array', 'M2 8h20v8H2zM9 8v8m6-8v8'],
    ['sort', 'Sorting', 'M3 5h9M3 10h6M3 15h3M17 4v16m-4-4 4 4 4-4'],
    ['database', 'Database', 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0'],
    ['bars', 'Analysis', 'M3 3v18h18M8 16v-5m5 5V5m5 11V8'],
    ['trend', 'Trends', 'M2 18l7-8 4 4 9-10M15 4h7v7'],
    ['table', 'Tables', 'M3 4h18v16H3zM3 9h18M3 15h18M10 9v11'],
    ['neural', 'Neural net', 'M3 5h3v3H3zM3 16h3v3H3zM18 5h3v3h-3zM18 16h3v3h-3zM6 7l12 10M6 17 18 7M6 6h12M6 18h12'],
    ['fit', 'Regression', 'M3 20 21 4M5 12h1m4 5h1m2-12h1m4 6h1'],
    ['vision', 'Vision', 'M2 12Q12-3 22 12 12 27 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
    ['robot', 'Robotics', 'M4 7h16v13H4zM12 3v4M9 12v1m6-1v1m-5 4h4M2 11v5m20-5v5'],
    ['bolt', 'Power', 'M14 2 4 14h7l-1 8 10-13h-7z'],
    ['resistor', 'Circuits', 'M1 12h4l2-5 3 10 4-10 3 10 2-5h4'],
    ['wave', 'Signals', 'M2 12C5 1 9 1 12 12S19 23 22 12'],
    ['battery', 'Battery', 'M2 6h17v12H2zM22 10v4M5 12h4m-2-2v4m5-2h4'],
    ['sum', 'Summation', 'M19 7V4H5l8 8-8 8h14v-3'],
    ['integral', 'Calculus', 'M18 4q-5-4-6 8T6 20'],
    ['pi', 'Pi', 'M3 8q1-3 4-3h14M9 5q0 12-3 15M16 5v12q0 4 5 2'],
    ['geometry', 'Geometry', 'M3 20 20 3v17zM15 20v-5h5'],
    ['atom', 'Physics', 'M3 12a9 4 0 1 0 18 0 9 4 0 1 0-18 0M12 3a4 9 0 1 0 0 18 4 9 0 1 0 0-18M12 12h.1'],
    ['flask', 'Chemistry', 'M8 3h8M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8'],
    ['dna', 'Biology', 'M6 2c0 10 12 10 12 20M18 2C18 12 6 12 6 22M7 5h10M9 9h6m-6 6h6m-8 4h10'],
    ['planet', 'Astronomy', 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M4 13c-8 9 5 3 10 1s12-9 5-7'],
  ].map(([id, label, path]) => ['@' + id, { label, path }]));
  function icon(value) {
    const entry = icons.get(value);
    return entry
      ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${entry.path}"/></svg>`
      : S.UI.e(value);
  }
  function iconPicker(value) {
    const custom = !icons.has(value);
    const tiles = Array.from(icons, ([key, entry]) =>
      `<label><input type="radio" name="icon" aria-label="${entry.label}" value="${key}" ${key === value ? 'checked' : ''}>
        <span>${icon(key)}</span></label>`
    ).join('');
    return `<div class="full subject-picker">
      <div class="subject-icon-options" role="group" aria-label="Subject icons">${tiles}</div>
      <details ${custom ? 'open' : ''}><summary>Custom symbol or emoji</summary>
        <input aria-label="Custom symbol or emoji" name="customIcon" maxlength="12" value="${custom ? S.UI.e(value) : ''}">
      </details>
    </div>`;
  }
  function bindPicker() {
    const form = document.getElementById('dialog-form');
    const { color, customIcon } = form.elements;
    const choices = form.querySelector('.subject-icon-options');
    choices.onchange = () => {
      customIcon.value = '';
      customIcon.closest('details').open = false;
    };
    customIcon.oninput = () => {
      const selected = choices.querySelector(':checked');
      if (selected) selected.checked = false;
    };
    function previewColor() {
      choices.style.setProperty('--subject', color.value);
    }
    color.oninput = previewColor;
    previewColor();
  }
  function editor(id = '') {
    const { e, field, dialog, button } = S.UI,
      sub = st.data.subjects.find((s) => s.id === id) || {
        id: '',
        name: '',
        icon: '@code',
        color: '#5c4ee5',
        group: '',
        pinned: false,
      },
      target = S.Sessions.target(id, U.dayKey(Date.now()));
    target.weekly =
      st.data.targets
        .filter((t) => t.subject === id)
        .sort((a, b) => a.effective.localeCompare(b.effective))
        .at(-1)?.weekly ?? target.weekly;
    dialog(
      id ? 'Edit subject' : 'Add a subject',
      `<div class="form-grid">${field('Subject name', 'name', sub.name, 'text', 'required maxlength="120"')}${field('Group / category', 'group', sub.group, 'text', 'list="groups" maxlength="100"')}${iconPicker(sub.icon)}${field('Subject colour', 'color', sub.color, 'color')}<label class="check"><input type="checkbox" name="pinned" ${sub.pinned ? 'checked' : ''}> Pin this subject</label>${field('Daily target · minutes (0 = off)', 'daily', id ? target.daily / 60 : 0, 'number', 'min="0" max="1440"')}${field('Weekly target · hours (0 = off)', 'weekly', id ? target.weekly / 3600 : 0, 'number', 'min="0" max="168" step="0.25"')}</div><datalist id="groups">${st.data.groups.map((g) => `<option value="${e(g)}"></option>`).join('')}</datalist><p class="help" style="margin-top:18px">Daily targets take effect today; weekly targets start next Monday. Earlier target history is retained. Drag subjects to reorder, or use the arrows in Manage subjects.</p>`,
      async (f) => {
        const name = f.get('name').trim();
        const symbol = f.get('icon') || f.get('customIcon').trim();
        if (!symbol) throw Error('Choose an icon or enter a symbol.');
        if (!name) throw Error('Enter a subject name.');
        const result = await S.Storage.commit(
          id ? 'Subject updated' : 'Subject added',
          () => {
            const subject = {
              ...sub,
              id: id || U.uid(),
              name,
              group: f.get('group').trim(),
              icon: symbol,
              color: f.get('color'),
              pinned: f.has('pinned'),
              order: sub.order ?? st.data.subjects.length,
            };
            if (id)
              st.data.subjects = st.data.subjects.map((s) =>
                s.id === id ? subject : s
              );
            else st.data.subjects.push(subject);
            if (subject.group && !st.data.groups.includes(subject.group))
              st.data.groups.push(subject.group);
            S.Sessions.setTarget(
              subject.id,
              +f.get('daily') * 60,
              +f.get('weekly') * 3600
            );
          }
        );
        if (result) S.UI.close();
      },
      {
        save: id ? 'Save subject' : 'Add subject',
        footer: id
          ? button(
              sub.archived ? 'Restore subject' : 'Archive subject',
              'archive-subject',
              `data-id="${e(id)}"`,
              'danger'
            )
          : '',
      }
    );
    bindPicker();
  }
  function manager() {
    const { dialog, e, button } = S.UI;
    dialog(
      'Manage subjects',
      `<div class="stack">${
        st.data.subjects
          .sort((a, b) => a.order - b.order)
          .map(
            (s) =>
              `<div class="manager-row row"><span style="color:${s.color}">${S.Subjects.icon(s.icon)}</span><div class="grow"><strong>${e(s.name)}</strong><p class="help">${e(s.group || 'Ungrouped')}${s.archived ? ' · Archived' : ''}${s.pinned ? ' · Pinned' : ''}</p></div>${button('↑', 'subject-move', `data-id="${e(s.id)}" data-delta="-1" aria-label="Move ${e(s.name)} up"`, 'small')}${button('↓', 'subject-move', `data-id="${e(s.id)}" data-delta="1" aria-label="Move ${e(s.name)} down"`, 'small')}${button('Edit', 'edit-subject', `data-id="${e(s.id)}"`, 'small')}</div>`
          )
          .join('') ||
        '<p class="empty">Add your first subject to start studying.</p>'
      }${button('+ Add subject', 'add-subject', '', 'primary')}</div>`,
      null,
      { wide: true }
    );
  }
  function archive(id) {
    return S.Storage.commit('Subject archive updated', () => {
      const sub = S.subject(id);
      sub.archived = !sub.archived;
    }).then((ok) => {
      if (ok) S.UI.close();
    });
  }
  function reorder(id, beforeId) {
    return S.Storage.commit('Subjects reordered', () => {
      const list = [...st.data.subjects].sort((a, b) => a.order - b.order),
        from = list.findIndex((s) => s.id === id),
        to = list.findIndex((s) => s.id === beforeId);
      if (from < 0 || to < 0) return;
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      list.forEach((s, i) => (s.order = i));
    });
  }
  function move(id, delta) {
    const list = [...st.data.subjects].sort((a, b) => a.order - b.order),
      at = list.findIndex((s) => s.id === id),
      next = list[at + delta];
    if (next) return reorder(id, next.id).then(() => manager());
  }
  function choose() {
    const { dialog, button, e } = S.UI;
    dialog(
      st.active ? 'Switch subject' : 'Start studying',
      `<div class="stack">${
        st.data.subjects
          .filter((s) => !s.archived)
          .map((s) =>
            button(
              `${S.Subjects.icon(s.icon)} &nbsp; ${e(s.name)}`,
              'start',
              `data-id="${e(s.id)}"`
            )
          )
          .join('') || button('Add a subject', 'add-subject')
      }</div>`
    );
  }
  S.Subjects = { icon, editor, manager, archive, reorder, move, choose };
})(window.ST);
