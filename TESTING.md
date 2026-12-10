# Validation report

Validated on December 9, 2026 using **Chrome 158.0.8127.108**, loading the actual `index.html` through **file://**. Browser tests used dedicated profiles and synthetic records; they did not access or modify the user's regular Chrome profile. The supplied JSON was read as a migration fixture.

## Results

- **27/27 core regression checks passed** (`tests/core.cjs`).
- **30/30 Chrome checks passed** (`tests/browser.cjs`, including `browser-extra.cjs` and `redesign-browser.cjs`). This count includes two performance measurements and the uncaught-exception check.
- **Full Chrome close/restart checks passed** (`tests/reopen.cjs`): active ID/start/topic/note survived; takeover finalized the same record once; another restart did not resurrect it. All three analytics page contexts also survived restart independently.
- All runtime JavaScript files passed `node --check`. All referenced CSS, JavaScript and icon assets loaded from local files. No HTTP/HTTPS requests were made by the application and no uncaught browser exceptions were recorded.

## Coverage actually exercised

| Area | Checks |
|---|---|
| Migration | All 675 original records and five subjects preserved; exact timestamps, durations, IDs and reasons compared; duplicate imports do not duplicate history; invalid imports rejected; five original overlap pairs detected |
| Timer | Start, break, resume through switching, shared transition timestamps, navigation with mini timer, refresh recovery, full process restart, final-break save and discard, title updates, optional target does not terminate, display ticks write neither history nor active data |
| Dates and metrics | Midnight, 5 AM, month and year crossings; partial-hour allocation; weekday averages; active slices without double counting; filter-scoped reasons; focus ratio excluding gaps; target effective dates |
| Timeline | Actual mouse click, drag, resize and empty-space creation; exact-time editing; overlap rejection; split, merge, forgotten break insertion, conversion; notes retained; undo; subject archiving retains history |
| UI | Overview, Activity, Patterns and Progress at 1440, 1024, 768, 390 and 320 px; both themes across all analytics pages and Day/Period modes; focus and every Settings category at 390/320 px; native dialogs; shortcuts ignored during typing; calendar date opens the correct Activity day |
| Navigation and filters | Calendar month browsing retains selected data; empty-day selection; Back to Period restores filters; independent page contexts; archived/searchable subjects; clear/all and group intersection; CSV dialog inherits dates/type; history searches preserve expansion and keyboard focus; keyboard trend drill-down |
| New timelines | Weekly columns and daily strips; seven-/31-day pagination; bounded strip scrolling; long-range aggregate drill-down; single-day period uses its own date; midnight/5 AM splits and 30-second fragments; session opens the existing editor |
| New analytics | Equivalent weekly timestamp cutoffs; unequal month lengths; custom preceding range; neutral zero-baseline changes; goal denominators exclude unconfigured/incomplete days, including clipped previous-period days; median/non-overlapping duration buckets; zero-activity weekdays; overlap allocation before subject filtering; active/saved deduplication; consistent CSV daily counts |
| Storage | Real Chrome quota failure preserves previous serialized history and keeps 50,000 unsaved records exportable in memory; failed-save status; independent unsaved-preference status; corrupt JSON protected until explicit replacement; stale revision blocked; interrupted-transition checkpoint restored |
| Multiple tabs | A second actual Chrome tab receives active state; foreign owner cannot end it; explicit takeover transfers control; first tab synchronizes |
| Exports | Actual JSON and CSV files downloaded inside the test artifacts directory; JSON schema/records checked; CSV BOM/headers checked; escaping and formula-injection protection; daily CSV splits 5 AM while session CSV retains the full original record |
| Linked backup logic | **Mock file handles**, not native permission dialogs: initial write, serialized queued updates capturing newest data, external-change refusal, denied permission, simulated disk failure, no false success timestamp, empty-history protection |

Redesign screenshots were inspected for Activity Day, the weekly calendar grid, daily strips, desktop Patterns, desktop Progress and narrow dark Progress. Screenshots of both themes at desktop/narrow widths are in `tests/artifacts/`. The existing theme palette is retained: its previously measured primary text exceeds 14:1 in both themes and muted text exceeds 5:1 in light and 7:1 in dark. This is not a full accessibility certification or screen-reader audit; user-assigned subject colours remain user-controlled.

## Performance

Synthetic records spanned multiple years, with eight study and two break records per ten-entry day. Final observed run:

| Records | Cold analytics | Patterns render |
|---:|---:|---:|
| 10,000 | 58 ms | 31 ms |
| 50,000 | 270 ms | 144 ms |

These are single-run timings on this machine, not guarantees. The real 50,000-record write exceeded this Chrome profile's localStorage quota. The test verified that the previous saved dataset was unchanged, failure was visible, and all 50,000 records remained in the in-memory JSON payload. No automatic pruning or claimed successful save occurred.

Evidence: [browser-results.json](tests/artifacts/browser-results.json), [reopen-results.json](tests/artifacts/reopen-results.json), and PNG screenshots under `tests/artifacts/`. Test-only JSON/CSV downloads are under `tests/artifacts/downloads/`; they contain original fixture data plus synthetic test records and should not be imported as your personal backup.

## Manual checks still required

