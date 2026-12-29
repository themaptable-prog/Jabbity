# Jabbity v2026.12.30.1

**Agenda and Body update.** The Windows package Jabbity-Release-v2026.12.30.1.ps1 checks the upstream GitHub revision, publishes the source changes to main, starts the existing signed Android workflow and downloads the public APK after checksum verification. Use -Test for offline package checks or -Export to extract the project. No Cloudflare update is required for these interface changes.

**Reminders** opens with the current due list, then unanswered missed times if nothing is due, then Upcoming. Recent shows responses in the past 24 hours. A filled pin keeps the selected group or upcoming date on this device for the current profile. Returning to All groups or Today clears the corresponding pin. A notification can temporarily open another group.

**Place markers** lists completions that still need a site across all groups for the active person. The location icon on Body opens the same list. Adding the site preserves the recorded time. In the Body group picker, tap the name to select and show a group. The tick marks the selected group. Use the visibility control independently or the information icon for group details.

**Cloudflare setup and updates from exported source** — Extract the entire source folder. On Windows, open Jabbity-Cloudflare.cmd or run `./Jabbity-Cloudflare.ps1` in PowerShell. Choose option 8 to test the launcher without credentials. Choose option 2 and staging for the first deployment. [Read the prompts and recovery guide](CLOUDFLARE.md). The launcher is separate from the signed Android release workflow.

**Combined pilot · Stage 10 validation.** Use [STAGES.md](STAGES.md) for the current build, test path and limits. Start with disposable data. Follow [CLOUDFLARE.md](CLOUDFLARE.md) for the optional relay. No Stage 1 installation is needed. The original log and private profiles have separate storage. Switching profiles replaces active local alerts and widgets.

Jabbity records timestamped body-map markers, repeated events, tallies, circuits and countdowns. It runs as a web app or as a bundled Android or iPhone app with local notifications. Each installation keeps its own log. There is no account or cross-device sync.

**Android release build reliability.** The release workflow now keeps the Gradle dependency cache across app-only version changes, uses Google Cloud’s documented Maven Central mirror, falls back to canonical Maven Central if necessary and still requires every check and signature verification. The same workflow and permanent signing configuration are preserved.

**Android widget controls and dark mode.** Both home-screen widgets can select individual groups or all groups, and can use system, dark or light themes. Body supports responsive resize, zoom, bounded pan and front/back views.

**Calculated reminder fields.** Marker rules can show the effective reminder time, date, precise remaining/overdue duration, or both. Marker details and group reminders use the same calculation, and recorded date suppression is independent. Agenda rows link to the actual site or the complete-and-place flow. Android and iPhone native builds include a read-only reminders widget and a body-map widget.

## Install this update

The exported project contains the full GitHub source. The GitHub workflow builds and publishes a signed Android release only. iPhone source remains available for a local Xcode build. No privately signed APK is included.

1. Back up the existing app through **Settings → Data → Back up to a file**.
2. Copy the complete source into the GitHub repository and push it to main, including the hidden .github folder. Manually run the release workflow at https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml.
3. For ongoing Android updates, publish a signed release using the same permanent key each time. The first migration from Preview 4 to the signed app uses the private JSON backup. Later compatible signed releases install in place.
4. Reopen Jabbity, check the version and data validation result, and verify the log and notification permissions. See the setup guide for detailed steps.

- [Installation, migration, signing and phone tests](SETUP.md)
- [Review, changes, test scope and limitations](REVIEW.md)

## Next-reminder labels on the Body map

Open **Settings → Styles**, edit the rule used by the desired markers, and find **Marker text → Calculated reminder fields**. Choose time remaining/overdue, date and time, date only, time only, or both. Select above or below, then choose the scope:

- **Automatic by group type:** prefer a reminder linked to this marker or its records. For Series and Countdown, otherwise show the next group activity; for Circuit and Tally, only show a known site.
- **This marker only:** linked marker/record reviews, a Tally schedule targeting this marker, and the currently actionable Circuit site.
- **Next activity for the group:** the group's next activity, not a review of an old record. The label says Group so it cannot be mistaken for a specific site.
- **Any reminder for the group:** also includes group and record review reminders.

**Next actionable (due first)** shows a current due time, then the earliest upcoming time, then an unresolved overdue item if nothing is upcoming. **Upcoming only** shows the next future effective time without claiming a future ordered turn whose site is not yet known. Snoozes, future exceptions, paused schedules, answered occurrences and rolling anchors are respected. Long countdowns retain days, hours and minutes.

