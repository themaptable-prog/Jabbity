# Jabbity v2026.12.20.1

## Install the supplied Android preview

**Back up in the old app first.** This APK installs as **Jabbity Preview 3** alongside the earlier preview. It uses a new package ID, `com.themaptable.jabbity.preview3`, and a new preview signing key. Expect an empty log on first launch. Copy your groups and reminders across with a backup. The original log remains in the old installation.

1. In your current app, open **Settings → Data → Back up to a file**. Save the JSON somewhere private outside the app. Confirm you can find it and keep a second copy. Note your marker and record counts and the next scheduled time.
2. Keep the old installation and its data. Open **Jabbity-Preview-v2026.12.20.1.apk** on the Android phone and choose **Install**. If Android asks for permission to install from your file manager, allow it only for a trusted file and revoke the permission afterwards. Leave device security protections enabled.
3. Launch **Jabbity Preview 3**. Keep alerts off here during the transfer. Open **Settings → Data → Restore from a file**, select the JSON, check its date and counts, then choose **Replace** for this empty installation.
4. Check the group names, recent records, map positions, Countdown progress, **Reminders → Schedules** and the next due times. Close and reopen the new app. Recheck the data and set up the startup passcode and automatic backups if you use them.
5. **Run alerts in just one installation.** In the old app, choose **Reminders → Phone alerts → Turn off alerts**. Check that it shows **Off**. Remove any duplicate calendar reminders. Then enable and test alerts in Preview 3 as described below. Each installation keeps an independent copy, so make new entries in one app.

The supplied APK uses Android version code 3 and requires Android 7.0 or later. If Android offers **Update** for an existing Preview 3 or reports a signature conflict, preserve that installation and back it up before proceeding. A GitHub preview can use a different signing key even when its filename matches this APK. For ongoing updates, use a signed Android release with your own permanent key.

### Choose the right restore option

- **Replace** loads the backup’s log, schedules, response history and portable settings. It removes destination records absent from the file. Back up a populated destination first.
- **Merge** adds missing items. It keeps local settings and can bring across a later marker placement or an answer to an earlier snooze. Conflicting answers or incompatible course or circuit histories can stop the merge. Keep both original backups if that happens.
- The new format reads logs and backups from schema 12, including Jabbity 2.199.0. It saves in schema 13. Keep the original JSON for use with the older app. Existing extra reminders start as review-only. For older Countdowns the app counts active markers once each, even if you reused them.
- The browser, native apps and Android variants each keep their own data. Phone alert preferences, passcode and automatic file access stay with the installation. A local recovery copy helps on that device only. Keep a separate private backup before uninstalling, clearing app data or changing phones. The startup passcode protects the interface. JSON files contain readable log data.

## Enable and check phone alerts

1. Open **Reminders → Phone alerts → Enable phone alerts**. Allow notifications. On Android, choose **Allow precise alarms** if offered, grant access under **Alarms & reminders** and return to Jabbity.
2. Choose **Test in 15 seconds**, then lock the screen. This checks basic delivery. Use a sample schedule to test **Complete**, **Snooze** and **Skip** on a real due alert.
3. Choose **Check again**. Verify the next time, the number queued and each group’s alert switch. Muting a group silences its schedules and record reminders on that phone. They remain in the agenda.
4. If alerts are late or silent, check notification permissions, sounds and the group switch. On Android check notification categories, precise alarms, Do Not Disturb and battery restrictions. Reopen Jabbity after any force-stop. On iPhone check Focus and Scheduled Summary. Test again after a reboot or a change of time zone.

### What happens on the lock screen

Alerts hide group names and notes. A plain tap opens Jabbity. Dismissing an alert leaves the reminder unanswered. On eligible alerts, expand the notification to see the reply buttons. They open Jabbity and wait for unlock. The app checks the original reminder and current target before saving the reply. Shared times, changed targets, an amount that needs entry or a snooze that needs a decision can take you to the agenda. Check History before repeating an action.

### How far ahead alerts are queued

