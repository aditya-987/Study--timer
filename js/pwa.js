if (
  window.isSecureContext &&
  (location.protocol === 'https:' || location.protocol === 'http:') &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('Study Timer could not enable offline caching.', error);
  });

  if (
    'Notification' in window &&
    'ServiceWorkerRegistration' in window &&
    'showNotification' in ServiceWorkerRegistration.prototype
  ) {
    installTimerNotification(window.ST);
  }
}

function installTimerNotification(S) {
  const tag = 'study-timer-session';
  const breakTag = 'study-timer-break-reminder';
  let breakId;
  let askedForBreakPermission = false;
  let lastKey;
  let pending = Promise.resolve();

  async function requestPermission() {
    if (Notification.permission === 'granted') return;
    if (await Notification.requestPermission() !== 'granted') {
      throw Error('Allow notifications in Chrome site settings or uncheck the elapsed time option to save.');
    }
  }

  function askForBreakPermission() {
    if (askedForBreakPermission || Notification.permission !== 'default') return;
    askedForBreakPermission = true;
    Notification.requestPermission().catch(() => {
      S.UI.toast('Break reminders will appear inside Study Timer.');
    });
  }

  function showBreakReminder(id, message) {
    if (Notification.permission !== 'granted') return;
    pending = pending.then(async () => {
      const registration = await navigator.serviceWorker.ready;
      const current = S.Storage.read(S.Storage.K.active)?.value;
      if (breakId !== id || current?.id !== id || current.owner !== S.Storage.instance) return;
      await registration.showNotification('Study Timer · Break reminder', {
        body: message,
        icon: './assets/icons/study-timer-192.png',
        tag: breakTag,
        data: { id },
        renotify: true,
      });
    }).catch((error) => console.warn('Could not display break reminder.', error));
  }

  function update() {
    const { active, settings } = S.state;
    if (Notification.permission !== 'granted') {
      lastKey = undefined;
      breakId = undefined;
      return;
    }
    const nextBreak = settings.breakAlerts && active?.type === 'break' ? active.id : null;
    if (breakId !== nextBreak) {
      breakId = nextBreak;
      pending = pending.then(async () => {
        const registration = await navigator.serviceWorker.ready;
        const alerts = await registration.getNotifications({ tag: breakTag });
        for (const alert of alerts) {
          if (alert.data?.id !== breakId) alert.close();
        }
      }).catch((error) => console.warn('Could not clear break reminder.', error));
    }
    const show = settings.timerNotification && !!active;
    if (show && active.owner !== S.Storage.instance) {
      lastKey = undefined;
      return;
    }
    const minutes = show ? Math.max(0, Math.floor((Date.now() - active.start) / 60000)) : 0;
    const key = show ? `${active.id}:${active.start}:${minutes}` : null;
    if (key === lastKey) return;
    lastKey = key;

    // Finish a pending display before replacing or closing it on a transition.
    pending = pending.then(async () => {
      const registration = await navigator.serviceWorker.ready;
      if (key !== lastKey) return;
      // A tab with an open dialog can lag behind a takeover in another tab.
      const stored = S.Storage.read(S.Storage.K.active)?.value;
      if (show && (stored?.id !== active.id || stored.owner !== S.Storage.instance)) return;
      if (!show) {
        if (settings.timerNotification && stored) return;
        const notifications = await registration.getNotifications({ tag });
        for (const notification of notifications) notification.close();
        return;
      }
      const label = active.type === 'break' ? 'On break' : 'Studying';
      const elapsed = minutes < 1 ? 'Less than a minute' : `${minutes} min`;
      await registration.showNotification(`Study Timer · ${label}`, {
        body: `${elapsed} elapsed`,
        icon: './assets/icons/study-timer-192.png',
        tag,
        timestamp: active.start,
        silent: true,
        renotify: false,
      });
    }).catch((error) => {
      console.warn('Could not update the timer notification.', error);
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== S.Storage.K.settings) return;
    try {
      const prefs = S.Sessions.settings(S.Storage.read(event.key)?.value);
      for (const key of ['timerNotification', 'breakAlerts', 'breakReminder', 'repeatBreakAlerts'])
        S.state.settings[key] = prefs[key];
    } catch {
      return;
    }
    update();
  });
  S.TimerNotification = { requestPermission, askForBreakPermission, showBreakReminder, update };
}