Calculated timing is independent of recorded dates/times and their group suppression switch. The Body refreshes while visible; marker details show the same timing and a shortcut to the occurrence even when the style does not show it. Existing active rule scopes remain unchanged; choose Automatic if a previous marker-only rule should show group activity for a Series or Countdown. Historical report/replay maps omit live calculated timing so it is never confused with a recorded activity. Cached widget images use absolute times in place of live countdowns.

## Home-screen widgets

In a native build open **Settings → Privacy → Home screen widgets** and turn on **Allow widgets to show my reminders and body map**. Confirm the privacy message. Add either widget using the phone's own widget picker.

- **Jabbity reminders:** a compact chronological snapshot of one upcoming/actionable reminder per schedule. Use ‹ and › to cycle through groups and All groups; tap a selected group name to return to All groups. Tap a row to open that exact occurrence. Resize to display more rows.
- **Jabbity body:** read-only markers, colours, labels and next/last rings. Use the same group controls, Front/Back, − and + to zoom from 1× to 4×, and the directional arrows (shown when zoomed in). Zooming all the way out fits and recentres the map. Long-press the widget and drag the launcher's resize handles to change the available size. Tap the map to open Body on that side; no widget control records an event or moves a marker.
- **Theme:** Each Android widget has its own Auto/Dark/Light button. Auto follows the system appearance at the next widget refresh; Dark and Light override it immediately. The background, body silhouette, controls, text and reminder rows all adapt. Group selections and camera positions are independent per widget and independent of the app's temporary group visibility/filter. Permanently hidden markers and style hiding rules still apply. All groups shows the newest 200 drawable markers; a single group can show its newest 200, with a 200+ indicator if more are available.

Widgets are local to this device and opt-in because their content is visible outside the app, including while Jabbity's passcode screen is locked. Disable sharing to clear snapshots. They show their last update time; reopening Jabbity, recording or responding refreshes the snapshot. The operating system controls background presentation. Configured next-time image annotations show the actual scheduled date/time rather than a stale countdown. Other image annotations are snapshot values, not a live timer. Android widget camera, theme and group settings are per widget. Android launchers do not send free drag or pinch gestures to home-screen widgets, so zoom and pan use the on-widget controls. The iPhone widget source remains on the previous controls and camera settings. iPhone interactive widgets require iOS 17+ and a signed App Group-enabled app and extension. See SETUP.md.

## Work with groups

The active group appears below the Body toolbar. **Tap its name** for the group picker or **hold it** to open that group's details.

| Control | Effect |
| --- | --- |
| Group name in the picker | Open its details without changing the recording target. |
| **Show** | Turn one group on or off on Body and the Ladder for this session. History, reports and reminders are unaffected. |
| **Use** | Make this the active group for recording and show it. Hiding the active group pauses new placements until you show it or choose another. |
| **All on**, **All off**, **Active only** | Change map visibility in one step. |
| **+ Group** | Create another group. |

**Settings → Groups** opens the same details. Write general information in **Group notes** and check for **Saved**. Notes travel in JSON backups and stay out of alerts and shared reports. **Markers**, **Events** and **Reminders** each start with three rows. Choose **Show all** to scroll through up to ten visible rows at a time, then **Show 3** to collapse. Tap a row to open that item. Recurring schedules take one row each.

## Record a site and an amount

**Series, Circuit and Countdown** can all record a site with an optional amount. Select **With units (except Tally)** when creating a group, or open **Settings → Groups** and choose **Set up units and amount** later. Tally keeps its own counting controls.

- **Ask each time** lets you accept a usual amount, change it for one entry or record without an amount. **Use default** saves the usual amount immediately. A marker default takes priority when its unit matches the group.
- To correct one entry, open **History** and select its amount. You can add an amount even with group units off. Changing defaults or switching units leaves earlier records intact.
- **Reports → Quantities by group** shows totals, averages and missing counts. A measured zero always counts. By default, missing amounts stay out of averages. In the group's **Report settings**, choose **Count missing as zero** to include them in the current unit only. Each record still counts toward activity. Reports keep different units separate.

### Show the last amount on a marker

Go to **Settings → Styles**, choose a style, open the rule that draws the marker and find **Marker text → Last amount and unit**. Choose **On the marker**, **Above the marker**, **Below the marker** or **Not shown**. Amount labels are off by default. Check the sample and any shared-rule notice. A style can use different rules for different sites, so adjust each relevant rule.

