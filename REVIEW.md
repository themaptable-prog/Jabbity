# Jabbity reliability review

**20 December 2026 · Version 2.199.0**

This update starts from [8b5c0a6](https://github.com/themaptable-prog/Jabbity/commit/8b5c0a6fd530840e0050df4e410c951a20785b1d), the uploaded 2.198.0 preview. Its [GitHub run](https://github.com/themaptable-prog/Jabbity/actions/runs/50568029300) passed verification. The two mobile jobs had conditions that allowed manual runs only.

## Changes in this update

| Area | Earlier behaviour | Change |
| --- | --- | --- |
| Reminder ownership | A single group schedule could not represent an independent follow-up to a particular record. | Attach one-off or repeating reminders to a group, marker or record. Use the bell in History and marker details to navigate both ways. |
| One time or all times | Adjusting a group rhythm was too broad for one exception. | Keep each original time as its identity. Moving or snoozing it changes only its delivery time. Each item can be answered separately even when two times coincide. |
| Completion | Logging, manual acknowledgement and skipping needed distinct outcomes. | Main schedules can follow logs. Independent reminders use their own manual answers. History shows done and ignored times, with reopening where applicable. |
| Destructive edits | The consequences for linked records and future times were unclear. | Show the scope and impact of timing changes. Ask twice for reminder deletion. Keep the log on series removal. Recheck the source before applying confirmed edits. |
| Recovery | New reminders and answers could otherwise be lost during restore, merge or undo. | Validate the added fields, keep compatibility with existing schema 12 logs and include the new data in backups, native recovery and undo. Failed reminder saves roll back. |
| Phone alerts | Editing one time or muting a group could leave an outdated queue. | Use the same schedule engine for the list, map, calendar export and private native alerts. Refresh after saves, returns to the app and clock boundaries. Tapping an alert respects the passcode. |
| Phone layout | Small checkboxes, inconsistent controls and tightly packed navigation made states difficult to read. | Use On and Off buttons with explicit disabled and mixed styles, five main destinations, a slightly larger standard touch layout and accessible controls at higher scale. Remove the app-switch cover while preserving startup passcodes. |
| Builds | Both mobile jobs skipped on a normal push. | Pushes to main build the Android preview and iPhone Simulator app after verification. Pull requests run verification only. Signed Android releases remain manual. |

## Verification for 2.199.0

- All twelve automated suites cover new and existing flows. Chromium and WebKit exercised reminder creation, single edits, both cancellation points, history, pausing, queue changes through simulated native bridges, offline startup, and touch and keyboard controls.
- The scheduling suites include 70 instance checks and 36 engine cases, including calendar changes, overlapping times and handled slots. Storage tests cover legacy records, restore, merge conflicts, undo, invalid input and limits.
- The Android and iOS projects were generated with build number 2. The workflow passed local validation. The supplied Android preview uses the same preview identity as the previous APK.
- The earlier Android test alert was confirmed by the user. The updated build still needs a physical phone check. This workspace did not run Xcode or Apple signing, publish the source, or run the new GitHub jobs. See the [phone test checklist](SETUP.md#check-real-notifications-on-each-phone).

## Limits and upgrade notes

- Device notifications cover the next **60 distinct times across all groups**. Reopen the app before the end of that window and after changing time zones. A schedule with 60 hourly times covers far less time than one with 60 daily times. The browser offers in-app reminders and static calendar exports.
- Each group supports up to 500 independent reminders. Each schedule can store up to 10,000 individual time changes. The log also has a shared limit of 10,000 group occurrence answers. Storage can fill earlier. The map summarises recent misses. The Due list lets you page back through unresolved times.
- Make a file backup before upgrading. Older versions do not understand independent reminders or per-time changes. Keep the earlier backup if you might need to go back. Use the same device and app installation when updating. A browser and an APK do not share a log.
- The passcode guards the interface. Files and backups can contain sensitive data. Keep a separate private copy. There is no automatic cross-device sync.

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
