# Jabbity 2.199.0

Jabbity records timestamped body-map markers, repeated events, tallies, circuits and countdowns. It runs from a static folder, or as a bundled Android or iPhone app with local notifications. There is no account, server or cross-device sync.

**Before upgrading, make a file backup in the original app under Settings → Data.** The browser, Android preview, Android release and iPhone installations have separate storage. Keep the backup private. Never commit it to GitHub.

- [Installation, migration, signing and phone tests](SETUP.md)
- [Review, changes, test evidence and limitations](REVIEW.md)

## Reminders

Open the **Reminders** tab and choose **+ Reminder** for a group, marker or individual record. **Manage** separates the current time from the whole series. A bell beside a record opens its reminders. Use **Schedules** for pauses and changes to repeating times. A fixed group schedule can be answered by logging. Independent reminders are completed manually.

**Reminders → Phone alerts** controls on-device delivery and group muting. Browser users can export a calendar file in **Schedules**. See the [reminder guide](SETUP.md#use-the-reminders-tab) for details.

A push or merge to `main` runs checks, then builds an Android preview APK and an iPhone Simulator app. Pull requests run checks only. Signed Android releases remain a manual choice.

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
| `index.html` | Screen markup and ordered list of 64 scripts. Keep the schema first and the app boot after its dependencies. |
| `lib/` | Schema 12, field validation, limits and shared record types. |
| `app/store.js`, `app/undo.js`, `app/backup.js` | Primary store, undo, recovery, JSON and merge or replace. |
| `app/events.js`, `markers.js`, `rotation.js`, `history.js`, `rows.js` | Event ownership, history, tallies, circuits and countdowns. Files in this and the following four rows live in `app/`. |
| `schedule.js`, `schedstrip.js`, `groupcard.js` | Time calculation, live map strip and group editor. |
| `reminder-model.js`, `reminder-editor.js`, `agenda.js`, `record-reminders.js` | Independent reminders, scoped edits, agenda, source links and group transfers. |
| `toggles.js`, `css/toggles.css` | On, Off, mixed and disabled buttons with keyboard and touch handling. |
| `reminders.js` | Device permission, notification queue, test alerts, tap routing and web calendar export. |
| `look.js`, `styles.js`, `preview.js`, `mapdraw.js` | Style rules, previews and map visibility. |
| `camera.js`, `gestures.js`, `ladder.js`, `navigation.js`, `setnav.js` | Map gestures, responsive navigation, drawer and settings search. |
| `app.js`, `app.css`, `css/` | Application boot, shared render functions, theme and responsive styling. |
| `mobile/bridge.js` | Native startup, verified private recovery files and sharing. |
| `tools/`, `.github/workflows/` | Offline cache, build preparation, release signing and CI. |
| `tests/` | Browser, migration-related, failure path, layout, offline and native bridge regressions. |

These are ordered classic scripts sharing the existing app state. They remain individually editable. The build assembles them for the native WebView and checks their syntax together. Keep cross-file dependencies explicit and test both the folder and bundled editions.
