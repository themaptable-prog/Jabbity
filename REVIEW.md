# Jabbity v2026.12.28.2 review

## PowerShell deployment controls

The v2026.12.28.2 manager separates staging and production, compares live Cloudflare resources to the release configuration and records a private D1 bookmark and the current Worker version before changes. Local verification covers the menu, hidden input, a redacted error report, Wrangler dry runs, disposable D1 and an isolated Worker. The API and state transition tests use synthetic responses. No real Cloudflare deployment, remote rollback, Windows desktop session or physical phone is part of this evidence. See CLOUDFLARE.md for manual checks and scope.

## Combined pilot review

Read STAGES.md first. Deployment is tracked in CLOUDFLARE.md. The release remains Android-only in GitHub Actions. Changes to cloud code require the separate checklist. This package has no embedded signing or pilot key.

### Key and access boundaries

- The normal log stays local in its existing format. The optional private store routes log, undo, migration copies, alert tokens and widget preferences through app/vault.js. It uses the bundled, pinned TweetNaCl.js 1.0.3 library. The generated account key opens account metadata and the separate per-person stores. The key is deliberately recoverable only by the person who saved it. Switching profiles consumes a short-lived encrypted handoff at reload. Browser session storage and window name participate in that handoff. Inspect WebView persistence, background screenshots, app switching and interrupted reloads before real data use.
- There is no server directory. Pairing verifies device public keys and an opaque mailbox address through a separate trusted channel. app/exchange.js signs the destination, packet ID and message, then encrypts to the recipient with a fresh sender encryption key. The recipient pins the signing key. A new account or recovery gets a new device identity. Long-lived recipient keys do not provide forward secrecy for archived messages if the recipient secret is later compromised. Removing a grant cannot erase an old copy.
- Filtered activity projections contain the chosen alias and event fields. An action grant adds the first eligible turn per activity schedule, default amount, snooze delay and related review status. A record-only grant is read-only. The Worker cannot authorise an administration. The owner checks the sending device, grant and current occurrence before applying a reply. Membership labels alone provide no remote rights. Local account holders retain full control over all their profiles.
- Worker storage uses opaque encrypted packet bodies, per-device routing identifiers, generated IDs and expiry times. A separate snapshot locator addresses one encrypted backup. The shared pilot credential is admission control for a closed group. It is not a per-device block list. Review per-device admission and revocation, authenticated key rotation, traffic analysis and denial-of-service controls before any public launch.
- Active-device receipts acknowledge storage. Reports, duplicate warnings and review outcomes are separate local records. The history is editable by someone controlling the device. This is not a tamper-proof clinical audit trail. Received reports involving other profiles wait for that profile to open. No client can infer an offline administration from silence.
- The native alert queue and widget are single-profile. Starting the private pilot on the only phone that delivers important alerts is unsafe without another reminder method. Private accounts are deliberately excluded from the ordinary native plaintext mirror and automatic external backup. Keep separate encrypted files. The private key does not protect an ordinary log from which a copy was made.

### Validation and remaining gates

The tests in tests/account-ui.cjs cover a phone-width account creation, key confirmation, family role, copied local log, independent export and absence of unexpected web requests. tests/private.cjs runs the Worker against a local SQLite adapter, tests authentication, origin checks, retry identity, mailbox isolation, deletion and expiration, then uses three separate browser contexts for sharing, two offline reports, a single schedule advance, confirmation of someone else's action, field and date filtering, withdrawal, restore and child isolation. Tests use synthetic data.

The Worker was also exercised with Cloudflare's local runtime and D1. Test the exact production bindings, native notifications, physical phones, secure key lifecycle, recovery after device loss, storage quota failure, accessibility, interrupted updates, large histories, reconnect under contention and multi-device administration review before promoting. Automated checks cannot certify that no reminder can be missed or that all security risks have been removed.

Library reference and license are at https://github.com/dchest/tweetnacl-js and vendor/tweetnacl-LICENSE.txt. The npm lockfile pins the dependency. Compare vendor/nacl-fast.min.js to the installed package before any upgrade.

See [STAGES.md](STAGES.md) for rollout, current scope and limitations. Schema 16 preserves original reminder identities and stores future interval changes separately. An older client should refuse a newer log. Backups with different adjustments require explicit resolution before merging. Keep an older portable backup for rollback.

