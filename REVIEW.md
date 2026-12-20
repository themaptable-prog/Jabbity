# Jabbity reliability review

**20 December 2026 · Version 2.198.0**

The starting point was [the public GitHub revision de93044](https://github.com/themaptable-prog/Jabbity/commit/de930440dcedab09f21f982256588d22482eaa94). Its 20,003-line HTML file identified itself as 2.197.0 and matched the saved Jabbity HTML byte for byte. The review followed the data from taps and edits through storage, undo, backup, reporting, display rules, time calculations and the phone notification queue. The original body map, four group types, views and personalisation remain.

**Recommendation.** Test the preview with sample data, then use your own signed Android release for ongoing logging. Use the signed iPhone build for background notifications. The web edition remains useful for immediate access and file-based transfer. Keep an independent reminder until your own phones pass the [delivery and recovery tests](SETUP.md#check-real-notifications-on-each-phone).

## Findings and changes

| Area | What could go wrong | Change in this version |
| --- | --- | --- |
| Deletion | Cancelling the second marker deletion prompt could delete its records. | Cancel stops deletion throughout the menu, ladder and editor. Keeping records retains their group and original label. |
| Storage | A read error could look like an empty installation. A stale tab could overwrite a more recent log. | Storage errors and conflicts pause saving and display recovery instructions. Saves compare the current primary with the loaded copy. An out-of-space write first tries reclaiming stored undo history. |
| Restore | A malformed or partial file could lose records during cleanup. A merge could duplicate items or exceed limits. | Validate the schema, required collections, IDs, counts, dates and values before committing. Preview the impact, preserve local privacy and backup settings, and support undo after restore. Merges keep local items on ID collisions. |
| Recovery | Backup writes could overlap or report success too soon. A browser log alone is vulnerable to storage removal. | Serialised backups, visible failures, quota checks, a portable JSON file, and two alternating verified private copies in native installations. Recovery from a missing primary is announced. |
| Events and history | Same-time records and detached records could disappear from the list. Bulk moves could exceed group limits. | Keep event identity, prevent overflowing moves, retain detached history, and check ownership when changing event times. |
| Tallies and circuits | Different units could be combined. Changing a unit could distort old totals. A complete circuit could accept another event. | Separate units, validate moves and amounts, preserve historical units and enforce completion. Correct countdown reuse on the currently selected side. |
| Schedule editor | Existing groups could not acquire a schedule. Times already entered needed clearer control. | Add a schedule without recreating the group. Set the first time, edit intervals and ends, confirm changes affecting history, and pause or resume. Paused intervals do not add missed times. |
| Dates and due status | Fixed-length days can shift an alert across daylight saving. The final due slot could vanish during its grace period. Multiple rhythms could obscure recent misses. | New daily and weekly schedules default to local calendar time. Old schedules retain elapsed timing until changed. Correct calendar boundaries, show due, missed and next times, and refresh when time passes or the app returns. |
| Closed-app reminders | The old app computed times on screen and had no operating-system notification queue. | Native Android and iPhone apps use local notifications. Enable once on each installation, mute by group, check permissions and test delivery. Changes reconcile queued times and cancel obsolete requests. Identical instants share one private alert. |
| Map accuracy | Tap assistance could target the wrong side. Above the drawing limit the app kept the oldest markers. Hidden or faded markers behaved differently in previews and replay. | Match the current side and visible markers, keep the newest 200 eligible markers and use consistent visibility checks. Reports and history retain the full log within the selected filters. |
| Styles | Incompatible fallback styles, shared-rule changes, small sizes and inaccurate captions or previews made combinations hard to predict. | Type-aware choices, independent duplication, warnings for shared edits, isolated previews, individual colour steps, caption and timestamp controls, and accurate small sizes after reopening. |
| Mobile interaction | Tabs wrapped onto multiple lines. Map controls overlapped at narrow widths. A pinned drawer could become inaccessible after rotation. | Compact labelled navigation, collapsible zoom, clearer active groups, a category picker on constrained screens, better touch targets, drawer recovery, safe-area spacing and Android Back handling. |
| Feedback | An earlier swipe could dismiss the next toast. Keyboard focus could remain behind a confirmation. | Track the pointer, cancel stale timers, keep focus within confirmations and return it on close. |
| Reports | Several CSV share sheets could open at once. Spreadsheet programs can interpret certain text as formulas. | Share multiple files in one operation where supported, handle cancellation and preserve literal spreadsheet text. PNG and HTML reports use the native share sheet too. |
| Maintenance | The single HTML file hid dependencies and made independent work difficult. A camera observer could start before its state existed. | Extracted the original 57 scripts, added two app scripts, moved platform code into a separate bridge and deferred camera observation until boot. Added a repeatable web cache, native generation, CI and regression tests. |

## What passed

- A clean installation of the locked dependencies, a reproducible web cache and both native project generators.
- Seven automated suites. Chromium and WebKit both opened the modular and bundled apps. Both reloaded offline with the server disconnected and retained a sample event. The browser checks also covered calendar export in Chromium, reports and swipe replacement.
- Thirty-six scheduling engine checks plus editor, live clock, pause and reload interactions. Coverage includes Sydney daylight saving, leap years, month ends, overlapping intervals and end conditions.
- Migration from the original revision using synthetic series, tally, circuit and countdown data, followed by undo, original JSON restore and reload. An additional Chromium stress check retained 8,000 events after reload and undo.
- All 22 shipped style previews, independent edits and duplication, cap behaviour, small screens, keyboard and touch, portrait and landscape layouts, and interface scaling through 150%.
- The installed Android and iOS Capacitor JavaScript bridges with simulated operating-system responses. Checks include denial, permission retry, blocked Android channels, exact and inexact scheduling, duplicates, queue failure, paused schedules, test alerts, unlock routing, recovery, file sharing and erase.
- Android debug and unsigned release compilation. The delivered preview passed signature and alignment checks and its bundled web files matched the tested build. The release helper signed a separate test build with a disposable key. The GitHub Actions file passed actionlint.

## What remains unverified

No physical Android or iPhone was connected. The operating system, vendor battery policy, clock and notification settings determine whether an alert is actually heard on time. The iOS project was generated, but Xcode compilation, Apple signing, TestFlight and physical installation were unavailable here. No workflow was run on GitHub. Android lint reported warnings in the generated project, including launcher and splash resources. Physical appearance and app switching still need checking on the target phones.

## Limits worth knowing

- Phone alerts cover the next **60 distinct future times**, shared across groups. The Reminders page shows the next time and, for a full queue, when to reopen. The queue refills when Jabbity opens or runs. Very frequent schedules need frequent reopening. Missed times while the phone was off do not guarantee a new system alert.
- Fixed schedules have due, grace and missed periods. Rolling schedules are recalculated from the most recent action. Pausing preserves the original fixed end or count. The oldest build used elapsed days, so previously created schedules keep that behaviour automatically.
- A group supports 10,000 events. The log supports 10,000 handled occurrences, 60 groups and 500 sites per circuit. The missed list displays up to 50 items and scans up to 5,000 prior slots per rhythm. Storage can fill before these limits.
- The primary log remains under `jabbity.v1` in localStorage for compatibility. A budget setting cannot increase the platform quota. The stale-tab check reduces accidental overwrites but does not provide transactional multi-writer sync. Use one editing tab. Local recovery can lag the last save if the operating system stops a write. A manual export remains essential.
- The passcode covers the interface. It does not encrypt files or the log. Exports and local copies can contain sensitive data. Preserve private backups, use a device lock, and keep unrelated web apps off the same hosting origin if that origin holds sensitive records. The app has no cloud sync or remote notification service. Operating-system backups and user-selected share destinations are separate.
- For larger long-term logs, the next storage improvement would be a transactional native database with a verified migration and browser fallback. That change should be tested against real export sizes and supported phone models before retiring the existing format.
