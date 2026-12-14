(function (S) {
  'use strict';
  S.VERSION = '3.1.0';
  S.SCHEMA = 3;
  S.defaultShortcuts = {
    pause: 'Space',
    end: 's',
    switch: 'n',
    fullscreen: 'f',
    overview: '1',
    activity: '2',
    patterns: '3',
    progress: '4',
    undo: 'Ctrl+z',
  };
  S.defaults = () => ({
    theme: 'light',
    mini: true,
    miniCollapsed: false,
    tabTitle: true,
    dailyTarget: 0,
    weeklyTarget: 0,
    sessionReminders: true,
    timerNotification: false,
    breakAlerts: true,
    breakReminder: 60,
    repeatBreakAlerts: false,
    longReminder: 0,
    sound: false,
    recoveryHours: 12,
    zoom: 1,
    snap: 5,
    gaps: true,
    timelineView: 'day',
    range: '7d',
    rangeStart: S.U.dayKey(Date.now()),
    rangeEnd: S.U.dayKey(Date.now()),
    insightSubjects: [],
    insightGroup: '',
    pageContexts: {},
    collapsed: [],
    lastSubject: '',
    lastTopic: '',
    backupDays: 7,
    backupDismissed: 0,
    lastBackup: 0,
    reasons: [
      'Toilet',
      'Snack / Water',
      'Meals',
      'Rest',
      'Phone',
      'Distracted',
      'Other',
    ].map((label) => ({ id: S.U.uid(), label, archived: false })),
    recentReasons: [],
    lastExportRequested: 0,
    shortcuts: { ...S.defaultShortcuts },
  });
  S.emptyData = () => ({
    schemaVersion: 3,
    revision: '',
    savedAt: 0,
    sessions: [],
    subjects: [],
    groups: [],
    targets: [],
  });
  S.state = {
    data: S.emptyData(),
    settings: S.defaults(),
    active: null,
    activeRevision: '',
    revision: '',
    settingsRevision: '',
    page: 'overview',
    day: S.U.dayKey(Date.now()),
    month: S.U.dayKey(Date.now()).slice(0, 7) + '-01',
    focus: false,
    undo: [],
    generation: 0,
    dirty: false,
    error: '',
    blocked: false,
    foreign: false,
    leaseAvailable: true,
    subjectSearch: '',
    timeline: {
      subject: '',
      type: '',
      group: '',
      query: '',
      from: '',
      to: '',
      fit: false,
      offset: 0,
    },
    reminded: new Set(),
    unsaved: { history: false, active: false, settings: false },
  };
  S.subject = (id) =>
    S.state.data.subjects.find((s) => s.id === id) || {
      id,
      name: id || 'Unassigned',
      icon: '◌',
      color: '#777777',
      group: '',
    };
  S.invalidate = () => {
    S.state.generation++;
    S.Analytics?.clear();
  };
})(window.ST);
