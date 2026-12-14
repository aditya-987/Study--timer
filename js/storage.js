/* Only this module writes runtime localStorage. History, preferences and active timer are independent.
   A history checkpoint makes a completed timer transition recoverable after a crash between writes. */
(function (S) {
  'use strict';
  const K = {
    data: 'studytimer_v3_data',
    active: 'studytimer_v3_active',
    settings: 'studytimer_v3_settings',
    lease: 'studytimer_v3_lease',
  };
  let instance = S.U.uid(),
    queue = Promise.resolve(),
    channel;
  // Each document gets a distinct owner, including Chrome's Duplicate tab action.
  const read = (key) => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  };
  function fail(error, domain = 'history') {
    S.state.unsaved[domain] = true;
    S.state.error = `Latest changes could not be saved: ${error.message}. Keep this page open and export JSON now.`;
    S.state.dirty = true;
    S.App?.alerts();
  }
  function clearFailure(domain) {
    S.state.unsaved[domain] = false;
    S.state.dirty = Object.values(S.state.unsaved).some(Boolean);
    if (!S.state.dirty) S.state.error = '';
  }
  function load() {
    const st = S.state;
    try {
      const data = read(K.data),
        active = read(K.active),
        prefs = read(K.settings);
      if (data) {
        st.data = S.Sessions.normalize(data);
        st.revision = data.revision || '';
      }
      if (prefs) {
        st.settings = S.Sessions.settings(prefs.value);
        st.settingsRevision = prefs.revision;
      } else {
        const theme = localStorage.getItem('studytimer_theme');
        if (['dark', 'light'].includes(theme)) st.settings.theme = theme;
      }
      st.activeRevision = active?.revision || '';
      st.active = active?.value || null;
      if (data?.checkpoint && active?.historyRevision !== st.revision)
        st.active = data.checkpoint.active;
      // A previously saved ID wins over a stale active entry, including legacy interrupted commits.
      if (st.active && st.data.sessions.some((r) => r.id === st.active.id))
        st.active = null;
      if (st.active)
        st.active = S.Sessions.normalizeActive(st.active, st.data.subjects);
      st.page = 'overview';
      st.focus = false;
    } catch (error) {
      st.blocked = true;
      st.error = `Stored data could not be read. It has not been overwritten. Export recovery data in Settings, then restore a valid JSON backup. ${error.message}`;
    }
    refreshLease();
  }
  function assertFresh() {
    if (S.state.blocked)
      throw Error(
        'Storage is protected after a read error. Restore a validated backup first.'
      );
    if (
      (read(K.data)?.revision || '') !== S.state.revision ||
      (read(K.active)?.revision || '') !== S.state.activeRevision
    ) {
      throw Error(
        'Another tab has newer data. Export unsaved changes, then reload this page before editing.'
      );
    }
  }
  function lock(work) {
    const task = async () => {
      try {
        if (navigator.locks?.request)
          return await navigator.locks.request('study-timer-v3-write', work);
        return await work();
      } catch (error) {
        S.UI?.formError(error);
        S.UI?.toast(error.message);
        return false;
      }
    };
    const result = queue.then(task, task);
    queue = result.catch(() => {});
    return result;
  }
  function persistActive() {
    const revision = S.U.uid();
    localStorage.setItem(
      K.active,
      JSON.stringify({
        revision,
        historyRevision: S.state.revision,
        value: S.state.active,
      })
    );
    S.state.activeRevision = revision;
  }
  function commit(
    label,
    mutate,
    { undo = true, timer = false, allowBlocked = false } = {}
  ) {
    return lock(async () => {
      if (allowBlocked) {
        try {
          S.state.revision = read(K.data)?.revision || '';
        } catch {
          S.state.revision = '';
        }
        try {
          S.state.activeRevision = read(K.active)?.revision || '';
        } catch {
          S.state.activeRevision = '';
        }
      } else assertFresh();
      if (timer) assertOwner();
      const before = undo ? { data: S.U.clone(S.state.data), label } : null;
      mutate(S.state);
      if (before) {
        S.state.undo.push(before);
        if (S.state.undo.length > 15) S.state.undo.shift();
      }
      S.invalidate();
      const revision = S.U.uid(),
        savedAt = Date.now();
      const payload = {
        ...S.state.data,
        revision,
        savedAt,
        checkpoint: { active: S.state.active },
      };
      try {
        localStorage.setItem(K.data, JSON.stringify(payload));
        S.state.data = payload;
        S.state.revision = revision;
        clearFailure('history');
        try {
          persistActive();
          clearFailure('active');
        } catch (error) {
          fail(error, 'active');
        }
        S.state.blocked = false;
        channel?.postMessage({ revision });
        S.Backup?.schedule();
      } catch (error) {
        fail(error);
      }
      S.App?.render();
      S.UI?.toast(
        S.state.dirty ? 'Change kept in memory. Export JSON now.' : label,
        undo
      );
      return !S.state.dirty;
    });
  }
  function active(mutate, { takeover = false } = {}) {
    return lock(async () => {
      assertFresh();
      if (!takeover) assertOwner();
      mutate(S.state);
      S.invalidate();
      try {
        persistActive();
        clearFailure('active');
        channel?.postMessage({ active: true });
        S.Backup?.schedule();
      } catch (error) {
        fail(error, 'active');
      }
      refreshLease();
      S.App?.render();
      return !S.state.dirty;
    });
  }
  function prefs(patch, { replace = false } = {}) {
    Object.assign(S.state.settings, patch);
    try {
      const stored = replace ? null : read(K.settings);
      if (stored && stored.revision !== S.state.settingsRevision)
        S.state.settings = { ...S.Sessions.settings(stored.value), ...patch };
      const revision = S.U.uid();
      localStorage.setItem(
        K.settings,
        JSON.stringify({ revision, value: S.state.settings })
      );
      S.state.settingsRevision = revision;
      clearFailure('settings');
      S.Backup?.schedule();
      return true;
    } catch (error) {
      fail(error, 'settings');
      return false;
    }
  }
  function assertOwner() {
    const current = read(K.active)?.value;
    if (current && current.owner !== instance)
      throw Error(
        'Another tab owns this timer. Use Take over timer before changing it.'
      );
    if (S.state.active && S.state.active.owner !== instance)
      throw Error('Take over this recovered timer before changing it.');
  }
  function refreshLease() {
    try {
      const lease = read(K.lease);
      S.state.foreign = Boolean(
        S.state.active && S.state.active.owner !== instance
      );
      if (S.state.active?.owner === instance)
        localStorage.setItem(
          K.lease,
          JSON.stringify({ owner: instance, at: Date.now() })
        );
      S.state.otherAlive = Boolean(
        lease && lease.owner !== instance && Date.now() - lease.at < 25000
      );
    } catch {
      S.state.leaseAvailable = false;
    }
  }
  function sync() {
    if (S.state.dirty || document.getElementById('dialog')?.open) {
      S.App?.alerts();
      return;
    }
    try {
      const data = read(K.data),
        active = read(K.active);
      if (
        (data?.revision || '') !== S.state.revision ||
        (active?.revision || '') !== S.state.activeRevision
      ) {
        load();
        S.state.undo = [];
        S.invalidate();
        S.App?.render();
      }
    } catch (error) {
      fail(error);
    }
  }
  function startCoordination() {
    try {
      channel = new BroadcastChannel('study-timer-v3');
      channel.onmessage = sync;
    } catch {}
    window.addEventListener('storage', (e) => {
      if ([K.data, K.active].includes(e.key)) sync();
    });
    setInterval(() => {
      refreshLease();
      S.App?.alerts();
    }, 10000);
    window.addEventListener('beforeunload', (e) => {
      if (S.state.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }
  function claimBreakReminder(active, dueMinutes) {
    const key = 'studytimer_v3_break_alert';
    try {
      const current = read(K.active)?.value;
      if (current?.id !== active.id || current.owner !== instance) return false;
      const previous = read(key);
      if (previous?.id === active.id && previous.dueMinutes >= dueMinutes) return false;
      localStorage.setItem(key, JSON.stringify({ id: active.id, dueMinutes }));
    } catch {
      // The in-memory reminder set still prevents duplicates in this window.
    }
    return true;
  }
  function usage() {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        bytes += 2 * (key.length + (localStorage.getItem(key) || '').length);
      }
    } catch {}
    return { bytes, ratio: bytes / (5 * 1024 * 1024) };
  }
  S.Storage = {
    claimBreakReminder,
    K,
    instance,
    read,
    load,
    commit,
    active,
    prefs,
    lock,
    refreshLease,
    startCoordination,
    usage,
    fail,
    sync,
  };
})(window.ST);