The new checks cover four fixed-schedule choices, cancellation, confirmation, undo/redo and persistence, local calendar DST, a second change, a future exception, a rolling interval, reminder-linked placement, saved defaults, extra Countdown records, Tally amounts, Circuit progression and failed writes. Browser tests use synthetic records. Native bridge tests simulate device APIs. Only the existing release workflow has access to the production signing credentials. Test the signed APK in place on a physical phone.

## Previous release history

# Jabbity v2026.12.23.5 review

## Calculated timing review

- The former marker summary picked the most recent unanswered past occurrence even when it had expired and another time was upcoming. The shared projection now prefers a current due time, then an upcoming time, then an overdue unanswered item only if no upcoming item exists. Ordered Circuit and Countdown turns retain their current unresolved target; the app does not invent future site assignments.
- The group switch for hiding recorded dates previously hid calculated reminder labels as well. These are now independent; historical reports and replays still omit live fields.
- New rule controls separate display format, scope, and actionable/upcoming selection. Automatic uses linked times or the group activity where a new site is created. Existing enabled rule scopes are preserved. All-group scope can deliberately include review reminders. Relative labels retain days, hours and minutes; absolute labels include the year when needed.
- Marker details exposes the same calculation and opens the exact occurrence, and group detail lists include both duration/status and date/time. Shortcuts never create records. Native widget snapshots use effective times and retain absolute date/time for countdown-based rules rather than caching a stale countdown.
- Timing is calculated from the log, not a new saved value. It uses the existing original-slot identity, changes, calendar and rolling schedule logic. New style options are saved as optional annotation fields; the data schema and records are unchanged.
- The optional-backup update path remains in place; when verification fails the install button now explicitly reads “Continue without backup.” APK checksum, app identity, signing certificate and schema compatibility checks remain mandatory. An unreadable optional recovery copy no longer prevents opening a structurally validated current-schema primary log; the damaged copy is retained until a new backup is deliberately prepared. Mismatched intact preparation copies and unprotected older-schema migrations still keep their safeguards. A previous installed APK cannot be retroactively changed by a download.

Validation for v2026.12.23.5: all 34 automated suites passed across the full sweep and targeted reruns in Chromium and WebKit where applicable. The new timing test initially needed a test-navigation correction (opening the Settings page before selecting the rule); the corrected test passed in both engines. Update, persistence and migration suites passed again after the optional-copy recovery repair, including malformed-copy and intact-copy mismatch cases. Android project preparation passed. No private signing key or physical Android/iPhone installation was used here.

## Android release workflow repair

The supplied GitHub run log showed all 32 application suites, the 27 Android update policy checks and the widget view-state tests passing. Gradle could not resolve build dependencies because Maven Central returned HTTP 429 on all three attempts. Signing and publication did not run.

The CI workflow now uses a stable dependency cache key excluding only the app version from the npm lockfile, configures the pinned generated Capacitor Gradle files to use Google Cloud’s documented Central mirror first, and retries transient dependency failures (or a missing mirrored artifact) with canonical Central. HTTPS, dependency versions, signing credentials and required checks are preserved. That repair was delivered for v2026.12.23.4; the same build approach is retained in this release.

Validation: the new offline regression suite verifies cache stability and invalidation, repeat-safe Gradle configuration, successful build, fallback, bounded outage retries and immediate compiler-failure handling using a simulated Gradle command. Capacitor Android preparation and configuration also passed. An actual Gradle 8.14.3 fixture verified both Maven endpoints in root and child project buildscript and dependency repositories. A signed APK and GitHub publication still require a successful real release run.

**Next-reminder labels, placement shortcuts and home-screen widgets · schema 15 unchanged.** See README.md and SETUP.md for publishing, enabling widgets, Apple App Group signing and device test steps.

## This release

**Android widgets:** independent auto/dark/light theme and group selection, sparse transparent marker overlays with light/dark silhouettes, group-aware agenda counts, bounded 1×–4× camera and responsive launcher resizing. Legacy snapshots stay readable until Jabbity is reopened. Group controls do not modify the log, and disabling widget sharing clears snapshots. Android launcher limitations require tap controls for zoom/pan; the previous iPhone widget project is retained.

**Android updater:** A verified APK can proceed even if log/backup preparation or file export cannot be verified, with an explicit warning and confirmation. The Android package, version, digest, certificate and supported-schema checks are unchanged; post-install data validation and recovery protections remain.