- Actual laptop sleep and hibernation. Timestamp arithmetic was tested; the physical power states were not.
- Native Chrome file picker grants, permission revocation, permission renewal after restart, and persistence of a **real** selected file handle. The error/queue logic was tested with mocks.
- Audible notification playback, native fullscreen experience, switching to real desktop applications, and prolonged background-tab throttling.
- Windows' default `.html` association. Double-click chooses the OS-associated browser; use Open with Chrome or make Chrome the default.
- Chrome variants, profiles, or moved folders that expose different `file://` storage scopes. Same-profile tab coordination passed; cross-scope locking cannot be guaranteed.
- A fresh visual check of native Chrome App Mode/taskbar grouping after this redesign. The existing shortcut, Windows integration and icon assets were left intact; this round exercised the app through `file://` in isolated headless Chrome. Icon extraction/reference tests passed separately.

## Redesign file inventory

- **Added:** `js/filters.js`, `js/activity.js`, `js/patterns.js`, `js/comparisons.js`, `js/progress.js`, `css/analytics-pages.css`, `tests/redesign-browser.cjs`.
- **Updated integration:** `index.html`, `js/app.js`, `js/state.js`, `js/storage.js`, `js/sessions.js`, `js/dashboard.js`, `js/timer.js`, `js/settings.js`, `js/shortcuts.js`, `js/backup.js`.
- **Refactored shared renderers/calculations:** `js/analytics.js`, `js/charts.js`, `js/timeline.js`. The timeline's edit/drag/resize/split/merge functions are reused; its obsolete standalone page renderer was removed.
- **Removed:** `js/insights.js`; its functions now live in the appropriate page modules and shared chart renderer.
- **Updated validation/documentation:** `tests/core.cjs`, `tests/browser.cjs`, `tests/browser-extra.cjs`, `tests/reopen.cjs`, `README.md`, `TESTING.md`, and generated artifacts.
- **Preserved:** the original HTML/JSON files, existing theme/chart styles, all icons, and Windows shortcut integration. No user browser profile or study records were migrated, reset or cleared.

The application remains traditional local scripts with no added runtime dependencies, build tools, backend or hosted assets. The Chrome test runner uses a local debugging port only to control isolated Chrome; the application itself loads directly from `file://`, with no HTTP server.

## Deliberate scope and definitions

- Original imported overlaps remain editable. Reports allocate shared time to the earliest-starting record, with ID as a tie-breaker, before filtering. Thus analytics and daily CSV can differ from the sum of original session records; session CSV preserves those originals.
- Overall goal cards use all subjects and label that scope. Subject comparisons and behavioural charts inherit page filters. Current incomplete goals are not classified as failed.
- Progress CSV defaults to the selected calendar dates, not the equivalent elapsed comparison cutoff. This is stated in the export dialog.
- Week grids and strips are navigation views; detailed editing remains in Day mode. Short sessions can also be opened through the history/ledger.
- Chart snapshots include active time at refresh; only timer, current-time indicator and today's summary update each second.

## Optional developer commands

No command is needed to launch or use the application. For future development, with Node 22+ and Chrome installed:

```text
node tests/core.cjs
node tests/browser.cjs
node tests/reopen.cjs
```

The browser runners point to the standard Windows Chrome installation. They create isolated test profiles beneath `tests/`; these profiles can be removed after Chrome exits. Native browser launch may require an unrestricted development shell. All app execution remains through `file://`, without a local web server.

## Original-file preservation

SHA-256 hashes verified unchanged during implementation:

```text
study-timer.html
DD66D5C05A5CDD12363060A816838419E9C8A2339CA5FDAF27E3C733BF11D83A

study-timer-backup-2026-12-08.json
8D4203BCE7F0E1527D1481B1F6E93C6AAC0550A24D0346821B0EAD79385383AB
```
## Windows shortcut and icon validation (2026-12-09)

- `node tests/icons.cjs`: passed. All seven generated PNGs are byte-identical to the corresponding source ICO frame, have the requested dimensions, and are referenced by `index.html`.
- PowerShell 5.1 parsed the setup script; `Add-Type` compiled the Windows Shell COM/P/Invoke helper. `node --check js/app.js` passed.
- Live setup against installed Chrome **158.0.8127.108**, existing **Profile 5**, succeeded. It created `Desktop\Study Timer (Chrome App).lnk` with the original ICO and the exact resolved file URL. No new profile, server or elevated Windows account was used.
- The old desktop shortcut and old pinned shortcut both had an empty `System.AppUserModel.ID`. The live app, generated shortcut, and a subsequent shortcut-launched window all reported `Chrome._/C:/Usersindex.html.UserData.Profile5`. That string is test evidence only; it is never hardcoded in setup.
- The initial second-launch check did not produce a new HWND while the measurement window was open. Verification now gracefully closes only the setup-created measurement window before launching the saved link; the final end-to-end check passed. No existing browser windows were closed.
- `tests/inspect-window-icon.ps1` read `WM_GETICON` from a shortcut-launched window: small **24x24**, large **48x48** on this display. Saved samples: `tests/artifacts/native-icon-small.png`, `native-icon-large.png`; dimensions in `native-icon-result.json`. The correct stopwatch artwork is present, but the native large icon is visibly blurred relative to `assets/icons/study-timer-48.png`. Chrome's native favicon rendering remains a quality limitation.
- **Not verified:** visual taskbar grouping after the user manually replaces the old pin; other Chrome versions/profiles, different DPI settings, Start menu destination, and folder relocation on a second machine. Matching IDs were verified, but actual pinning was intentionally left manual as requested. No browser storage was cleared or migrated by these checks. Existing isolated-profile browser tests were not rerun for this task.

