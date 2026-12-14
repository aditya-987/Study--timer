# Study Timer

Open **index.html in Google Chrome**. The application runs directly from `file://`; it needs no internet, server, installation, framework, Node, or build step. Keep `index.html`, `css`, `js`, and `assets` together. If double-clicking opens another browser, choose **Open with → Google Chrome**, or set Chrome as Windows' default for `.html` files.

The original **study-timer.html** and **study-timer-backup-2026-12-08.json** are unchanged and remain available for recovery.

## Install from GitHub Pages

Open the HTTPS GitHub Pages site in Chrome while online. Use **Install Study Timer** from the desktop address bar or use **Add to Home screen → Install** from the Chrome menu on Android. Once the service worker finishes caching the app, you can reopen it offline. An installed app shares records and settings with the hosted site in the same Chrome profile. The `file://` copy uses its own browser storage.

GitHub Pages publishes the static app from the repository root, including `manifest.webmanifest`, `sw.js`, `js/pwa.js`, and both PWA icons in `assets/icons/`. When releasing changes to app files listed in `sw.js`, update the precache list as needed and bump the cache version. Close open Study Timer windows and tabs to let a downloaded update activate.

### Windows

Open the GitHub Pages site in Chrome and choose **⋮ → Cast, save, and share → Install page as app**. Right-click the running app on the Windows taskbar and choose **Pin to taskbar**. On supported browsers, launching Study Timer again focuses its existing window. Chrome controls the window size. The local Windows launcher explicitly maximizes the window.

To move from the local shortcut, finish any active session and export a JSON backup from the local app. In the installed app, open **Settings → Data & storage → Import JSON**, review the preview, and choose **Merge**. Verify the totals before switching over. Later changes stay on the device and browser profile where you made them.

## Migrate your existing history

1. Open the original `study-timer.html` and export a fresh JSON backup. Save it somewhere safe.
2. Open `index.html`. Choose **Settings → Data & storage → Import JSON**.
3. Review the counts, duration totals, date range, duplicates, and overlaps. Choose **Merge** to retain existing new-app records, or explicitly confirm **Replace**. Replacement requests a download of the previous dataset first.
4. For conflicts, keep existing edited records/subject metadata or explicitly use imported values. Overlaps can be preserved for manual correction or incoming overlapping entries can be skipped. No overlap is silently deleted.
5. Verify counts and totals in **Data & storage**. Use **Activity → Period → All time** to inspect the migrated history, and click calendar dates to review individual days. Existing v3 users can simply reopen `index.html`; this redesign requires no data migration.
6. Export a new JSON backup. Keep the original backup until you are satisfied with the migration.

The supplied December 8 backup contains **675 sessions: 409 study and 266 break records; five subjects**. Its session records total **1,130,690 study seconds (314h 4m 50s)** and **1,039,043 break seconds (288h 37m 23s)**. It contains **five overlapping pairs**, which the import preview reports. Original records and session exports retain those intervals. Analytics counts overlapping time once, assigning it to the earliest-starting record (record ID breaks ties), before applying subject filters. Consequently analytics totals can be lower than the sum of original records. Review overlaps in Activity's Day editor. No record is altered by this accounting rule.

Chrome may give different storage scopes to `study-timer.html`, `index.html`, another folder, or another profile. The new app never clears or overwrites `studytimer_v2`. If that key happens to be visible, it offers a migration preview instead of silently importing it.

## Daily use

- **Overview:** one-click Start, subject groups, pinned subjects, search, today’s totals, subject goals, weekly progress, recent activity, and Continue last session. The small `+` beside a subject opens optional topic/note/target fields before starting. Drag subjects to reorder, or use Manage subjects’ arrows.
- **Focus:** a timestamp-based stopwatch, live subject/day totals, topic, note, session target, break, end, switch, and fullscreen controls. Navigation stays available. Leaving focus keeps the timer running and shows the collapsible mini timer.
- **Breaks:** choose an existing, recent, or custom reason. Resume, switch subjects, or end. Ending explicitly offers **Save break & end** or **Discard final break**. Inactivity is never counted as a break.
- **Recovery:** refresh or close Chrome and elapsed time is reconstructed from the saved start timestamp. Each new document requests takeover of a recovered timer. Long recovered sessions then offer continue, adjusted start, manually selected end, or confirmed discard. Nothing depends on JavaScript running while Chrome is closed or asleep.
- **Subjects:** edit name, icon, colour, group, pinning and optional daily/weekly targets. Archive instead of deleting; archived subjects remain in history, filters and analytics and can be restored through Manage subjects.
- **Targets:** daily changes take effect today; weekly changes take effect the following Monday. Previous goal history stays intact. Zero disables a target. Session targets are stopwatch milestones, never countdowns or automatic stop rules.