The label reads the latest record at that site. A dash means there is no measured amount. A recorded zero keeps its unit. If the amount and number both request the centre, the number moves above. Symbols and pictures keep their face, with a stored centre amount shown below. Use the group's **Appearance → Hide last amount** to suppress this label just for that group. A Tally keeps its separate next-tap value and running total.

## Reminders

Body shows a single reminder. Tap it to review that time. A reminder due now takes priority, followed by the next upcoming time. Older unanswered items remain available in **Reminders → Agenda → Due**.

In **Agenda → Upcoming**, each repeating schedule normally shows one next time and a countdown. Tap the **time** for this reminder's actions, the **group name** for group details or a **marker label** for its linked marker or record. Choose **View schedule** for the repeating pattern.

### Change selected future times

1. Open **Reminders → Schedules → Future exceptions** on a recurring schedule with future times.
2. Select one or more reminders. Use **From date**, **Next** or **Previous** to browse. Selections carry across pages. **Changed only** finds existing adjustments.
3. Choose **Adjust**, then move the selected times earlier or later, set a local clock time or restore their original times. You can also reuse a preset.
4. Review every proposed change and confirm. The underlying repeat pattern stays intact. **Recently used** keeps up to eight adjustments without names, dates, groups or marker links.

A rolling activity schedule offers only its next known time. Circuit and Countdown turns keep their original order. When a changed reminder becomes due, answer it in **Due**. Its original time and your reply remain in **Reminders → History**.

### What a reply does

- **Series** records completion immediately. Attach a marker now or return to **For review**.
- **Circuit** records the expected site. Skipping advances the turn and preserves actual use history. Dismiss the skip from review or correct it with the actual time.
- **Countdown** counts a completed step immediately. A skipped step stays outstanding and the final placement can happen after alerts stop.
- **Tally** ties the reminder to one marker and unit. Use its usual amount, a fixed amount or enter a quantity each time.

**Review only** closes a follow-up without creating activity. Earlier follow-ups retain that behaviour on upgrade. Find older answers, including snoozes and skips, under **Reminders → History**. App and group defaults control successive snooze delays and which future skips go into **For review**.

### Phone alerts

When a reminder is due or upcoming and alerts need attention, tap the notice at the top of the native app. Choose **Enable phone alerts** and allow notifications. On Android, follow **Allow precise alarms** if offered, return and check the queue. For a blocked permission, check the phone's settings and choose **Check again** in Jabbity.

Enable and test **Reminders → Phone alerts** on one installation. The native apps queue up to 60 individual upcoming notifications across groups, including separate notifications for simultaneous occurrences. Expand each for its own reply. **Reminders → Agenda → Due** lets you tap an unanswered time and choose **Resend notification**, even if you swiped the alert away. Resending does not snooze, change the time or create a record. **Phone alerts** includes a switch to hide group, label and amount details on the lock screen. Reopen Jabbity to refill the queue. The web app offers in-app reminders and calendar export. See the [setup guide](SETUP.md) for backups, physical-device checks and troubleshooting.

## Check GitHub for signed Android releases

Choose **Settings → About → Check for updates**. Jabbity contacts GitHub only when you check or download. It looks for the latest public, signed Android release. Publishing follows successful validation, building and signing in the manually started release workflow. Preview APKs never appear in this checker.

Choose **Download and verify APK**. Jabbity attempts to create a local recovery copy and recommends saving a portable file backup. If the copy cannot be verified, choose **Continue without backup** and confirm the risk. The installed app must already support optional backups; downloading a newer APK cannot fix the older app’s own installer controls. A damaged optional recovery file no longer makes a separately validated current-schema log unreadable. APK digest, signing key, package, version and data-format compatibility checks remain mandatory. The preview installs the signed app separately; its log does not transfer automatically. Later signed releases update in place with the same signing key. Reopen it and check **Settings → Data** for the validation result. See [SETUP.md](SETUP.md) for permissions and recovery.

## Releases and GitHub Actions

The app uses **vYYYY.MM.DD.N** with the Sydney release date. The first release of each day is 1. Use `npm run release:next` once when preparing a new release and commit the changed metadata and `sw.js`. Run `node tools/release.mjs` to check the version. Rebuilding a commit keeps its version.

