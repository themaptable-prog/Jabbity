# Jabbity 2.199.0 • Setup

## Update an existing Android preview

If you installed the supplied **2.198.0** preview APK, first use **Settings → Data → Back up to a file** and check that you have the JSON file. Open the supplied **Jabbity-Preview-2.199.0.apk** on that phone and choose **Update**. It uses the same preview package ID and signing certificate, with Android version code 2. Check your existing groups, records and reminder settings after opening it. A normal update keeps your data in place.

If Android reports a conflicting package or incompatible signature, **keep the installed app**. A preview from GitHub Actions usually has a different debug signing certificate. You can install an Android release alongside the preview using the signing instructions below, then restore your backup into that release.

## Use the Reminders tab

Start with **+ Reminder**. Select the group, then choose the whole group, a marker or one record. Give the reminder a name and local time. Leave **Repeat** on **Once** or choose an interval and optional end date or count. The bell beside a record preselects that record. A bell with existing reminders opens its list.

| Where | What you can do |
| --- | --- |
| **Upcoming** | See future times across groups in chronological order. Filter by group, jump to a date or choose **Show more**. **Open record**, **Open marker** or **Open group** takes you to the source. |
| **Due** | Review unanswered reminders, most recent first. A fixed schedule can have several outstanding times. A rolling schedule shows only its most recent due time. |
| **Manage → This reminder only** | **Done** and **Ignore** close one time. Neither adds a record. **Snooze** adds 10 minutes, 1 hour or 1 local day from the later of now and the scheduled time. **Move time** lets you confirm a specific future date and time. The rest of the series keeps its rhythm. |
| **Delete this one** | Confirm twice to remove just the selected occurrence. Cancelling either prompt leaves it untouched. A one-off has a single **Delete reminder** action with the same two prompts. |
| **Schedules** | See one-off and repeating reminders, including paused and finished ones. Edit, pause, resume or delete a series. Pausing skips times during the pause. It does not extend a fixed count or end date. |
| **Edit series** | Renaming keeps all times. Changing the timing asks for a future start and replaces remaining times, including pending moves and snoozes. Earlier answers remain. Check the confirmation before saving. |
| **Delete series** | Confirm twice to remove the series, its pending alerts and manual answers. Other schedules, records and markers stay in place. |
| **History** | Review done and ignored times by their original date. **Reopen** restores an eligible manual answer at its original time. A recorded answer links back to its record when available. |
| **Phone alerts** | Enable, test and check delivery on this device. Switching off a group here mutes all its reminders on this phone. They remain visible in the app. One shared alert can represent several reminders due at the same instant. |

**Choose how logging affects the reminder.** Use **Settings → Groups → Add schedule** for the main group schedule. A fixed schedule can be answered by a matching log entry. A rolling schedule recalculates from the latest entry. The group card shows the impact of schedule amendments before you confirm. Reminders added with **+ Reminder** stay independent, even when they concern a whole group.

**When you move or delete a record**, its linked reminders move with it or stay with the group if the source is removed. Merging groups keeps the destination's main schedule and converts the other group's main schedule to an independent reminder. Review the affected reminders in **Schedules** afterwards.

**Display and privacy.** On and Off buttons replace checkboxes. A dashed muted button is unavailable. The standard mobile controls are a little larger. The 100%, 125% and 150% interface settings remain available. The unreliable cover on app switching has been removed. The optional passcode still applies at startup.

## Install on a new phone

1. In the old app, use **Settings → Data → Back up to a file**. Confirm the JSON file is present and keep a second copy somewhere private. Record the number of markers and events. Leave the original installation and browser data alone.
2. Open the supplied preview APK on an Android phone. If Android asks, permit installation for the file manager you used. You can revoke that permission afterwards. The launcher name is **Jabbity Preview**. It uses a separate app ID from the release.
3. Try a sample group first. In **Settings → Groups**, open **Site** or another group, choose **Add schedule** and set the first due time a few minutes ahead. Save the change if prompted.
4. Under **Reminders → Phone alerts**, select **Enable phone alerts**, allow notifications, then choose **Allow precise alarms** if offered. Return to Jabbity and check the next time. **Test in 15 seconds** lets you lock the screen and check delivery. With precise alarms disabled, Android can delay the test.
5. To move your real data, open **Settings → Data → Restore from a file**. Choose the backup. Review the counts. **Replace** makes the destination use the backup's log and display settings, removing any sample data. **Merge** keeps existing items with matching IDs and adds new items. It does not reconcile separate edits to the same item.
6. Check History, Reports, a recent marker, its dates and attachments to groups, styles, and upcoming times. Close and reopen. Set the device passcode and automatic backup preferences again as needed. Keep alerts enabled on only the devices where you want them.

