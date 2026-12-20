# Jabbity v2026.12.20.2

**Android Preview 4 · local build 4**. Use the steps below to move your log from an earlier preview. If you already use the signed Android release, see [Update on Android](#update-on-android). For iPhone, see [Use Jabbity on iPhone](#use-jabbity-on-iphone).

**For long-term use**, [sign and publish your Android release](#sign-android-releases-for-ongoing-updates) first. Transfer your log directly from the old app to that signed installation once. You can use Preview 4 with sample data to try the new features before you decide.

## Install the supplied Android preview

**Back up in the old app first.** This APK installs as **Jabbity Preview 4** alongside earlier previews and the signed app. It uses a new package ID, `com.themaptable.jabbity.preview4`, and a new preview signing key. Expect an empty log on first launch. Copy your groups and reminders across with a backup. The original log remains in the old installation.

1. In your current app, open **Settings → Data → Back up to a file**. Save the JSON somewhere private outside the app. Confirm you can find it and keep a second copy. Note the group, marker and record counts, pending locations and next scheduled time. Finish the handover before making new entries, or export a fresh backup.
2. Keep the old installation and its data. Extract the supplied ZIP. Open **Jabbity-Preview-v2026.12.20.2.apk** on the Android phone and choose **Install**. If Android asks for permission to install from your file manager, allow it only for a trusted file and revoke the permission afterwards. Leave device security protections enabled.
3. Launch **Jabbity Preview 4**. Keep alerts off here during the transfer. Open **Settings → Data → Restore from a file**, select the JSON, check its date and counts, then choose **Replace** for this empty installation.
4. Check the group names, record counts, recent amounts, map positions, pending locations, Circuit order, Countdown progress, reminder history, **Reminders → Schedules** and the next due times. Close and reopen the new app. Recheck the data and set up the startup passcode and automatic backups if you use them.
5. **Run alerts in just one installation.** In the old app, choose **Reminders → Phone alerts → Turn off alerts**. Check that it shows **Off**. Remove any duplicate calendar reminders. Then enable and test alerts in Preview 4 as described below. Each installation keeps an independent copy, so make new entries in one app.

The supplied APK uses Android version code 4 and requires Android 7.0 or later. If Android offers **Update** for an existing Preview 4 or reports a signature conflict, preserve that installation and back it up before proceeding. A GitHub preview can use a different signing key even when its filename matches this APK. For ongoing updates, use a signed Android release with your own permanent key.

### Choose the right restore option

- **Replace** loads the backup’s log, schedules, response history and portable settings. It removes destination records absent from the file. Back up a populated destination first.
- **Merge** adds missing items. It keeps local settings and can bring across a later marker placement or an answer to an earlier snooze. Conflicting answers or incompatible course or circuit histories can stop the merge. Keep both original backups if that happens.
- This release reads schemas 12, 13 and 14, including backups from Jabbity 2.199.0 and v2026.12.20.1. It saves in schema 14. Old records without amounts stay unmeasured. Keep the original JSON for use with the older app. Extra reminders from schema 12 start as review-only. For older Countdowns the app counts active markers once each, even if you reused them.
- The browser, native apps and Android variants each keep their own data. Phone alert preferences, passcode and automatic file access stay with the installation. A local recovery copy helps on that device only. Keep a separate private backup before uninstalling, clearing app data or changing phones. The startup passcode protects the interface. JSON files contain readable log data.

## Update on Android

**Settings → About → App updates** is available in Preview 4 and signed Android builds from this source. The APK works offline by default. The updater contacts GitHub only when you check or download. GitHub receives the usual connection information, including your IP address. Your records, reminders, settings and backups stay on your phone unless you choose to share them.

If you already have a signed build from before Preview 4 with no update button, export a portable backup first. Install the newer signed APK from [Releases](https://github.com/themaptable-prog/Jabbity/releases) over it only if Android offers **Update** and you trust the source. Reopen Jabbity and verify the migrated data before continuing.

1. Choose **Check for updates**. Jabbity reads the latest public stable release of [themaptable-prog/Jabbity](https://github.com/themaptable-prog/Jabbity/releases). If offline, keep using the app and try again when connected. An Actions artifact alone will never appear here. See [Publish an Android update](#publish-an-android-update).
2. Review the version, size and whether the app will install separately. Choose **Download and verify APK**. Jabbity checks the file size and GitHub SHA-256 digest, package ID, version, Android requirements, release signature and supported data formats. It also validates the saved log and reads back a local safety copy. If validation fails, keep your current installation and follow the recovery steps below.
3. Choose **Save backup to a file**. Keep the JSON private and verify that you can find it outside Jabbity. If the log changes while you prepare the update, save the latest copy and review it again.
4. Follow the appropriate row below. If Android requires permission, choose **Open Android settings**, allow installation from this source, return and choose **Retry installation**. Confirm the installation in Android. You can revoke permission afterwards.

| Starting app | What to do |
| --- | --- |
| Preview 4 | The first signed release can have the same dated version or a newer one. This first install relies on the official GitHub project and Android’s installer. Proceed only if you trust the publisher. File backup is required. Choose **Install separate release → I have the backup**. Open **Jabbity** and choose **Settings → Data → Restore from a file → Replace** in its empty log. Keep alerts off there until you have checked the restored data and turned off the old alerts. If a signed app is already installed, check for updates inside it. |
| Signed Jabbity | An in-place update requires the same signing certificate, a later dated version and a higher Android version code. Choose **Continue to Android → Continue**. After installation, reopen Jabbity and check the version and validation result under **Settings → About**. Verify your counts, pending locations, recent records and next alert. A successful update keeps your existing log. |

### Data validation and recovery

Before opening the installer, Jabbity checks that it can read and save your log without losing records or changing important links. Checks cover group and marker IDs, positions, amounts and units, reminder responses, pending locations and circuit order. On first opening an updated signed app, Jabbity checks the migrated data again against the prepared copy. A separate installation requires the file transfer and manual comparison above.

- **Settings → Data → Save pre-update backup to a file** exports the retained safety copy. Jabbity keeps one local update copy, even if you cancel installation. A later update can replace it. Keep your portable file separately.
- If saving is paused or the log opens read-only, leave the installation intact. Export the available recovery file under **Settings → Data**. If storage is low, free space elsewhere and reopen Jabbity. Keep the last good JSON. Avoid clearing app data or overwriting a log until you have verified the file in a separate installation.
- If the APK, signing key or data format is incompatible, keep using the previous app. Ask the publisher for a compatible release. Uninstalling can remove both your log and its local safety copy.

## Set up optional amounts

**Series, Circuit and Countdown** can record a site and an amount. Tally uses its existing counting controls.

1. Turn on **With units (except Tally)** before selecting a new group type. For an existing group, go to **Settings → Groups**, select it and choose **Record defaults → Set up units and amount**.
2. Enter a unit and optionally a usual amount. **Ask each time** lets you accept a suggestion, change it for one record or choose **Record without amount**. **Use default** requires a usual amount. To override the group suggestion for one site, hold its marker and choose **Details → Set marker default**. A site default applies when its unit matches the group.
3. To correct one record, use **Edit amount** after logging or select the individual amount in **History**. You can add an amount even with group units off. A reminder completion awaiting a location keeps its amount when you later place the marker. Changes to defaults leave earlier amounts intact.

**Reports → Quantities by group** keeps units separate. Missing amounts are excluded from averages by default. In the group’s **Report settings**, choose **Count missing as zero** to include them in the average for the current unit. For example, 4, 0 and a missing amount average 2 by default and about 1.33 with the option enabled. A recorded zero always counts. The report option leaves the underlying records unchanged.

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

The Android APK is ready to test independently. To enable the new builds in [themaptable-prog/Jabbity](https://github.com/themaptable-prog/Jabbity), publish the updated source including the hidden `.github` folder. The starting point for this release was v2026.12.20.1.

1. In GitHub Desktop, select the repository and fetch and pull. For a fresh clone, use **File → Clone repository → URL** with `https://github.com/themaptable-prog/Jabbity.git`. Preserve any uncommitted work.
2. Create a branch such as `quantities-2026-12-20-2` and open it in Explorer or Finder. Extract the source archive elsewhere.
3. Copy the contents of the extracted folder containing `index.html` into the clone’s root. Keep the clone’s own `.git` folder. Confirm that `.github/workflows/mobile.yml`, `tools/check-mobile.sh`, `tools/mobile.mjs`, `mobile/updater/`, `package.json`, `app/`, `lib/` and `index.html` are in the expected places. Include the updated `sw.js`. Keep APKs, backups and signing material outside the repository.
4. Review the changed files, especially any edits made since v2026.12.20.1. Commit and publish the branch. Open a pull request, check the results and merge into `main`. For GitHub Pages, keep serving the complete repository root and open the original web address to retain browser storage.

### Find Android and iPhone builds

Open [Jabbity mobile in GitHub Actions](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml) and select the run for the new commit. The workflow starts preview builds alongside the checks. **Wait for the checks to pass before installing a preview**, even if a download appears earlier.

| Event or manual choice | Jobs requested |
| --- | --- |
| Push, pull request or **Both previews** | Checks, Android preview APK and iPhone Simulator app in parallel |
| **Android preview** | Checks and Android preview APK |
| **iPhone simulator** | Checks and iPhone Simulator app |
| **Android release** | One job on the default branch runs checks, builds and signs the release. The separate checks and simulator jobs are skipped. Publication runs only when explicitly selected. |

1. To request both builds yourself, choose **Run workflow → main → Both previews → Run workflow**. GitHub requires write access and the workflow on the default branch for the manual control.
2. Sign in and open the run summary. Use the download links or **Artifacts**. Names include the version and run number. Extract the Android archive to find the APK and `SHA256SUMS.txt`. The simulator archive contains a second zip for the Mac.
3. A skipped **Publish signed Android update** job is expected on every preview. If a requested build shows **Skipped**, check the commit, trigger and manual choice. Re-running an older run uses its older workflow. Start a fresh run on the updated branch. If GitHub asks for approval on a pull request, review the code before approving. For a failed run, open the first failed step and read its log.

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

Review workflow and signing changes before running **Android release** on `main`. Leave **Publish a public update** off for a test run. Download and extract the signed APK from the Actions artifact. Test it first with sample data. For the first switch from a preview, follow the backup, restore and alert handover above. Keep the same key for all future releases. Losing it prevents an in-place update. See [Android app signing](https://developer.android.com/studio/publish/app-signing) and [Android alarm behaviour](https://developer.android.com/develop/background-work/services/alarms).

### Publish an Android update

1. Ensure the tested changes and signing workflow are on the default branch. For a subsequent update, advance the release version first as described below.
2. Open [Jabbity mobile](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml). Choose **Run workflow**, select the default branch (`main`) and **Android release**. Enable **Publish a public update** only when ready to distribute the APK publicly. Start the run.
3. Wait for checks, signing and publication to succeed. The publication job verifies the artifact checksum and uses the workflow token to create a new latest GitHub release. For this version, confirm [Releases](https://github.com/themaptable-prog/Jabbity/releases) shows tag `v2026.12.20.2`, `Jabbity-Release-v2026.12.20.2.apk` and `SHA256SUMS.txt`. The checker requires a public repository and the expected APK filename. Drafts, prereleases and preview artifacts stay outside this channel.
4. Check from Preview 4 or an earlier signed build that includes the updater. If publishing fails, review the job log. The publish job needs permission to write repository contents. It refuses existing tags and older or repeated release numbers. Keep published tags intact and advance the version for a correction.

### Prepare the next dated release

Keep **v2026.12.20.2** for this source. For the next release, run `npm ci`, then `npm run release:next` once. The command uses the Sydney calendar date. A third release on 20 December 2026 becomes **v2026.12.20.3**. The first release on 21 December becomes **v2026.12.21.1**.

Commit the updated `package.json`, `package-lock.json`, `app/base.js` and `sw.js` with the source changes. Run `npm run build` again after any further front-end edits. Use `node tools/release.mjs` to display the version without advancing it. Apple’s marketing version and npm use three numbers, currently `2026.1220.2`. GitHub uses its [workflow run number](https://docs.github.com/en/actions/reference/workflows-and-actions/variables) for the native build number. Start a fresh run to increase it. Re-running the same run keeps its number. Check that both the dated version and native build number exceed those of the installed signed release.

## Use Jabbity on iPhone

### Safari and the Home Screen

Open the HTTPS site in Safari and choose **Share → Add to Home Screen**. Open the installed web app before restoring your backup. It offers the map, records, reports, offline cache and in-app agenda. Closed-app phone alerts require the native app. In the web edition, **Reminders → Schedules → Save calendar file** exports up to 30 upcoming times for that schedule. Check that your calendar retained the alarms. Imported calendar entries are static. Remove old copies after changes or before enabling native alerts.

### iPhone Simulator on a Mac

GitHub produces an unsigned simulator app. Extract the artifact and its inner `Jabbity-Simulator-v2026.12.20.2.zip`. With an iPhone simulator running, open Terminal in the folder containing `App.app` and run `xcrun simctl install booted App.app`. A physical iPhone requires a separate signed device build.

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
- Try a group default, a marker override, zero and an omitted amount. Change a default and verify earlier records stay unchanged. Check both average settings.
- Log a Tally amount, verify the marker and unit, then try **Ask each time**. Check that no quantity is logged until you enter one.
- Export a JSON backup. Restore it into a spare installation with alerts off. Compare records, pending locations, replies and upcoming times after reopening.
- On Android, check offline, then online. Test cancelling before installation. For a signed upgrade, compare the pre-update counts with **Settings → About** after reopening, then repeat the phone alert test.
- For automated checks in the source folder, run `npm ci`, `npm run build`, `npx playwright install chromium webkit` and `npm test`. On Linux use `npx playwright install --with-deps chromium webkit` for browser dependencies. These tests simulate phone services. Confirm notification delivery on each physical phone.