The phone holds up to **60 distinct future alert times** across enabled groups. Several reminders at one instant share one alert. Open Jabbity before the last queued time to refill the list. One hourly schedule can use the entire window in roughly 60 hours. Check the queue again after travelling or changing the clock. Phone settings can delay or silence alerts. Keep an independent reminder for anything time-critical.

## Set up a schedule and use reminders

A schedule sets the timing and action. A reminder is one time on that schedule.

- For a main activity schedule, open **Settings → Groups**, select the group and choose **Add schedule** or **Edit schedule**. The same editor opens from **Reminders → Schedules** when you select a group. **Fixed start** keeps a regular pattern. **Last completion** counts an interval from the last matching record or the starting time. Check the preview before saving.
- For a separate reminder, choose **+ Reminder** or the bell beside a marker or record. A bell with existing reminders opens their list. Choose a group and link, then **Review only** or **Log the next activity**. Reviewing an existing record closes the reminder without adding another record. Choose **Once** or a repeating interval and optional end.
- For calendar-based schedules, check the calendar zone on the schedule card. Times appear in the device’s current zone. Review the next few times around daylight saving changes, especially if you chose elapsed 24-hour days.

### What Complete and Skip do

| Group | Complete | Skip |
| --- | --- | --- |
| Series | Creates one record at completion. Go to **For review → Location needed → Place marker** and tap the map to attach its location. Cancelling leaves it pending. | Closes that time without creating a record. |
| Circuit | Records the expected site and advances once, like tapping that site. | Records the skipped site and lap, advances the circuit and leaves the last actual use intact. Passing the final site can finish a counted lap. |
| Countdown | Uses one step immediately. You can place the marker later, even after reaching zero. | Leaves that step outstanding for the next opportunity. |
| Tally | Logs the amount at the selected marker. Choose **Use marker amount**, **Fixed amount** or **Ask each time**. Check the unit. You can adjust the amount for one reply. | Leaves totals unchanged. |

For a Circuit or Countdown, respond to the outstanding turn before later ones. If a matching map action has already answered a reminder, check **History** before adding another record. If a Countdown schedule ends with steps remaining, use **Extend schedule** or **Finish early** in the group. Finishing early pauses reminders and preserves the remaining steps.

### Find the right control

| Where | What changes |
| --- | --- |
| **Agenda → Upcoming** or **Due** | Filter by group or jump to a future date. Use **Open group**, **Open marker** or **Open record** to visit the source. |
| **Manage → This reminder only** | Complete, skip, snooze or **Move time** for this occurrence. Check the proposed time. Moving one time leaves the rest of a fixed schedule in place. |
| **Delete this one** | Removes one occurrence. **Delete reminder** removes a one-off. Each asks twice. Cancelling either prompt keeps the reminder. |
| **Schedules → Edit series** | Review the effect on future times. Changing an extra reminder’s timing replaces outstanding times and snoozes. The main schedule matches existing changes by original time. Check the preview and confirmation. |
| **Pause series** and **Resume series** | Times during the pause are skipped. Earlier unanswered times can reappear. The original end date or count stays in place. |
| **Delete series** | After two confirmations, removes the remaining reminders and snoozes in that series. Records, response history and pending locations remain. |
| **For review** | Place missing locations, open skipped turns and resolve settings under **Needs a decision**. **Dismiss from review** keeps the skip in History. **Correct to completed** on an eligible Circuit skip asks for the actual time and preserves the live turn. |
| **History** | Check original due times, snoozes, moves, responses and linked records. **Reopen** appears for eligible acknowledgements. **Undo completion** can reverse the latest activity reply in this session while it remains your most recent edit. Check the effect before confirming. |

### Snooze and skip defaults

Open **Reminders → Schedules → App defaults**. Select a group for **Group defaults**, also available under **Settings → Groups → Snooze and skips**. The app starts with a 10-minute delay. A group can override it and an individual schedule can override the group. Choose **Use app default** or **Use group default** to inherit again.

**Gradual** delays the first snooze by 10 minutes, the second by 30 and the third by 60. A new occurrence starts at the first delay. **Custom sequence** lets you add and reorder delays in minutes, then repeat the last delay, restart or ask each time. Check the displayed snooze time and any overlap warning. Both scheduled times remain available if they overlap.