- The rule annotation uses a separate next-reminder value, scope and position. Relative times are derived from the effective slot (including a move or snooze), and update while the Body is visible. Marker scope takes only an actual linked or currently known target. Group scope is explicitly labelled. Existing recorded stamps and amount annotations remain intact.
- Agenda rows expose a marker even when it has no custom label. A pending linked record goes directly to placement. For Series and Countdown, Place marker now opens the exact reply form; Complete & place marker saves the occurrence once and enters pending placement. Future completions require confirmation. Cancelled placement leaves the record available for review.
- Optional local snapshots include the compact reminder list and both body sides, not group/record notes or backups. Widget controls change only the camera. Configured next-time image annotations use absolute local times instead of snapshot countdowns. Exact routes are revalidated inside Jabbity and wait for the app passcode. An expired or removed occurrence opens the agenda instead. Disabled widgets clear the snapshot. The widget shows the last refresh time; it does not calculate future recurring occurrences while the app is closed.
- Android providers use RemoteViews and separate widget camera preferences. WidgetKit uses an embedded iOS 17+ extension, an App Group, shared camera preferences and AppIntent buttons. iPhone device provisioning needs the App Group entitlement. Widget touch gestures are intentionally replaced with controls because the launcher owns gestures. Rendering, real home-screen refresh and physical installation require device testing.

### Verification

The 32 automated suites were exercised across the full regression run and targeted reruns. The first regression run exposed loss of exact record navigation from a linked Agenda row; the link was repaired and the dedicated record-reminder and widget suites passed after the fix. The new tests cover next-time labels on live markers, stored rules at startup, widget consent and clearing, separate front/back PNG images, exact navigation, early completion confirmation and attaching one marker to an existing completed record. The generated Xcode target, embed phase, resource references and App Group configuration were parsed and verified independently. The generated Android manifest and widget resources parsed successfully. Both Capacitor projects were prepared; physical widgets, Android APK compilation/signing and Xcode compilation remain to be tested by the mobile workflow and on devices.

## Previous notification release (v2026.12.21.3)

## Notification reliability

- The former queue keyed requests by effective instant, so overlapping reminders could share a generic notification. The new key identifies group, source, schedule and original occurrence. A move or snooze retains its identity. Different occurrences use different notification IDs, opaque reply tokens, Android groups and iPhone thread identifiers. The operating system may still visually group notifications.
- Descriptions are generated from the live target. They include group, action, label, amount or dose, due time and original time when different. Record reviews read recorded amounts rather than current defaults. Zero stays zero. An amount not configured or needing input is explicitly described. No note text is included. A device-only privacy switch hides these details.
- Reply categories reflect group type and review purpose. Required amount entry and uncertain targets open the exact reminder instead of committing an assumed value. Snooze and skip act on the separate occurrence. A stale token or changed target cannot record an obsolete action.
- **Resend notification** sends a still-due occurrence immediately with the same ID and time. It changes no portable data. Resending and queue refresh are serialized, recent reply tokens remain available, and old unanswered items can be resent. Answering or moving an occurrence removes its obsolete delivered alert. Swiping away an alert does not answer it.
- Up to 60 upcoming individual occurrences are queued. Reopen the app before the last queued time. Large simultaneous batches can fill the queue; the app warns about a tie at the boundary. Phone permission, sound and delivery remain controlled by the operating system.
- The automated native bridge tests cover coincident groups, coincident original slots within one schedule, exact navigation, dismiss/resend with unchanged backup data, independent replies, duplicate suppression, quantity actions and privacy. Physical Android and iPhone delivery, signed installation and a live update still require device tests.
- Local validation: all 30 automated suites passed. The extended native tests, including measured record reviews and old-format reply acceptance, passed separately in Chromium and WebKit. Both Capacitor platform preparations succeeded. The mobile APK and iPhone binary were not compiled, signed or published here.

## Previous releases

The previous Preview 4 local APKs (v2026.12.20.2, v2026.12.21.1 and v2026.12.21.2) used a shared package and certificate. For an ongoing signed installation, use your permanent release key, keep a private JSON backup, and follow the first-time migration steps in SETUP.md.

## Maintenance fix for GitHub run 5

The uploaded workflow log showed both mobile build jobs passed. WebKit failed the Agenda test at 320px width and 150% interface scale after opening the recurring reminder editor. The other 29 suites passed.

Native select labels could overflow past the control despite its width being constrained, especially with wider fonts. The reminder fields now use a bounded collapsed selector with an ellipsis and a theme-matched arrow. The native picker remains available. The regression test exercises the Terminal theme, a long group name, recurring timing, and expanded custom snooze controls at this width. The data schema, reminder scheduling and phone alert implementation are unchanged.

## Interface review