**Keep the preview for testing.** It uses a temporary signing certificate. A preview from another build machine can have a different signing certificate, so Android may refuse to update it. Export first. For ongoing use, install a release with your own permanent signing key. Both apps can coexist. Restore into the release, verify it, then switch off alerts in the preview. Uninstalling an app can erase its local data.

## Put this source into your existing GitHub repository

This version builds on [Jabbity commit 8b5c0a6](https://github.com/themaptable-prog/Jabbity/tree/8b5c0a6fd530840e0050df4e410c951a20785b1d). The source archive includes the hidden `.github` folder that controls automatic builds.

**Windows with GitHub Desktop**

1. In GitHub Desktop, choose **File → Clone repository → URL** and use `https://github.com/themaptable-prog/Jabbity.git`. If already cloned, select it and fetch and pull first. Preserve any existing uncommitted changes before proceeding.
2. Create a branch called `reminders-2.199.0`. Choose **Repository → Show in Explorer**.
3. Extract the source zip elsewhere and open the folder that contains `index.html`. Copy its **contents** into the clone, replacing the previous source files and workflow. Keep the clone's own `.git` folder. Check that `.github/workflows/mobile.yml`, `package.json` and `index.html` are in the same repository layout as the zip. Do not leave the new app inside an extra subfolder.
4. In GitHub Desktop review the changes, commit, publish the branch, open a pull request and merge after the checks pass. The workflow must be on your default branch before the manual run control appears. Review any other repository changes since 8b5c0a6 before merging.
5. If you use Pages, keep serving the repository root. The web edition now needs all its files. When upgrading, back up first and use the original web address to retain the same browser storage.

**Command-line alternative** from the folder containing the extracted `Jabbity-2.199.0` directory. These commands use a fresh, separately named clone. Run them in Git Bash, macOS or Linux.

```sh
git clone https://github.com/themaptable-prog/Jabbity.git Jabbity-work
cd Jabbity-work
git switch -c reminders-2.199.0
cp -R ../Jabbity-2.199.0/. .
git status --short
git add -A
git commit -m "Update Jabbity reminders and build both mobile previews on main"
git push -u origin reminders-2.199.0
```

Open the pull request on GitHub, review it and merge. Only commit the app source. Keep personal logs, certificates and secret values out of the repo.

## Get the builds from GitHub Actions

Once the updated workflow reaches `main`, open [Jabbity mobile](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml) and select the new run for that commit. The checks run first. If they pass, GitHub starts the requested builds.

| Trigger | What runs after the checks pass |
| --- | --- |
| Push or merge into `main` | Android preview and iPhone Simulator builds in parallel |
| Pull request | Checks only. Both build jobs show **Skipped**. |
| **Run workflow → Android preview** | Android preview only |
| **Run workflow → Android release** on the default branch | Signed Android release only, using your repository secrets |
| **Run workflow → iPhone simulator** | iPhone Simulator build only |

1. In the run summary, scroll to **Artifacts**. The archive names end with the run number. A new push to `main` provides **Jabbity-Android-Preview** and **Jabbity-iPhone-Simulator**. The iPhone build runs in a separate job and may finish later.
2. For Android, download and extract the Android archive. It contains `Jabbity-Preview.apk` or `Jabbity-Release.apk` and `SHA256SUMS.txt`. Open the APK on your phone. See the iPhone section for the separate simulator archive.
3. If builds show **Skipped**, check the event, branch and the result of **Check data, schedules and layouts**. A failed check prevents both builds. Re-running an older commit uses that older workflow. To build one target immediately, open **Jabbity mobile → Run workflow**, select `main` and choose that target.

**For ongoing Android updates**, complete the signing setup once, then start a new **Android release** run for each version. Keep the same signing key and app ID. A new run increments the version code. Install the release over your previous release after backing up. Preview builds on fresh GitHub runners can have different debug keys.

### One-time release signing

On your own computer install [Node.js 24](https://nodejs.org/) and [JDK 21](https://adoptium.net/temurin/releases/?version=21). Confirm `node --version` and `keytool -version` work. In the extracted source folder run the following once.

```sh
node tools/signing-key.mjs
```

The helper creates a **Jabbity-signing** folder under your home directory. It refuses to overwrite an existing folder. The folder includes a private `jabbity.p12` key with alias `jabbity` and two secret text files. Back up the whole folder securely. Anyone holding both values can sign as you. Keep them out of chats, commits, screenshots and build artifacts.

In [the repository's Actions secrets](https://github.com/themaptable-prog/Jabbity/settings/secrets/actions), choose **New repository secret** twice.

| Secret name | Value |
| --- | --- |
| `JABBITY_KEYSTORE_BASE64` | Contents of the same-named .txt file |
| `JABBITY_KEYSTORE_PASSWORD` | Contents of the same-named .txt file |

Run **Android release**. The standard package ID is `com.themaptable.jabbity`. Review workflow changes before triggering any signed release. A missing secret stops the signing step.

## iPhone

**For immediate use without Xcode**, host the project root on HTTPS using GitHub Pages. Open it in Safari and use **Share → Add to Home Screen**. Open the installed web app before restoring any data. This version has the map, history, reports, offline cache and in-app due list. The web app cannot itself schedule closed-app alerts. **Reminders → Schedules → Save calendar file** exports up to 30 upcoming times as a private, generic calendar file. If your calendar supports importing it, verify that alarms were retained. Changes in Jabbity do not change an imported calendar. Delete old calendar copies before reimporting or enabling native reminders.

**For native alerts**, use a Mac with Xcode 26 or later, Node 24 and an Apple account. From the project root run the following.

```sh
npm ci
npm run ios
npx cap open ios
```

1. In Xcode, sign in under **Settings → Accounts**. In the **App** target's **Signing & Capabilities**, enable automatic signing and choose your team. If the bundle ID is unavailable, choose a unique reverse-domain identifier you control. Keep it stable for updates.
2. Connect and trust the iPhone, enable Developer Mode if requested, select the phone as the run destination and press **Run**. When the app opens, follow the backup, restore and notification steps above. Apple controls signing and expiry for personal testing.
3. For distribution through TestFlight, use an Apple Developer Program team, a corresponding App Store Connect app record and a unique build number. Select a device build destination, then **Product → Archive** and distribute through App Store Connect. This project does not upload anything to Apple automatically.

The automatic **iPhone Simulator** build and the manual **iPhone simulator** option produce an unsigned app for the simulator. A physical iPhone needs a signed device build. On a Mac with a booted simulator, extract the artifact, unzip the inner simulator zip, then run `xcrun simctl install booted App.app`.

## Check real notifications on each phone

- Enable one sample schedule. Compare the next time shown with the intended local date and time. Lock the phone for a test alert, then repeat with an actual due time after leaving the app.
- Tap a notification. It should open Reminders after unlock without logging an event. Check that dismissal alone creates no record.
- Create a short repeating reminder on a sample record. Snooze its first time and check the second time stays where it was. Cancel the second delete prompt and check that the original reminder remains. Delete one time, then the series, checking the queue after each action.
- Change a future time, pause the group and then resume. Check for stale or duplicate alerts. Disable a notification category, return to Jabbity and check the warning. Restore permission and choose **Check again**.
- Reboot and test a future time. On Android, do not force-stop the package. Check notification channels, Alarms & reminders, Do Not Disturb and battery restrictions. On iPhone check Notifications, Sounds, Focus and Scheduled Summary.
- The app queues the next **60 distinct times across all groups**. Open it before the last queued time to refill. A single hourly schedule covers roughly 60 hours, a single daily schedule roughly 60 days. Short intervals and multiple schedules shorten the window. Reopen after travelling or changing the clock. Use an independent reminder for anything time-critical.
- Verify that closing and reopening preserves the latest record. Make a JSON export, then restore into a spare installation and compare counts. A local recovery file cannot recover a lost phone.

## Official references

- [Manually running a GitHub workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) and [downloading its artifacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
- [Android app signing](https://developer.android.com/studio/publish/app-signing) and [Android alarm behaviour](https://developer.android.com/develop/background-work/services/alarms)
- [Capacitor local notifications](https://capacitorjs.com/docs/apis/local-notifications)
- [Running on Apple devices](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) and [TestFlight](https://developer.apple.com/testflight/)