Circuit skips appear in **For review** by default. Other skips stay in History. Change this by group type in **App defaults** or override it for one group. Existing review items stay until you handle or dismiss them.

Linked reminders follow a moved marker or record. If the group type changes, activity reminders pause for review. Check the new action, save it and explicitly resume. Deleting the source leaves linked reminders with the group. A group merge keeps the destination’s main schedule and converts the source’s main schedule to a separate review reminder. Deleting a whole group also deletes its records and responses.

## Put the source into GitHub

The Android APK is ready to test independently. To enable the new builds in [themaptable-prog/Jabbity](https://github.com/themaptable-prog/Jabbity), publish the updated source including the hidden `.github` folder. The starting point for this release was [commit c95db56](https://github.com/themaptable-prog/Jabbity/tree/c95db5693fdf2021d43536952aeff77502b9e592).

1. In GitHub Desktop, select the repository and fetch and pull. For a fresh clone, use **File → Clone repository → URL** with `https://github.com/themaptable-prog/Jabbity.git`. Preserve any uncommitted work.
2. Create a branch such as `reminders-2026-12-20-1` and open it in Explorer or Finder. Extract the source archive elsewhere.
3. Copy the contents of the extracted folder containing `index.html` into the clone’s root. Keep the clone’s own `.git` folder. Confirm that `.github/workflows/mobile.yml`, `tools/check-mobile.sh`, `package.json`, `app/`, `lib/` and `index.html` are in the expected places. Include the updated `sw.js`. Keep APKs, backups and signing material outside the repository.
4. Review the changed files, especially any edits made since the starting commit. Commit and publish the branch. Open a pull request, check the results and merge into `main`. For GitHub Pages, keep serving the complete repository root and open the original web address to retain browser storage.

### Find Android and iPhone builds

Open [Jabbity mobile in GitHub Actions](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml) and select the run for the new commit. The workflow starts preview builds alongside the checks. **Wait for the checks to pass before installing a preview**, even if a download appears earlier.

| Event or manual choice | Jobs requested |
| --- | --- |
| Push, pull request or **Both previews** | Checks, Android preview APK and iPhone Simulator app in parallel |
| **Android preview** | Checks and Android preview APK |
| **iPhone simulator** | Checks and iPhone Simulator app |
| **Android release** | One job on the default branch runs checks, builds and signs the release. The separate checks and simulator jobs are skipped. |

1. To request both builds yourself, choose **Run workflow → main → Both previews → Run workflow**. GitHub requires write access and the workflow on the default branch for the manual control.
2. Sign in and open the run summary. Use the download links or **Artifacts**. Names include the version and run number. Extract the Android archive to find the APK and `SHA256SUMS.txt`. The simulator archive contains a second zip for the Mac.
3. If jobs show **Skipped**, check the commit, trigger and manual choice. Re-running an older run uses its older workflow. Start a fresh run on the updated branch. If GitHub asks for approval on a pull request, review the code before approving. For a failed run, open the first failed step and read its log.

See GitHub’s guides to [manual runs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) and [artifact downloads](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts).

### Sign Android releases for ongoing updates

Use the same permanent signing key and release app ID `com.themaptable.jabbity` for every release. If you already have a release key, retain it. For the first release, install [Node.js 24](https://nodejs.org/) and [JDK 21](https://adoptium.net/temurin/releases/?version=21) on your computer. From the project root run this once.

```sh
node tools/signing-key.mjs
```

The helper creates `Jabbity-signing` under your home folder and refuses to overwrite it. It contains `jabbity.p12` with alias `jabbity` and two text files. Keep a secure private backup of the folder. Never publish the key or the secret values.

In [Actions secrets](https://github.com/themaptable-prog/Jabbity/settings/secrets/actions), use **New repository secret** twice. Copy the contents of each matching text file into its secret.

| Secret | Local file |
| --- | --- |
| `JABBITY_KEYSTORE_BASE64` | `JABBITY_KEYSTORE_BASE64.txt` |
| `JABBITY_KEYSTORE_PASSWORD` | `JABBITY_KEYSTORE_PASSWORD.txt` |

Review workflow and signing changes before running **Android release** on `main`. Download the signed APK. For the first switch from a preview, follow the backup, restore and alert handover above. Later releases signed with that same key can update the installed release. See [Android app signing](https://developer.android.com/studio/publish/app-signing) and [Android alarm behaviour](https://developer.android.com/develop/background-work/services/alarms).

### Prepare the next dated release

Keep **v2026.12.20.1** for this source. For the next release, run `npm ci`, then `npm run release:next` once. The command uses the Sydney calendar date. A second release on 20 December 2026 becomes **v2026.12.20.2**. The first release on 21 December becomes **v2026.12.21.1**.

Commit the updated `package.json`, `package-lock.json`, `app/base.js` and `sw.js` with the source changes. Run `npm run build` again after any further front-end edits. Use `node tools/release.mjs` to display the version without advancing it. Apple’s marketing version and npm use three numbers, currently `2026.1220.1`. GitHub uses its [workflow run number](https://docs.github.com/en/actions/reference/workflows-and-actions/variables) for the native build number. Start a fresh run to increase it. Re-running the same run keeps its number.

## Use Jabbity on iPhone

### Safari and the Home Screen

Open the HTTPS site in Safari and choose **Share → Add to Home Screen**. Open the installed web app before restoring your backup. It offers the map, records, reports, offline cache and in-app agenda. Closed-app phone alerts require the native app. In the web edition, **Reminders → Schedules → Save calendar file** exports up to 30 upcoming times for that schedule. Check that your calendar retained the alarms. Imported calendar entries are static. Remove old copies after changes or before enabling native alerts.

### iPhone Simulator on a Mac

GitHub produces an unsigned simulator app. Extract the artifact and its inner `Jabbity-Simulator-v2026.12.20.1.zip`. With an iPhone simulator running, open Terminal in the folder containing `App.app` and run `xcrun simctl install booted App.app`. A physical iPhone requires a separate signed device build.

### Native alerts on a physical iPhone

Use a Mac with [Xcode 26 or later and its command line tools](https://capacitorjs.com/docs/v8/getting-started/environment-setup), Node.js 24 and an Apple account. From the project root run the following.

```sh
npm ci
npm run ios
npx cap open ios
```

1. Add your Apple account in Xcode settings. In the **App** target’s **Signing & Capabilities**, enable automatic signing and select your team. If needed, choose a unique bundle identifier you control. Keep it stable for updates.
2. Connect and trust the iPhone. Enable Developer Mode if requested. Select the phone as the destination and choose **Run**. Follow the restore and alert tests above. Personal testing builds can require periodic re-signing. See [Apple’s device testing guide](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices).
3. For [TestFlight](https://developer.apple.com/testflight/), use an Apple Developer Program team, an App Store Connect app record and a unique build number. Choose a device destination, then **Product → Archive** and distribute through App Store Connect. The supplied workflow leaves submission to Apple in your hands.

## Verify before relying on the new installation

Use sample data for these checks. Keep the previous backup until the new log and phone alerts are verified.

- Complete a Series reminder with the screen locked. Unlock, reopen the app and place the pending marker. Verify one record at the completion time.
- Snooze a reminder twice. Check the delays and the next independent time. Move one occurrence, cancel the second delete prompt and verify that it remains. Test deleting just one time and then the series.
- Skip the final Circuit site and inspect its history. Correct the skip and check that the live turn stays in place. Complete the last Countdown step and place its marker after the schedule stops.
- Log a Tally amount, verify the marker and unit, then try **Ask each time**. Check that no quantity is logged until you enter one.
- Export a JSON backup. Restore it into a spare installation with alerts off. Compare records, pending locations, replies and upcoming times after reopening.
- For automated checks in the source folder, run `npm ci`, `npm run build`, `npx playwright install chromium webkit` and `npm test`. On Linux use `npx playwright install --with-deps chromium webkit` for browser dependencies. These tests simulate phone services. Confirm notification delivery on each physical phone.
