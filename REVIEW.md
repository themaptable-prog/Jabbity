# Jabbity v2026.12.20.2 review

**Android Preview 4 · local build 4 · data schema 14.** Read [SETUP.md](SETUP.md) for installation, backup transfer, release signing and device checks. Preview 4 has a separate app ID from earlier previews and the signed release.

## Amounts and sites

Series, Circuit and Countdown accept an optional unit during setup or later. A group can prompt each time or use its usual amount. A matching marker default takes precedence for a known site. A single record can hold its own value and unit even if group tracking is off. Values range from 0 to 1,000,000 with up to four decimal places. Tally keeps its existing whole-number controls.

| Situation | Result |
| --- | --- |
| Series or Countdown reminder completed before placement | The record retains its time and amount. Placing the marker later completes the same record. |
| Circuit completion or skip | Completion uses the expected site. Skipping advances the turn without adding an amount. Correcting a skip adds one use and preserves the live turn. |
| Notification needs an amount or its defaults have changed | Open the reminder to review the amount before recording. |
| Group unit changed or turned off | Older observations keep their units. Incompatible marker defaults stay inactive. No automatic unit conversion occurs. |
| Blank amount | Activity and progress still include the record. A blank contributes no measurement. A recorded zero counts in the average. |

## Reports and exports

**Reports → Quantities by group** shows missing counts and the number of records behind each average. **Report settings** defaults to excluding missing amounts. A group can instead count them as zero in its current unit. This leaves stored records unchanged. For example, 2 mL, 0 mL and one blank average 1 mL by default, or about 0.6667 mL with the zero setting. Both total 2 mL.

Totals combine only matching unit labels. History keeps measured and unmeasured rows separate when grouping. In the 14-day charts, a dot marks zero and a gap indicates no amount. CSV and HTML exports keep observed values separate from current defaults and marker overrides. A blank numeric cell stays blank, with the amount status and missing-value policy in separate columns.

## Migration and recovery

- Schema 14 reads schemas 12, 13 and 14. Optional quantities stay absent in older records. An ordinary historical record count of 1 contributes no measured amount. Previously labelled Tally amounts retain their units.
- The Android update flow checks the saved log, decodes it again and verifies a separate local copy before installation. Validation covers collection counts and IDs, marker positions, record links, quantities, progress, schedules and responses. Changing the log requires another check.
- On opening a migrated log or finishing an update, Jabbity validates the data again. A pending installation also checks the original collections against the prepared copy. A validation or storage failure can pause saving. Keep the installation, open **Settings → Data** and export a recovery file before trying again.
- The app retains one pre-update copy locally. Clearing app data or uninstalling can remove it. Keep the original private JSON outside the app for the earlier version. Exported JSON is readable and excludes the device passcode.

## Manual Android updates

The Android app contacts GitHub on **Check for updates** and **Download and verify APK**. Records stay on the device. The updater reads the latest public stable release from `themaptable-prog/Jabbity`. A draft, prerelease or Actions artifact cannot supply the update. Publishing requires a manual **Android release** run on the default branch with signing configured and publication selected.

- The updater checks the expected HTTPS download location, file size (up to 96 MiB), GitHub asset digest, release package, version, Android compatibility and supported data schemas. It verifies the APK again before handing it to Android. Installation needs user approval and may require permission to install from this source.
- **Preview 4** can install the same or a newer signed version as a separate app. There is no previous release certificate to compare on the first installation. Verify the publisher and save a portable backup. Restore it into the signed app and check the counts before moving alerts.
- **Installed signed release** requires a newer app version, a higher Android build number and the same signing certificate. Keep the signing key. There is no background check, silent installation or automatic downgrade.

## Verification scope

Local runs passed 24 automated suites and 27 Java update policy checks. Chromium and WebKit exercised map entry, defaults, corrections, zero and missing amounts, mixed units, reports, exports, migration, recovery and phone layouts. Other tests cover reminders, storage failures, undo, offline use and simulated mobile bridges. The updater tests simulate GitHub and installer responses.

A separate migration test generated a sample log in the original v2026.12.20.1 app. Chromium and WebKit each reopened the log in this version and separately restored the JSON into an empty installation. Both paths preserved all four group types, six markers, five records, one pending location, seven responses, four schedules and the original Tally measurement. The Android and iPhone build inputs contain the same 18 web files. A local workflow check covered 15 trigger and publication choices.

A live transfer to a published signed release, an in-place Android upgrade, lock-screen delivery and iPhone device behaviour still need physical-device checks. The iPhone workflow produces an unsigned Simulator app for a Mac. Keep alerts enabled on only one installation and reopen it to refill the queue of 60 upcoming alert times.

<details>
<summary>Earlier reviews and retained behaviour</summary>

### v2026.12.20.1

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

### Earlier review for 2.198.0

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

</details>
