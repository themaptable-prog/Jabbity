# Jabbity v2026.12.20.2

Jabbity records timestamped body-map markers, repeated events, tallies, circuits and countdowns. It runs from a static folder, or as a bundled Android or iPhone app with local notifications. There is no account, server or cross-device sync.

**Before upgrading, choose Settings → Data → Back up to a file in the original app.** Keep the JSON private. Jabbity Preview 4 (local build 4) installs separately from earlier previews and the signed Android app. Restore into the empty installation, verify your records and schedules, then switch alerts to the new installation. Browser and iPhone logs also stay separate.

- [Installation, migration, signing and phone tests](SETUP.md)
- [Review, changes, test evidence and limitations](REVIEW.md)

## Record a site and an amount

**Series, Circuit and Countdown** can all record a site with an optional amount. Select **With units** when creating a group, or open **Settings → Groups** and choose **Set up units and amount** later. Tally keeps its own counting controls.

- **Ask each time** lets you accept a usual amount, change it for one entry or record without an amount. **Use default** saves the usual amount immediately. A marker default takes priority when its unit matches the group.
- To correct one entry, open **History** and select its amount. You can add an amount even with group units off. Changing defaults or switching units leaves earlier records intact.
- **Reports → Quantities by group** shows totals, averages and missing counts. A measured zero always counts. By default, missing amounts stay out of averages. In the group's **Report settings**, choose **Count missing as zero** to include them in the current unit only. Each record still counts toward activity. Reports keep different units separate.

## Reminders

Open **Reminders → Agenda** to see upcoming and due times. **Manage** affects one reminder. **View schedule** opens the repeating pattern for that group, marker or record. The same schedule editor opens from **Settings → Groups**. The editor shows what completion will do, how it repeats, which defaults apply and the next three times.

- **Series** records completion immediately. Attach a marker now or return to **For review**.
- **Circuit** records the expected site. Skipping advances the turn and preserves actual use history. Dismiss the skip from review or correct it with the actual time.
- **Countdown** counts a completed step immediately. A skipped step stays outstanding and the final placement can happen after alerts stop.
- **Tally** ties the reminder to one marker and unit. Use its usual amount, a fixed amount or enter a quantity each time.

**Review only** closes a follow-up without creating activity. Earlier follow-ups retain that behaviour on upgrade. Find older answers, including snoozes and skips, under **Reminders → History**. App and group defaults control successive snooze delays and which future skips go into **For review**.

Enable and test **Reminders → Phone alerts** on one installation. The native apps queue the next 60 distinct alert times across groups. Reopen Jabbity to refill the queue. The web app offers in-app reminders and calendar export. See the [setup guide](SETUP.md) for backups, physical-device checks and troubleshooting.

## Update on Android

Choose **Settings → About → Check for updates**. Jabbity contacts GitHub only when you check or download. It looks for the latest public, signed Android release. A push or a preview build alone will not make an update available.

Choose **Download and verify APK**, save a file backup and confirm in Android's installer. Preview 4 requires a file backup for the first transfer to the separate signed app. Later signed releases can update that app in place with the same signing key. Reopen it and check **Settings → Data** for the validation result. See [SETUP.md](SETUP.md) for permissions and recovery.

## Releases and GitHub Actions

The app uses **vYYYY.MM.DD.N** with the Sydney release date. The first release of each day is 1. Use `npm run release:next` once when preparing a new release and commit the changed metadata and `sw.js`. Run `node tools/release.mjs` to check the version. Rebuilding a commit keeps its version.

Every push or pull request runs checks and requests both previews in parallel. The [mobile workflow](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml) also defaults to **Both previews** on manual runs. Wait for all checks before using a preview. The iPhone download runs in Simulator on a Mac. Physical devices need a signed build. To publish an Android update, configure release signing, run **Android release** manually on the default branch and enable **Publish a public update**.

## Working on the app

The repository root remains ready for GitHub Pages. Keep `index.html`, scripts, CSS, assets, the manifest and the offline worker together. A local HTTP server such as `python3 -m http.server 8765 --bind 127.0.0.1` lets you try the web app at [localhost](http://127.0.0.1:8765/). Ordinary HTTP on a network IP may disable offline installation. Use HTTPS to host it. When updating the installed web app, close all Jabbity tabs after an online visit and reopen so the new worker can take over. Use Settings → About to confirm the version. Clearing site data can remove the log.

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
| `lib/` | Schema 14, field validation, limits and shared record types. |
| `app/store.js`, `app/undo.js`, `app/backup.js`, `app/migration.js` | Storage, undo, recovery, portable backups and upgrade validation. |
| `app/quantity.js`, `app/quantity-ui.js`, `app/reports.js` | Units, defaults, entry, totals, averages and exports. |
| `app/events.js`, `markers.js`, `rotation.js`, `history.js`, `rows.js` | Event ownership, history, tallies, circuits and countdowns. |
| `app/schedule.js`, `app/schedstrip.js`, `app/groupcard.js` | Calendar and elapsed time calculations, live map strip and group editor. |
| `app/activity.js`, `app/reminder-model.js` | Targets, transaction handling, placement and corrections. |
| `app/reminder-editor.js`, `app/agenda.js`, `app/record-reminders.js` | Shared editor, scoped edits, source links and group transfers. |
| `app/reminder-preferences.js`, `app/review-list.js` | Snooze sequences, inherited defaults, skipped turns and decisions. |
| `toggles.js`, `css/toggles.css` | On, Off, mixed and disabled buttons with keyboard and touch handling. |
| `reminders.js` | Device permission, notification queue, test alerts, tap routing and web calendar export. |
| `look.js`, `styles.js`, `preview.js`, `mapdraw.js` | Style rules, previews and map visibility. |
| `camera.js`, `gestures.js`, `ladder.js`, `navigation.js`, `setnav.js` | Map gestures, responsive navigation, drawer and settings search. |
| `app.js`, `app.css`, `css/` | Application boot, shared render functions, theme and responsive styling. |
| `mobile/bridge.js` | Native startup, verified private recovery files and sharing. |
| `app/updates.js`, `mobile/updater/` | Android release checks, APK validation and handoff to Android. |
| `tools/`, `.github/workflows/` | Offline cache, build preparation, release signing and CI. |
| `tests/` | Browser, migration-related, failure path, layout, offline and native bridge regressions. |

These are ordered classic scripts sharing the existing app state. They remain individually editable. The build assembles them for the native WebView and checks their syntax together. Keep cross-file dependencies explicit and test both the folder and bundled editions.