## Timeline and history

Study days run **5 AM–5 AM in the computer’s local timezone**. Monday at 2 AM belongs to Sunday. Sessions spanning 5 AM remain single records; their duration is apportioned between logical days. Weeks run Monday–Sunday.

Click an entry to edit dates, type, subject, topic, note or break reason. Drag to move; drag its upper/lower edge to resize. Drag empty space or click a gap to add a past record. Exact date/time inputs provide an alternative to dragging. Choose 1-, 5-, or 15-minute snapping in Settings. Short entries remain accessible in the session list.

The editor includes split, merge, insert forgotten break, duplicate at new times, and delete. A forgotten break splits the study record around it. Merge requires exactly touching intervals, matching subject/type, and matching reasons for breaks; distinct topics and notes are combined. Change the type field to convert study/break records. Save detail edits before using the other editor actions.

New and edited entries cannot overlap other history or the active timer, end in the future, or have non-positive duration. There is no inconsistent four/eight-hour edit cap. Imported overlaps are reported and retained only according to your import choice. The timeline displays overlapping records in separate lanes. Editing an active block opens its active details, not a historical editor.

In Activity's Period mode, expand Session history to search subject, topic, note and reason, or filter by topic and session type. Choose All time to search the complete history. Records are grouped by logical day and paginated in batches of 60. Day mode includes a compact list and the full editor with fit, full-day reset, zoom, date picker, Today, and Jump to now. Undo retains the latest 15 applicable modifications during the current visit; timer transitions and imports are not undoable.

## Activity, Patterns and Progress

**Activity — what did I do?** The monthly green calendar is the historical navigator. A dot marks today, an outline marks the selected day, and underlines mark the selected period. Empty dates are selectable. Browsing months or jumping to a year/month does not change the data selection. Today, View this month and View selected week are explicit actions. Clicking any date opens its summary, subjects, breaks, goals and editable timeline together. Back to Period restores the preceding period and its filters.

Period mode supports current/previous week and month, rolling 7/14/30/90 days, all time and custom dates. It defaults to a detailed day for one day, a shared-axis calendar grid for 2–7 days, daily strips for 8–31 days, and aggregate charts for larger ranges. You can override the visualization; grids page seven days at a time and strips page 31. Both use the 5 AM boundary, subject colours, neutral hatched breaks, blank untracked time and session drill-down. Aggregate bars group by actual calendar weeks/months and open the corresponding period. Secondary metrics and session history expand on demand.

**Patterns — how do I generally study?** Defaults to the last 30 days. The weekday/hour heatmap offers averages or totals and allocates actual hourly overlap. Session duration buckets offer counts, percentages or total time, with mean and median. Subject allocation and break breakdown switch among duration, share, frequency and mean duration. Weekday averages include zero-activity occurrences. First-start averages are measured from 5 AM, so after-midnight study is handled correctly. Breaks have neutral styling.

**Progress — how am I doing compared to before?** Daily, weekly (default), monthly and custom comparisons show both exact ranges and measured timestamp cutoffs. Equivalent elapsed durations are the default; a partial Wednesday is compared through the same elapsed point in the previous period. Shorter calendar months constrain both windows and are labelled. Turn off equivalent duration to compare full calendar periods. Custom ranges can specify a previous range or use the preceding equal number of days. Changes are neutral; focus changes use percentage points and zero baselines never show infinity.

Study trends offer daily/weekly/monthly aggregation, seven- or thirty-day rolling averages, target references and keyboard-accessible drill-down. History length is independent and explicitly labelled (30/90/180/365 days ending at the selected anchor, no later than today). Weekly references use full weekly targets where configured. Consistency includes active-day frequency, weekly totals and daily variation. A single behavioural chart switches metrics. Distraction-related break duration is available only if reasons carry an explicit `distraction: true` classification; the app never infers that classification from reason names.

Goals show current overall and subject daily/weekly progress plus historical completion. Overall goals always use all subjects; filtered comparisons never silently evaluate an overall goal against a subset. Effective target dates are retained. Unconfigured days and incomplete days/weeks are excluded from completed-goal denominators; incomplete periods are labelled in progress. If there are no applicable targets, one compact Configure goals action replaces empty goal cards.