The [Jabbity Android release workflow](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml) runs manually only. Select **Run workflow → main → Run workflow**. It checks the app, builds and signs the APK, verifies the signed package and publishes the new public GitHub release with a checksum. Keep using the existing permanent signing key. There are no preview or iPhone workflow choices. Do not create the release tag yourself: the workflow creates it after verification. A tag that already exists requires a new version. GitHub Pages deployment may still run separately on a push.

## Working on the app

The repository root remains ready for GitHub Pages. Keep `index.html`, `app.js`, `app.css`, app, lib, vendor, css, assets, the manifest and the offline worker together. Never publish local cloud configs, .dev.vars files, tests containing real data, backups or operator credentials. A local HTTP server such as `python3 -m http.server 8765 --bind 127.0.0.1` lets you try the web app at [localhost](http://127.0.0.1:8765/). Ordinary HTTP on a network IP may disable offline installation. Use HTTPS to host it. When updating the installed web app, close all Jabbity tabs after an online visit and reopen so the new worker can take over. Use Settings → About to confirm the version. Clearing site data can remove the log.

Use Node 24 and npm for tests and phone builds. Run from the project root.

```sh
npm ci
npm run build
npx playwright install --with-deps chromium webkit
npm test
```

On Windows and macOS, use `npx playwright install chromium webkit`. To run just one suite, use `npm test -- tests/schedule.cjs`. The tests use a temporary loopback server and synthetic data. No device keys are required.

Always run `npm run build` after editing front-end files and commit the updated `sw.js`. The worker stores the application files only. Its cache name comes from their contents. Run `node tools/icons.mjs` before building if the icon changed. Native builds use `npm run android` or `npm run ios` and generate the native platform from the pinned dependencies. Put lasting platform changes in `tools/mobile.mjs`, `mobile/` or the Capacitor config. Local signing choices in the ignored Xcode project stay local.

| Where | Responsibility |
| --- | --- |
| `index.html` | Screen markup and script order. Keep the schema first and the app boot after its dependencies. |
| `lib/` | Schema 16, field validation, limits and shared record types. |
| `app/store.js`, `app/undo.js`, `app/backup.js`, `app/migration.js` | Storage, undo, recovery, portable backups and upgrade validation. |
| `app/quantity.js`, `app/quantity-ui.js`, `app/reports.js` | Units, defaults, entry, totals, averages and exports. |
| `app/events.js`, `markers.js`, `rotation.js`, `history.js`, `rows.js` | Event ownership, history, tallies, circuits and countdowns. |
| `app/groupbar.js`, `app/groupcard.js`, `app/group-detail.js` | Body group picker, group editor, notes and lists. |
| `app/schedule.js`, `app/schedstrip.js`, `app/future.js` | Calendar and elapsed time calculations, single Body reminder and future exceptions. |
| `app/activity.js`, `app/reminder-model.js` | Targets, transaction handling, placement and corrections. |
| `app/reminder-editor.js`, `app/agenda.js`, `app/record-reminders.js` | Shared editor, scoped edits, source links and group transfers. |
| `app/reminder-preferences.js`, `app/review-list.js` | Snooze sequences, inherited defaults, skipped turns and decisions. |
| `toggles.js`, `css/toggles.css` | On, Off, mixed and disabled buttons with keyboard and touch handling. |
| `notification-model.js` | Exact occurrence identity, notification description and stable IDs. |
| `reminders.js` | Device permission, notification queue, guarded replies, redelivery, test alerts, tap routing and web calendar export. |
| `look.js`, `styles.js`, `preview.js`, `mapdraw.js` | Style rules, previews and map visibility. |
| `camera.js`, `gestures.js`, `ladder.js`, `navigation.js`, `setnav.js` | Map gestures, responsive navigation, drawer and settings search. |
| `app.js`, `app.css`, `css/` | Application boot, shared render functions, theme and responsive styling. |
| `mobile/bridge.js` | Native startup, verified private recovery files and sharing. |
| `app/updates.js`, `mobile/updater/` | Android release checks, APK validation and handoff to Android. |
| `tools/`, `.github/workflows/` | Offline cache, build preparation, release signing and CI. |
| `tests/` | Browser, migration-related, failure path, layout, offline and native bridge regressions. |

These are ordered classic scripts sharing the existing app state. They remain individually editable. The build assembles them for the native WebView and checks their syntax together. Keep cross-file dependencies explicit and test both the folder and bundled editions.
