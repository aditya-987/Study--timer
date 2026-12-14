(function (S) {
  'use strict';
  function normalize(value) {
    let key = String(value || '').trim();
    if (!key) return '';
    if (key.toLowerCase() === 'space') return 'Space';
    if (/^ctrl\+z$/i.test(key)) return 'Ctrl+z';
    if (key.length === 1 && /^[a-z0-9]$/i.test(key)) return key.toLowerCase();
    throw Error(
      'Use one letter or number, Space, Ctrl+z, or leave the field empty. Browser shortcuts are reserved.'
    );
  }
  function init() {
    document.addEventListener('keydown', (event) => {
      if (event.repeat || event.isComposing) return;
      if (event.key === 'Escape') {
        if (document.getElementById('dialog').open) return;
        if (S.state.focus) {
          S.state.focus = false;
          S.App.render();
        }
        return;
      }
      if (
        event.target.closest('input,textarea,select,[contenteditable=true],.range-date-popup') ||
        document.getElementById('dialog').open
      )
        return;
      if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey &&
          (event.target === document.body || event.target.id === 'main')) {
        const timeline = document.querySelector('.activity-page .period-timeline');
        const control = timeline?.querySelector('[data-field="view"]');
        if (control) {
          event.preventDefault();
          const header = document.getElementById('header');
          const top = timeline.getBoundingClientRect().top + window.scrollY - header.offsetHeight - 10;
          window.scrollTo({ top, behavior: 'instant' });
          control.focus({ preventScroll: true });
          return;
        }
      }
      if (
        (event.key === 'Enter' || event.code === 'Space') &&
        event.target.matches('[role=button][data-action]')
      ) {
        event.preventDefault();
        event.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return;
      }
      if (event.altKey || event.metaKey) return;
      const key = event.ctrlKey
          ? 'Ctrl+' + event.key.toLowerCase()
          : event.code === 'Space'
            ? 'Space'
            : event.key.toLowerCase(),
        action = Object.keys(S.state.settings.shortcuts).find(
          (k) => S.state.settings.shortcuts[k] === key
        );
      if (!action || (key === 'Space' && event.target.closest('button,a,summary')))
        return;
      event.preventDefault();
      const handlers = {
        pause: () => S.Timer.pause(),
        end: () => S.Timer.endDialog(),
        switch: () => S.Subjects.choose(),
        fullscreen: () => S.Timer.fullscreen(),
        overview: () => S.App.navigate('overview'),
        activity: () => S.App.navigate('activity'),
        patterns: () => S.App.navigate('patterns'),
        progress: () => S.App.navigate('progress'),
        undo: () => S.Sessions.undo(),
      };
      handlers[action]?.();
    });
  }
  S.Shortcuts = { init, normalize };
})(window.ST);
