(function (S) {
  'use strict';
  const U = S.U,
    e = U.escape;
  let toastTimer, returnFocus, submitHandler;
  const paths = {
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2M9 1h6"/>',
    settings:
      '<path d="M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z"/><circle cx="12" cy="12" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
    moon: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',
    arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
    coffee:
      '<path d="M4 8h12v7a5 5 0 0 1-10 0V8m10 1h2a3 3 0 0 1 0 6h-2M3 21h16M8 2v3m4-3v3"/>',
    book: '<path d="M12 5v16M3 3c4 0 6 0 9 2 3-2 5-2 9-2v16c-4 0-6 0-9 2-3-2-5-2-9-2z"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  };
  const icon = (name) =>
    `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.clock}</svg>`;
  const button = (label, action, attrs = '', cls = '') =>
    `<button type="button" data-action="${e(action)}" ${attrs} class="${e(cls)}">${label}</button>`;
  const iconButton = (name, label, action, attrs = '') =>
    button(
      icon(name),
      action,
      `title="${e(label)}" aria-label="${e(label)}" ${attrs}`,
      'icon-button ghost'
    );
  const field = (label, name, value = '', type = 'text', extra = '') =>
    `<label>${e(label)}<input name="${e(name)}" type="${e(type)}" value="${e(value)}" ${extra}></label>`;
  const options = (list, value) =>
    list
      .map(
        ([id, label]) =>
          `<option value="${e(id)}" ${String(value) === String(id) ? 'selected' : ''}>${e(label)}</option>`
      )
      .join('');
  const subjectOptions = (value, all = false) =>
    options(
      [
        ...(all ? [['', 'All subjects']] : []),
        ...S.state.data.subjects.map((s) => [
          s.id,
          s.name + (s.archived ? ' (archived)' : ''),
        ]),
      ],
      value
    );
  const progress = (value, total, attrs = '') =>
    `<div class="progress" ${attrs}><span style="width:${Math.min(100, U.percent(value, total))}%"></span></div>`;
  function toast(message, undo = false) {
    const node = document.getElementById('toast');
    if (!node) return;
    node.innerHTML = `<span>${e(message)}</span>${undo ? button('Undo', 'undo', '', 'small') : ''}`;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 6500);
  }
  function dialog(
    title,
    body,
    onSubmit = null,
    { wide = false, save = 'Save changes', footer = '' } = {}
  ) {
    const node = document.getElementById('dialog');
    if (!node.open) returnFocus = document.activeElement;
    submitHandler = onSubmit;
    node.classList.toggle('wide', wide);
    node.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${e(title)}</h2>${iconButton('close', 'Close dialog', 'close')}</div><form id="dialog-form">${body}<p class="form-error error" role="alert"></p>${onSubmit ? `<div class="footer">${footer}${button('Cancel', 'close')}<button class="primary" type="submit">${e(save)}</button></div>` : footer}</form>`;
    if (!node.open) node.showModal();
    node
      .querySelector('input:not([type=hidden]),select,textarea,button')
      ?.focus();
  }
  function close() {
    document.getElementById('dialog').close();
    returnFocus?.isConnected && returnFocus.focus();
  }
  function formError(error) {
    const node = document.querySelector('.form-error');
    if (node) node.textContent = error.message || String(error);
    else toast(error.message || String(error));
  }
  function init() {
    document
      .getElementById('dialog')
      .addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!submitHandler) return;
        const form = event.target;
        if (!form.reportValidity()) return;
        const submit = form.querySelector('[type=submit]');
        if (submit) submit.disabled = true;
        try {
          await submitHandler(new FormData(form), form);
        } catch (error) {
          formError(error);
        } finally {
          if (submit?.isConnected) submit.disabled = false;
        }
      });
  }
  function topicFields(r = {}) {
    const topics = [
      ...new Set(
        S.state.data.sessions
          .filter((s) => s.subject === r.subject && s.topic)
          .map((s) => s.topic)
      ),
    ].slice(-50);
    return `<label>Topic (optional)<input name="topic" list="topics" value="${e(r.topic)}" maxlength="300"></label><datalist id="topics">${topics.map((t) => `<option value="${e(t)}"></option>`).join('')}</datalist><label>Session note (optional)<textarea name="note" maxlength="20000">${e(r.note)}</textarea></label>`;
  }
  S.UI = {
    e,
    icon,
    button,
    iconButton,
    field,
    options,
    subjectOptions,
    progress,
    toast,
    dialog,
    close,
    formError,
    init,
    topicFields,
  };
})(window.ST);
