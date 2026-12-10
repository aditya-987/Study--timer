(function (S) {
  'use strict';
  const st = S.state,
    U = S.U;
  function editor(id = '') {
    const { e, field, dialog, button } = S.UI,
      sub = st.data.subjects.find((s) => s.id === id) || {
        id: '',
        name: '',
        icon: '⌘',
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
      `<div class="form-grid">${field('Subject name', 'name', sub.name, 'text', 'required maxlength="120"')}${field('Group / category', 'group', sub.group, 'text', 'list="groups" maxlength="100"')}${field('Icon or symbol', 'icon', sub.icon, 'text', 'maxlength="12" required')}${field('Subject colour', 'color', sub.color, 'color')}${field('Daily target · minutes (0 = off)', 'daily', id ? target.daily / 60 : 0, 'number', 'min="0" max="1440"')}${field('Weekly target · hours (0 = off)', 'weekly', id ? target.weekly / 3600 : 0, 'number', 'min="0" max="168" step="0.25"')}<label class="check"><input type="checkbox" name="pinned" ${sub.pinned ? 'checked' : ''}> Pin this subject</label></div><datalist id="groups">${st.data.groups.map((g) => `<option value="${e(g)}"></option>`).join('')}</datalist><p class="help" style="margin-top:18px">Daily targets take effect today; weekly targets start next Monday. Earlier target history is retained. Drag subjects to reorder, or use the arrows in Manage subjects.</p>`,
      async (f) => {
        const name = f.get('name').trim();
        if (!name) throw Error('Enter a subject name.');
        const result = await S.Storage.commit(
          id ? 'Subject updated' : 'Subject added',
          () => {
            const subject = {
              ...sub,
              id: id || U.uid(),
              name,
              group: f.get('group').trim(),
              icon: f.get('icon'),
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
              `<div class="manager-row row"><span style="color:${s.color}">${e(s.icon)}</span><div class="grow"><strong>${e(s.name)}</strong><p class="help">${e(s.group || 'Ungrouped')}${s.archived ? ' · Archived' : ''}${s.pinned ? ' · Pinned' : ''}</p></div>${button('↑', 'subject-move', `data-id="${e(s.id)}" data-delta="-1" aria-label="Move ${e(s.name)} up"`, 'small')}${button('↓', 'subject-move', `data-id="${e(s.id)}" data-delta="1" aria-label="Move ${e(s.name)} down"`, 'small')}${button('Edit', 'edit-subject', `data-id="${e(s.id)}"`, 'small')}</div>`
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
              `${e(s.icon)} &nbsp; ${e(s.name)}`,
              'start',
              `data-id="${e(s.id)}"`
            )
          )
          .join('') || button('Add a subject', 'add-subject')
      }</div>`
    );
  }
  S.Subjects = { editor, manager, archive, reorder, move, choose };
})(window.ST);
