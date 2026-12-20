# Jabbity 2.198.0 • Setup

## Try the Android preview first

1. In the old app, use **Settings → Data → Back up to a file**. Confirm the JSON file is present and keep a second copy somewhere private. Record the number of markers and events. Leave the original installation and browser data alone.
2. Open the supplied preview APK on an Android phone. If Android asks, permit installation for the file manager you used. You can revoke that permission afterwards. The launcher name is **Jabbity Preview**. It uses a separate app ID from the release.
3. Try a sample group first. In **Settings → Groups**, open **Site** or another group, choose **Add schedule** and set the first due time a few minutes ahead. Save the change if prompted.
4. Under **Settings → Reminders**, select **Enable phone alerts**, allow notifications, then choose **Allow precise alarms** if offered. Return to Jabbity and check the next time. **Test in 15 seconds** lets you lock the screen and check delivery. With precise alarms disabled, Android can delay the test.
5. To move your real data, open **Settings → Data → Restore from a file**. Choose the backup. Review the counts. **Replace** makes the destination use the backup's log and display settings, removing any sample data. **Merge** keeps existing items with matching IDs and adds new items. It does not reconcile separate edits to the same item.
6. Check History, Reports, a recent marker, its dates and attachments to groups, styles, and upcoming times. Close and reopen. Set the device passcode and automatic backup preferences again as needed. Keep alerts enabled on only the devices where you want them.

**Keep the preview for testing.** It uses a temporary signing certificate. A preview from another build machine can have a different signing certificate, so Android may refuse to update it. Export first. For ongoing use, install a release with your own permanent signing key. Both apps can coexist. Restore into the release, verify it, then switch off alerts in the preview. Uninstalling an app can erase its local data.

## Put this source into your existing GitHub repository

The source is based on [themaptable-prog/Jabbity at de93044](https://github.com/themaptable-prog/Jabbity/tree/de930440dcedab09f21f982256588d22482eaa94). No changes have been pushed for you. The zip contains the whole project including the hidden workflow directory.

**Windows with GitHub Desktop**

1. In GitHub Desktop, choose **File → Clone repository → URL** and use `https://github.com/themaptable-prog/Jabbity.git`. If already cloned, select it and fetch and pull first. Preserve any existing uncommitted changes before proceeding.
2. Create a branch called `mobile-reliability`. Choose **Repository → Show in Explorer**.
3. Extract the source zip elsewhere and open the folder that contains `index.html`. Copy its **contents** into the clone, replacing the old `index.html`. Keep the clone's own `.git` folder. Check that `.github/workflows/mobile.yml`, `package.json` and `index.html` are in the same repository layout as the zip. Do not leave the new app inside an extra subfolder.
4. In GitHub Desktop review the changes, commit, publish the branch, open a pull request and merge after the checks pass. The workflow must be on your default branch before the manual run control appears. Review any other repository changes since de93044 before merging.
5. If you use Pages, keep serving the repository root. The web edition now needs all its files. When upgrading, back up first and use the original web address to retain the same browser storage.

**Command-line alternative** from the folder containing the extracted `Jabbity-2.198.0` directory. These commands use a fresh, separately named clone. Run them in Git Bash, macOS or Linux.

```sh
git clone https://github.com/themaptable-prog/Jabbity.git Jabbity-work
cd Jabbity-work
git switch -c mobile-reliability
cp -R ../Jabbity-2.198.0/. .
git status --short
git add -A
git commit -m "Add modular Jabbity, tested backup recovery and mobile reminders"
git push -u origin mobile-reliability
```

Open the pull request on GitHub, review it and merge. Only commit the app source. Keep personal logs, certificates and secret values out of the repo.

## Run an Android build on GitHub

1. Open [Jabbity Actions](https://github.com/themaptable-prog/Jabbity/actions) and allow Actions for this repository if necessary. Select **Jabbity mobile → Run workflow** on the default branch.
2. Choose **Android preview** to test without setting up a key. For an updateable installation, complete the one-time signing setup below and choose **Android release** instead.
3. Open the run. The checks run first, then the APK build. Under **Artifacts**, download the Android archive. Extract the APK and its SHA-256 checksum and open the APK on the phone. An ordinary push runs tests only.
4. For each subsequent release, run the workflow again on the default branch with the same key and application ID. A new run increments the Android version code. Install the new release over the old one. Back up before updates and avoid uninstalling to resolve an update error.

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

**For immediate use without Xcode**, host the project root on HTTPS using GitHub Pages. Open it in Safari and use **Share → Add to Home Screen**. Open the installed web app before restoring any data. This version has the map, history, reports, offline cache and in-app due list. The web app cannot itself schedule closed-app alerts. **Save calendar file** on a schedule exports up to 30 upcoming times as a private, generic calendar file. If your calendar supports importing it, verify that alarms were retained. Changes in Jabbity do not change an imported calendar. Delete old calendar copies before reimporting or enabling native reminders.

**For native alerts**, use a Mac with Xcode 26 or later, Node 24 and an Apple account. From the project root run the following.

```sh
npm ci
npm run ios
npx cap open ios
```

1. In Xcode, sign in under **Settings → Accounts**. In the **App** target's **Signing & Capabilities**, enable automatic signing and choose your team. If the bundle ID is unavailable, choose a unique reverse-domain identifier you control. Keep it stable for updates.
2. Connect and trust the iPhone, enable Developer Mode if requested, select the phone as the run destination and press **Run**. When the app opens, follow the backup, restore and notification steps above. Apple controls signing and expiry for personal testing.
3. For distribution through TestFlight, use an Apple Developer Program team, a corresponding App Store Connect app record and a unique build number. Select a device build destination, then **Product → Archive** and distribute through App Store Connect. This project does not upload anything to Apple automatically.

The **iPhone simulator** option on GitHub Actions compiles an unsigned simulator app to check the iOS build. It cannot install on a physical phone. On a Mac with a booted simulator, extract the artifact, unzip the inner simulator zip, then run `xcrun simctl install booted App.app`.

## Check real notifications on each phone

- Enable one sample schedule. Compare the next time shown with the intended local date and time. Lock the phone for a test alert, then repeat with an actual due time after leaving the app.
- Tap a notification. It should open Reminders after unlock without logging an event. Check that dismissal alone creates no record.
- Change a future time, pause the group and then resume. Check for stale or duplicate alerts. Disable a notification category, return to Jabbity and check the warning. Restore permission and choose **Check again**.
- Reboot and test a future time. On Android, do not force-stop the package. Check notification channels, Alarms & reminders, Do Not Disturb and battery restrictions. On iPhone check Notifications, Sounds, Focus and Scheduled Summary.
- The app queues the next **60 distinct times across all groups**. Open it before the last queued time to refill. A single hourly schedule covers roughly 60 hours, a single daily schedule roughly 60 days. Short intervals and multiple schedules shorten the window. Reopen after travelling or changing the clock. Use an independent reminder for anything time-critical.
- Verify that closing and reopening preserves the latest record. Make a JSON export, then restore into a spare installation and compare counts. A local recovery file cannot recover a lost phone.

## Official references

- [Manually running a GitHub workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) and [downloading its artifacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
- [Android app signing](https://developer.android.com/studio/publish/app-signing) and [Android alarm behaviour](https://developer.android.com/develop/background-work/services/alarms)
- [Capacitor local notifications](https://capacitorjs.com/docs/apis/local-notifications)
- [Running on Apple devices](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) and [TestFlight](https://developer.apple.com/testflight/)
