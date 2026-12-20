# Jabbity v2026.12.20.1

This release builds on [c95db56](https://github.com/themaptable-prog/Jabbity/commit/c95db5693fdf2021d43536952aeff77502b9e592). The [earlier run](https://github.com/themaptable-prog/Jabbity/actions/runs/50568029300) skipped both mobile jobs. The [following run](https://github.com/themaptable-prog/Jabbity/actions/runs/50574007015) produced both previews. These runs used the previous source. The new workflow still requires publication to GitHub.

## What changed

| Area | Behaviour in this release |
| --- | --- |
| Schedule and reminder | The same editor handles one-off reminders, recurring follow-ups and main schedules. It shows the group, target, action, timing, end, default delays and upcoming times. The Agenda keeps the original occurrence time through multiple moves and snoozes. |
| Completion | A single save links the answer, activity, progress and review work. A rejected save leaves the reminder open. Series and Countdown completions can await placement. Attaching the location preserves time and order. |
| Circuit | One unresolved turn stays active. A skip records the site and lap, advances the cursor and leaves use times and totals intact. Correcting a skipped turn records a use at the chosen time and keeps the next site in place. |
| Countdown | The completed count survives archiving. Skip leaves the step open. Alerts stop at zero. A course with no more scheduled times can be extended or paused early. |
| Tally | Each scheduled amount belongs to one marker and unit. A different marker cannot close that reminder. A missing amount or changed target requires attention. |
| Corrections | Review-only acknowledgements can be reopened. Undo completion is available while the reply remains the most recent edit in this session. Later edits remove that shortcut so it cannot silently reverse unrelated changes. |
| Defaults | Choose Simple, Gradual, Longer or a custom sequence. Inherit from the app or override at group or schedule level. Each occurrence tracks its own snoozes. Review skipped Circuit sites by default. |
| Phone actions | Eligible notifications offer Complete, Snooze and Skip. The device receives an opaque action token. Jabbity checks the current time, source, target and prior responses before recording. Ambiguous or stale replies open the app for review. |
| Calendar | Calendar rhythms remember their original zone so travel does not disconnect responses. A legacy local schedule acquires the device zone when first saved or answered. Elapsed intervals still use elapsed time. |
| Phone layout | Scrollable editors have named sections and separated controls. Marker details show recent records with access to older entries. Buttons communicate On, Off and unavailable states. Existing scale and one-handed settings remain available. |
| Storage | Schema 13 includes answers, snooze rules and placement status. Schema 12 logs migrate without inventing records. Older follow-ups remain review-only. A move between group types pauses affected activity reminders until reviewed. |
| Builds | The app and files use a date and daily release number. Pushes and pull requests request both previews alongside checks. The default manual choice is Both previews. The signed Android option runs its own checks on the default branch. |

## Verification and limits

The source contains 18 automated suites. They cover mobile interactions in Chromium and WebKit, simulated native actions, failed saves, recovery, migration, undo, duplicate replies, ordered turns, three time zones, offline startup, layouts and release metadata. Local checks also cover workflow syntax, trigger selection, generated projects and APK packaging.

The Android test alert worked on the earlier build. The new replies and actual background delivery still need testing on phones. Project generation on Linux cannot verify compilation in Xcode. The GitHub iPhone artifact is an unsigned Simulator app. Follow [SETUP.md](SETUP.md) for a signed device build.

- The native queue holds 60 distinct upcoming times across enabled groups. Return to Jabbity before it runs out. The web edition offers an in-app agenda and static calendar export.
- The map summarises recent missed times. **Due** pages through the unresolved schedule. Storage and change limits may be reached before a long-running schedule ends.
- The supplied APK installs separately as Jabbity Preview 3. Back up from the previous installation, restore in the new one and verify counts before enabling alerts. Keep the original JSON for the previous app.
- Backups contain readable data. Keep copies private. The startup passcode protects the interface. Jabbity has no account or automatic cross-device sync.

## Earlier review for 2.198.0

The original review began at [de93044](https://github.com/themaptable-prog/Jabbity/commit/de930440dcedab09f21f982256588d22482eaa94). The findings below describe the baseline improvements retained in this build.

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