**Independent filters:** Activity, Patterns and Progress remember their own contexts across navigation and restart, in existing settings storage. The searchable subject picker supports all, none, individual and multiple selections, including archived subjects. Subject and group filters intersect. Associated breaks follow the same subject filter; unassigned breaks are never assigned to a selected subject. Activity session-type/search/topic filters apply to timelines and history, while summaries and charts retain their labelled date/subject scope. Overview always uses today. Cross-page chart drill-down carries the source subject/group filter into Activity and preserves the source page's context.

Focus ratio remains **study / (study + recorded breaks)**. It does not measure learning quality. Untracked time is separate and Day mode labels its all-subject scope. Calendar-day averages include zero-study days; active-day averages do not. Sessions touching a range count once and durations are clipped. Calendar-week/month presets include their entire labelled dates; use rolling ranges for averages through today. Active time appears in charts at refresh; today's Activity summary and timer update live without rebuilding historical charts. Only the visible page renders. The shared day index and summary cache invalidate when history or targets change.

## Storage, backups and portability

Runtime data stays in localStorage in the current Chrome profile. History, active state and preferences use separate `studytimer_v3_*` keys. Display ticks never serialize history or save elapsed counters. Meaningful edits save immediately. A history checkpoint makes timer transitions recoverable if the browser stops between the history and active-state writes. Stable session IDs prevent recovered sessions being finalized twice.

Settings displays record counts, estimated UTF-16 localStorage usage against an approximate 5 MiB allowance, last history save, and last successful/confirmed backup. Quotas vary. At 75%/90% estimated usage, warnings appear. Failed writes retain changed data in memory, show an error, and offer immediate export. **Keep the page open, export JSON, and resolve the storage problem before reloading.** No history is automatically removed. Corrupt stored data is protected; a raw recovery export is available before explicitly replacing it with a validated backup.

**Manual JSON:** Settings → Data & storage → Export JSON. JSON contains subjects, groups, archives, target history, topics, notes, reasons, preferences, active state, schema version and creation timestamp. Chrome does not expose download completion; check the saved file, then use **Backup → Confirm downloaded backup** to record success. Import through the preview to restore. CSV is for analysis, not full restoration.

**Linked JSON:** Settings → Backup → Link backup file or Create backup file. Select a JSON file and grant permission. Existing contents are validated and shown before overwrite; a copy is downloaded before the first authorized overwrite. You can preview restoration instead. The file may be in a user-selected Drive/OneDrive-synced folder; this application itself performs no cloud synchronization.

Linked writes are queued and serialized after meaningful changes, with localStorage still primary. File contents are checked before writing; unexpected external edits stop automatic writes until you relink and review. An empty history cannot replace a populated backup. A denied permission or failed write never advances the successful-backup timestamp. Backup Now requests permission when needed. Restore previews the linked file; Disconnect stops future writes. IndexedDB is used only to remember the file handle and its last observed signature. The native picker, permissions and handle persistence depend on Chrome and the `file://` context; manual import/export is always the fallback.

**Move folders/computers:** export and verify JSON first, copy the entire app folder, open the new `index.html`, import the backup, compare counts/durations, then relink the backup file. Clearing browser data, using a different profile, or moving/renaming the app can hide/remove localStorage data.

**Multiple tabs:** revision checks, Web Locks where available, storage events, owner IDs and BroadcastChannel coordinate instances sharing storage. A takeover keeps the same active ID/start while making the other tab read-only for that timer. Stale writes are rejected; safely synchronized tabs reload current state. These mechanisms cannot guarantee coordination across different file storage scopes, profiles, or computers. Keep one tracking tab open.

**CSV:** defaults to the active page's date range and subject/group filters, with a session-type option. You can still choose complete history, all subjects or an explicit subject selection, and session/daily/subject/break formats. Progress export uses the labelled calendar dates, not the partial comparison cutoff; the dialog states this. Session CSV retains whole original intervals touching the range; daily CSV splits at 5 AM and uses the same overlap accounting as charts. Files include a UTF-8 BOM, quoted fields, escaped quotes/multiline notes, and protection against spreadsheet formula injection. Active timers remain excluded from CSV history.

## Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Take a break / resume |
| S | End session with confirmation |
| N | Choose/switch subject |
| F | Fullscreen focus |
| 1 / 2 / 3 / 4 | Overview / Activity / Patterns / Progress |
| Escape | Close dialog or leave focus; Chrome handles exiting fullscreen |
| Ctrl+Z | Undo applicable modification |