| Problem | Change and trade-off |
| --- | --- |
| The group list competed with map controls. | Body names just the active group under the toolbar. Tap for the picker or hold for group details. Visibility and recording are separate controls. Hiding all groups preserves the recording target and prevents accidental placement into a hidden group. |
| General notes had no home. | Group notes save automatically. A failed save offers **Retry save**. Keep a separate copy of unsaved text before leaving the app. Backup merges retain different notes together. A group merge carries notes into the destination. Notes stay out of reports and phone notifications. |
| Group records required several searches. | Independent lists show the latest three markers and events and the first three reminder sources. Expand each to scroll through all entries in a ten-row viewport. Long lists render a small range of rows as you scroll. Paused and finished schedules remain accessible. |
| The map did not show the recorded quantity. | Each style rule can place the latest amount and unit on, above or below a marker. The default is off. Shared rules affect every style that uses them. The group can hide the amount independently. |
| A rolling strip and repeated Agenda rows obscured the next action. | Body shows one reminder. Due-now takes priority, then the next upcoming time, then an overdue item if neither exists. Upcoming normally shows one time per schedule. The time opens the actions, the name opens the group and a visible site label links to its source. The full delivery queue remains independent of these shorter lists. |
| Scheduled reminders could exist while phone alerts were unavailable. | A notice opens the relevant permission or timing controls on native installations. Android has a separate precise-alarm step where needed. The browser retains its in-app reminders and calendar export. |

## Which amount appears

The latest record is chosen by recorded time. For a tie, the last added record wins. A new record with no amount displays a dash even if a previous measurement, group default or marker default exists. A measured zero is shown with its unit. Counting missing values as zero in Report settings affects calculations without changing the marker label.

A quantity requested on the same face as a number moves the number above. Changing the marker to a symbol or picture moves a centre amount below until the shape is restored. A Tally's next-tap amount, last measurement and rolling sum remain distinct. Report figures use the selected records. Replay reads only the events reached at the current step.

## Recurring schedules and exceptions

The main agenda answers what needs attention next. **Future exceptions** handles planning within one recurring schedule at a time. For example, select two dates, adjust each by 30 minutes and confirm the preview. A third date keeps its usual time. Use the same adjustment again on another schedule without carrying over the original selection.

- Select times across pages of ten, start from a date or filter to changed times. Shift by a whole number of minutes or hours, set a local clock time or restore the original times. Both the displayed time and the proposed time must still be in the future.
- Review each affected reminder before confirming the batch. A failed save rolls back the batch. The app checks for stale times, schedule changes, changes of time zone and local times that are missing or ambiguous at daylight saving transitions. Exact shifts in minutes can resolve clock ambiguity.
- Each occurrence keeps its original identity. The adjustment never creates a completed activity. Shared alert times still need individual replies. A move records the change in History and applies to the selected occurrence only. Once past, that time leaves the future list. An unanswered reminder can remain due. A final answer replaces the active move. Restoring an original time also removes the move and preserves its history.
- There is no ongoing group-wide exception rule that could match another site later. Up to eight recent time instructions are reusable alongside built-in presets. They contain a shift or clock time only.
- Rolling activity schedules expose only the next known time because later ones depend on the current reply. Circuit and Countdown retain turn order. A future change never assigns today's site to an unknown future turn.

## Migration and checks

Schema 15 accepts versions 12 through 15 of the data format. Checks include record links, marker positions, units, reminder responses, pending locations, progress, group notes, marker text choices and reusable time adjustments. Older logs start with no group notes, no recent adjustments and amount labels off. Keep the original JSON for the old version. Saving can pause if the data or recovery copy cannot be verified. See **Settings → Data** before attempting recovery.

The automated suites cover touch and keyboard navigation, group visibility and notes, long lists, marker annotations, compact Agenda actions, future adjustments, undo and restore, migration, offline use and simulated phone permissions. The Android policy tests check release eligibility and compatibility. Simulations do not establish that a specific phone delivered an alert or retained its log during installation.

On the phone, verify the version, previous entries, reminder times, precise-alarm permission where applicable and a locked-screen alert. The iPhone workflow supplies a Simulator build for Mac. Testing on an iPhone requires a signed device build.

<details>
<summary>Earlier reviews and retained behaviour</summary>

### v2026.12.20.2

**Android Preview 4 · local build 4 · data schema 14.** Read [SETUP.md](SETUP.md) for installation, backup transfer, release signing and device checks. Preview 4 has a separate app ID from earlier previews and the signed release.

#### Amounts and sites