Change or disable individual shortcuts in Settings. Existing Timeline/Insights bindings are retained for Activity/Patterns. If key 4 was already assigned elsewhere, Progress starts unassigned. Shortcuts do not intercept typing, editable fields, or repeated keydown events. Enter or Space activates focused chart points. Browser/system key combinations remain reserved; configurable keys are letters, digits, Space and Ctrl+Z. These are page-local shortcuts, not system-wide hotkeys.

## Source structure

| File(s) | Responsibility |
|---|---|
| `index.html` | Shell and ordered traditional deferred scripts; no modules, fetch or build |
| `css/base.css`, `layout.css` | Theme variables, shared controls, dashboard, focus and settings |
| `css/timeline.css`, `insights.css`, `analytics-pages.css` | Editor, shared native chart styles and responsive analytics page layouts |
| `js/utils.js`, `state.js` | Shared date/format functions, defaults, single application state |
| `js/storage.js` | localStorage writes, revisions, checkpoints, failure reporting and coordination |
| `js/sessions.js` | Schema migration/validation, overlap rules, editing operations, undo and targets |
| `js/timer.js` | Timestamp stopwatch, transitions, recovery, mini timer, title and local reminders |
| `js/subjects.js`, `dashboard.js` | Subject tools and overview rendering |
| `js/timeline.js` | Shared historical editor, pointer interaction, day track and session ledger |
| `js/analytics.js` | Cached day index, shared aggregations, logical-day/hour allocations |
| `js/charts.js` | Shared CSS/SVG charts, calendar, distribution, trend and calendar aggregation |
| `js/filters.js` | Independent persisted contexts, searchable subject selection and scoped ranges |
| `js/activity.js`, `patterns.js`, `progress.js` | Active-page renderers and historical navigation |
| `js/comparisons.js` | Exact comparison windows, neutral differences and goal denominators |
| `js/backup.js` | JSON migration preview/merge, downloads, CSV, optional linked file |
| `js/settings.js`, `shortcuts.js` | Preferences and keyboard bindings |
| `js/ui.js`, `app.js` | Shared dialog/form helpers, delegated events, view orchestration |
| `study-timer.ico`, `assets/icons/` | Original multiresolution Windows icon, exact PNG frames, and matching vector favicon |
| `setup-shortcut.ps1`, `scripts/WindowsShell.cs` | One-time Windows shortcut setup and Shell property interop |
| `tests/` | Developer-only regression scripts and saved test evidence |

All runtime code lives under the `window.ST` namespace inside closures. Add date logic to `utils.js`, record mutations to `sessions.js`, and writes to `storage.js`; avoid recalculating durations differently in individual views. After changing historical data, invalidate the in-memory analytics cache. UI actions use the delegated registry in `app.js`; navigation must never modify the active timer. No external assets are necessary; typography uses local system fonts.

## Validation and limits

See [TESTING.md](TESTING.md) for checks actually run, performance measurements, and remaining manual scenarios. The Node scripts in `tests` are optional development tools only, never a launch requirement.

Real laptop sleep/hibernation and native file-picker permission behavior have not been exercised. Sound/fullscreen availability is controlled by Chrome. File storage scopes, cross-tab messaging and file-handle permissions are browser-dependent. System-clock or timezone changes can change elapsed-time interpretation; use recovery/timeline edits to correct such a session. The app intentionally does not infer inactivity or automatically stop tracking.

## Windows taskbar shortcut (Chrome App Mode)

From PowerShell in the project folder, run as your normal Windows user:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup-shortcut.ps1
```

`-ExecutionPolicy Bypass` applies only to this PowerShell process; it does not change the system execution policy. No administrator privileges are needed. Keep `scripts/WindowsShell.cs` with the project.

The script locates installed Chrome, resolves the current absolute `index.html` file URL, and reuses Chrome's most recently used **existing** profile. It records `--profile-directory` in the shortcut so another profile becoming the most recently used cannot silently change this shortcut's identity or storage. To choose the existing profile containing your study history, use `-ProfileDirectory "Profile 5"` (substitute your actual profile directory). This is not a new or separate profile. The script refuses nonexistent profiles and never passes `--user-data-dir`.

Setup opens an app window and reads `System.AppUserModel.ID` with `SHGetPropertyStoreForWindow` / `IPropertyStore`. It writes that exact value to a new Shell Link using `IShellLinkW`, `IPropertyStore` and `IPersistFile`, assigns the original ICO, and reads the saved properties back. It then gracefully closes only its own measurement window and launches the saved shortcut to compare the new window's ID. It never computes, guesses, or assigns an ID to Chrome's window. Chrome can forward launches to an existing process, so setup enumerates windows belonging to the installed Chrome executable rather than trusting the launcher's process ID.

Run setup without opening other Chrome windows during measurement. Multiple candidate windows, missing Shell IDs, profile prompts, and failed verification produce explicit errors rather than guessed identities. An existing generated shortcut is backed up when replaced. An interrupted/failed setup may leave its app window open; close that window before retrying.

The new desktop shortcut is **Study Timer (Chrome App)**. To finish:

1. Close Study Timer windows when ready. Keep using the same profile that holds your history.
2. Unpin the **old** Study Timer taskbar entry. It is a separate stored shortcut and is not updated by setup.
3. Right-click the **new desktop shortcut**, choose **Show more options** if necessary, and **Pin to taskbar**. Pin this shortcut rather than a generic Chrome entry.
4. Click the new pin with all Study Timer windows closed. Check that its running indicator stays under that pin and no second app entry appears. Close and repeat once.

Use `-Destination StartMenu` to create the shortcut in your per-user Start menu, or `-Destination Project` for an inspectable project-local shortcut. `-ChromePath "C:\...\chrome.exe"` selects an existing Chrome executable. The profile lookup supports the standard Google Chrome User Data location; custom user-data directories are deliberately not configured. `-InspectOnly` prints current Chrome window Shell properties without launching or creating anything. `-SkipLaunchVerification` skips only the second launch and records verification as false.

`shortcut-setup-result.json` records the measured window, saved link, and relaunched window IDs plus verification status. It does not contain study records. A passing identity check is evidence for correct grouping, **not** a claim that your manually pinned taskbar entry was visually tested. Windows groups shortcuts and windows by matching AppUserModelIDs; Chrome's identity also depends on its installation and profile. See [Chromium's Windows shortcut documentation](https://chromium.googlesource.com/chromium/src/+/main/docs/windows_shortcut_and_taskbar_handling.md) and [Microsoft's window property-store API](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shgetpropertystoreforwindow).

### Icon quality and Chrome's limit

The authoritative icon is the supplied root `study-timer.ico`, unchanged. Its embedded 16, 24, 32, 48, 64, 128 and 256 pixel PNG frames are extracted byte-for-byte into `assets/icons/`; there is no upscaling. `scripts/export-icons.ps1` reproduces the PNGs. The SVG is a vector reconstruction of the same cream-and-green stopwatch artwork; the PNGs preserve the original raster artwork exactly. `index.html` declares the ICO, SVG and every PNG size. The app header also uses the matching PNGs.

Chrome controls the native window icon separately from a shortcut's ICO. In our live test, Chrome supplied 24-pixel and 48-pixel native icons with the correct artwork, but the 48-pixel icon was visibly softened compared with the original ICO frame. Larger favicon links do **not** guarantee a sharp native App Mode icon: Chromium's app-window fallback obtains the current page favicon through `GetWindowIcon()` / `GetFavicon()`, then renders a native icon. See [Chromium's window-icon implementation](https://github.com/chromium/chromium/blob/main/chrome/browser/ui/views/frame/browser_view.cc) and [page favicon retrieval](https://github.com/chromium/chromium/blob/main/chrome/browser/ui/window_metadata/window_metadata_controller.cc).

The correctly matched pin can supply the original sharp ICO to the taskbar group, but the title-bar/Alt+Tab/native window icon may remain softer. This implementation does not claim pixel-identical Windows rendering or visually verified pinned grouping. A webpage has no Shell API for overriding Chrome's native icon, and a one-time `WM_SETICON` patch would not survive future launches. No resident helper, Chrome installation modification, registry write, new profile, server, or packaging runtime is used. If the old artwork persists, close/reopen the app or reload it; do not clear browser data or localStorage.

### Moving the project folder

Before moving, export and verify a JSON backup from the old location. Copy the entire project, open the new `index.html` in the same Chrome profile, and import the backup if the history is absent. Chrome's storage scope for `file://` paths can change when the file moves; shortcut setup does not transfer or erase localStorage.

Run `setup-shortcut.ps1` **from the new folder** to remeasure the actual ID and recreate absolute target/icon paths. Unpin the old entry and pin the newly generated shortcut again. Do the same after changing the selected Chrome profile or installation if grouping stops matching. Opening `index.html` by double-click remains supported independently of shortcut setup.