Series, Circuit and Countdown accept an optional unit during setup or later. A group can prompt each time or use its usual amount. A matching marker default takes precedence for a known site. A single record can hold its own value and unit even if group tracking is off. Values range from 0 to 1,000,000 with up to four decimal places. Tally keeps its existing whole-number controls.

| Situation | Result |
| --- | --- |
| Series or Countdown reminder completed before placement | The record retains its time and amount. Placing the marker later completes the same record. |
| Circuit completion or skip | Completion uses the expected site. Skipping advances the turn without adding an amount. Correcting a skip adds one use and preserves the live turn. |
| Notification needs an amount or its defaults have changed | Open the reminder to review the amount before recording. |
| Group unit changed or turned off | Older observations keep their units. Incompatible marker defaults stay inactive. No automatic unit conversion occurs. |
| Blank amount | Activity and progress still include the record. A blank contributes no measurement. A recorded zero counts in the average. |

#### Reports and exports

**Reports → Quantities by group** shows missing counts and the number of records behind each average. **Report settings** defaults to excluding missing amounts. A group can instead count them as zero in its current unit. This leaves stored records unchanged. For example, 2 mL, 0 mL and one blank average 1 mL by default, or about 0.6667 mL with the zero setting. Both total 2 mL.

Totals combine only matching unit labels. History keeps measured and unmeasured rows separate when grouping. In the 14-day charts, a dot marks zero and a gap indicates no amount. CSV and HTML exports keep observed values separate from current defaults and marker overrides. A blank numeric cell stays blank, with the amount status and missing-value policy in separate columns.

#### Migration and recovery

- Schema 14 reads schemas 12, 13 and 14. Optional quantities stay absent in older records. An ordinary historical record count of 1 contributes no measured amount. Previously labelled Tally amounts retain their units.
- The Android update flow checks the saved log, decodes it again and verifies a separate local copy before installation. Validation covers collection counts and IDs, marker positions, record links, quantities, progress, schedules and responses. Changing the log requires another check.
- On opening a migrated log or finishing an update, Jabbity validates the data again. A pending installation also checks the original collections against the prepared copy. A validation or storage failure can pause saving. Keep the installation, open **Settings → Data** and export a recovery file before trying again.
- The app retains one pre-update copy locally. Clearing app data or uninstalling can remove it. Keep the original private JSON outside the app for the earlier version. Exported JSON is readable and excludes the device passcode.

#### Manual Android updates

The Android app contacts GitHub on **Check for updates** and **Download and verify APK**. Records stay on the device. The updater reads the latest public stable release from `themaptable-prog/Jabbity`. A draft, prerelease or Actions artifact cannot supply the update. Publishing requires a manual **Android release** run on the default branch with signing configured and publication selected.

- The updater checks the expected HTTPS download location, file size (up to 96 MiB), GitHub asset digest, release package, version, Android compatibility and supported data schemas. It verifies the APK again before handing it to Android. Installation needs user approval and may require permission to install from this source.
- **Preview 4** can install the same or a newer signed version as a separate app. There is no previous release certificate to compare on the first installation. Verify the publisher and save a portable backup. Restore it into the signed app and check the counts before moving alerts.
- **Installed signed release** requires a newer app version, a higher Android build number and the same signing certificate. Keep the signing key. There is no background check, silent installation or automatic downgrade.

#### Verification scope

Local runs passed 24 automated suites and 27 Java update policy checks. Chromium and WebKit exercised map entry, defaults, corrections, zero and missing amounts, mixed units, reports, exports, migration, recovery and phone layouts. Other tests cover reminders, storage failures, undo, offline use and simulated mobile bridges. The updater tests simulate GitHub and installer responses.

A separate migration test generated a sample log in the original v2026.12.20.1 app. Chromium and WebKit each reopened the log in this version and separately restored the JSON into an empty installation. Both paths preserved all four group types, six markers, five records, one pending location, seven responses, four schedules and the original Tally measurement. The Android and iPhone build inputs contain the same 18 web files. A local workflow check covered 15 trigger and publication choices.

A live transfer to a published signed release, an in-place Android upgrade, lock-screen delivery and iPhone device behaviour still need physical-device checks. The iPhone workflow produces an unsigned Simulator app for a Mac. Keep alerts enabled on only one installation and reopen it to refill the queue of 60 upcoming occurrences (formerly distinct alert times).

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
| Builds | Jabbity Android release is a manually started, default-branch-only workflow. It validates, signs, verifies and publishes the Android APK. Preview and iPhone jobs are removed from CI. |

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
