# Jabbity v2026.12.30.1

**Combined pilot · Stage 10 validation.** Use [STAGES.md](STAGES.md) for the current build, test path and limits. Start with disposable data. Follow [CLOUDFLARE.md](CLOUDFLARE.md) for the optional relay. No Stage 1 installation is needed. The original log and private profiles have separate storage. Switching profiles replaces active local alerts and widgets.

**Local recording decisions · schema 16.** This archive supplies the entire repository for GitHub Actions to build. No privately signed APK is included. Back up your installed app first, then [put the source into GitHub](#put-the-source-into-github), [publish a signed Android update](#run-the-android-release). If you are moving from Preview 4 to the signed app, use the JSON backup transfer described below.

## Historical Preview 4 instructions

The following steps apply to the earlier v2026.12.21.2 local preview APK only. For v2026.12.30.1 build the signed Android release from this source using GitHub Actions. If a new preview cannot update an installed copy using the same signing certificate, transfer the log using a private backup instead of uninstalling the original.

**Back up in the installed app before opening the new APK.** Choose **Settings → Data → Back up to a file**, save the JSON privately outside Jabbity and confirm you can find it. Note your marker and record counts, pending locations and next reminder. Keep that file until you have checked the updated log.

### Update the supplied Preview 4 in place

The supplied **v2026.12.20.2** (Android version code 4), **v2026.12.21.1** (code 5) and **v2026.12.21.2** (code 6) share the package ID `com.themaptable.jabbity.preview4` and signing certificate. The launcher name stays **Jabbity Preview 4**. Android 7.0 or later is required.

1. Extract the ZIP and open **Jabbity-Preview-v2026.12.21.2.apk** in the phone’s file manager. The in-app update checker looks for signed releases on GitHub. Use the APK file for this preview update.
2. Choose **Update** when Android identifies the existing installation. If prompted, allow installation from your trusted file manager and revoke that permission afterwards. Keep device security protections enabled.
3. Open **Jabbity Preview 4**. Check **Settings → About** for **v2026.12.21.2** and **Settings → Data** for the validation result. Your existing log should be present. **Leave it in place. A successful update needs no restore or Replace.**
4. Compare the records, amounts, map positions, pending locations, Circuit order, Countdown progress, reminder history and upcoming times. Close and reopen the app and repeat the [phone alert test](#enable-and-check-phone-alerts).

**If you expected Update but Android offers only Install, reports a signing conflict or asks you to uninstall, stop and keep the existing app.** A Preview 4 built separately in GitHub Actions can have a different key or a higher build number. Matching names alone cannot establish compatibility. Keep your backup and use the original build channel or a separate signed release.

### Move to a separate installation

A fresh installation, an earlier preview such as Preview 3, and the signed **Jabbity** app have separate storage. For ongoing use you can [sign a release with your own permanent key](#sign-android-releases-for-ongoing-updates) and move directly to that installation.

1. Keep the original installation. If you have added records since backing up, export a fresh file. Install and open the destination app, keeping its alerts off.
2. In the **empty destination only**, choose **Settings → Data → Restore from a file**, select the JSON and check the date and counts. Use **Replace** to load the backup. If the destination already holds data, back that up separately and read the restore options below.
3. Verify the same items as for an in-place update. Set the startup passcode and automatic backups again if needed. Keep making new entries in one installation.
4. Before enabling alerts in the new app, choose **Reminders → Phone alerts → Turn off alerts** in the old one. Remove duplicate calendar reminders, enable alerts in the new installation and test delivery.

### Choose the right restore option

- **Replace** loads the backup’s log, schedules, response history and portable settings. It removes destination records absent from the file. Back up a populated destination first.
- **Merge** adds missing items. It keeps local settings, appends different group notes and can bring across a later marker placement or an answer to an earlier snooze. Conflicting answers, amounts or incompatible course or circuit histories can stop the merge. Keep both original backups if that happens.
- This release reads data formats 12 through 16, including backups from Jabbity 2.199.0, v2026.12.20.1 and v2026.12.20.2. It saves in schema 16. Old records without amounts stay unmeasured. Keep the original JSON for use with the older app. Extra reminders from schema 12 start as review-only. For older Countdowns the app counts active markers once each, even if you reused them.
- The browser, native apps and Android variants each keep their own data. Phone alert preferences, passcode and automatic file access stay with the installation. A local recovery copy helps on that device only. Keep a separate private backup before uninstalling, clearing app data or changing phones. The startup passcode protects the interface. JSON files contain readable log data.

## Update on Android

Use this route for **published Android releases**. For the supplied Preview 4 APK, use the [manual in-place update](#install-the-supplied-android-preview).

**Settings → About → App updates** is available in Preview 4 and signed Android builds from this source. The APK works offline by default. The updater contacts GitHub only when you check or download. GitHub receives the usual connection information, including your IP address. Your records, reminders, settings and backups stay on your phone unless you choose to share them.

If you already have a signed build from before Preview 4 with no update button, export a portable backup first. Install the newer signed APK from [Releases](https://github.com/themaptable-prog/Jabbity/releases) over it only if Android offers **Update** and you trust the source. Reopen Jabbity and verify the migrated data before continuing.

1. Choose **Check for updates**. Jabbity reads the latest public stable release of [themaptable-prog/Jabbity](https://github.com/themaptable-prog/Jabbity/releases). If offline, keep using the app and try again when connected. An Actions artifact alone will never appear here. See [Publish an Android update](#run-the-android-release).
2. Review the version, size and whether the app will install separately. Choose **Download and verify APK**. Jabbity checks the file size and GitHub SHA-256 digest, package ID, version, Android requirements, release signature and supported data formats. It also attempts to validate the saved log and read back a local safety copy. If that fails, a warning is shown, but a verified APK can still be installed after explicit confirmation. APK verification itself is mandatory.
3. Optionally choose **Save backup to a file**. Keep the JSON private and confirm you can find it outside Jabbity. If the local safety copy fails, Jabbity offers the normal portable export instead. Backing up is recommended; it does not block installation.
4. Follow the appropriate row below. If Android requires permission, choose **Open Android settings**, allow installation from this source, return and choose **Retry installation**. Confirm the installation in Android. You can revoke permission afterwards.

| Starting app | What to do |
| --- | --- |
| Preview 4 | The first signed release can have the same dated version or a newer one. This first install relies on the official GitHub project and Android’s installer. Proceed only if you trust the publisher. A portable file backup is recommended because the separate app starts empty. Choose **Install separate release**, then confirm **I have the backup** or **Continue without backup**. Open **Jabbity** and choose **Settings → Data → Restore from a file → Replace** in its empty log. Keep alerts off there until you have checked the restored data and turned off the old alerts. If a signed app is already installed, check for updates inside it. |
| Signed Jabbity | An in-place update requires the same signing certificate, a later dated version and a higher Android version code. Choose **Continue to Android → Continue**, or **Continue without backup** if the backup cannot be verified. After installation, reopen Jabbity and check the version and validation result under **Settings → About**. Verify your counts, pending locations, recent records and next alert. A successful update keeps your existing log. |

### Data validation and recovery

When you use the in-app updater, Jabbity attempts to verify the saved log and a pre-update copy before opening the installer. If you choose to continue without a verified copy, an earlier recovery copy may be retained but may not contain your latest changes. On first opening the updated signed app, migration and recovery safeguards still apply. A manual APK update from schema 14 runs its migration check on first launch. Checks include group and marker IDs, group notes, positions, amounts and units, reminder responses, pending locations and circuit order. A separate installation requires the file transfer and manual comparison above.

- **Settings → Data → Save pre-update backup to a file** exports the retained safety copy. Jabbity keeps one local update copy, even if you cancel installation. A later update can replace it. Keep your portable file separately.
- If saving is paused or the log opens read-only, leave the installation intact. Export the available recovery file under **Settings → Data**. If storage is low, free space elsewhere and reopen Jabbity. Keep the last good JSON. Avoid clearing app data or overwriting a log until you have verified the file in a separate installation.
- If the APK, signing key or data format is incompatible, keep using the previous app. Ask the publisher for a compatible release. Uninstalling can remove both your log and its local safety copy.

## Groups, markers and amounts

### Body groups, notes and lists

On **Body**, tap the active group below the controls to open **Groups**. Each row has three separate actions.

| Control | Effect |
| --- | --- |
| Group name | Opens the group details. You can also hold the active group on Body. |
| **Show** | Toggles visibility on Body and Ladder for this session. **All on**, **All off** and **Active only** change the view without deleting records. |
| **Use** | Selects that group for recording and shows it. The active group is labelled **Active**. If it is hidden, show it or choose another before placing a marker. |

In **Settings → Groups**, open a group and enter **Group notes**. The multiline field saves automatically and belongs to the whole group. If saving fails, keep a copy of the text, check storage and choose **Retry save**. Group notes are included in JSON backups. Merging groups keeps both sets of notes.

**Markers**, **Events** and **Reminders** each show three rows initially. Choose **Show all** to expand a list to ten visible rows, scroll for older or later items, then choose **Show 3** to collapse it. The most recent markers and events come first. Tap a marker for its details or an event for that record. **Place marker** opens placement for an existing completion. Each reminder schedule appears once with its pending time or status. Tap a time to manage that occurrence, or a paused or ended reminder to edit its schedule.

### Record an amount

**Series, Circuit and Countdown** can record a site and an amount. Tally uses its existing counting controls.

1. Turn on **With units (except Tally)** before selecting a new group type. For an existing group, go to **Settings → Groups**, select it and choose **Record defaults → Set up units and amount**.
2. Enter a unit and optionally a usual amount. **Ask each time** lets you accept a suggestion, change it for one record or choose **Record without amount**. **Use default** requires a usual amount. To override the group suggestion for one site, hold its marker and choose **Details → Set marker default**. A site default applies when its unit matches the group.
3. To correct one record, use **Edit amount** after logging or select the individual amount in **History**. You can add an amount even with group units off. A reminder completion awaiting a location keeps its amount when you later place the marker. Changes to defaults leave earlier amounts intact.

### Show the last amount on the map

1. In **Settings → Styles**, open the group’s marker style. Under **Rules and order**, select the rule for the markers you want to change. Changes apply everywhere that rule is used.
2. Under **Marker text → Last amount and unit**, choose **On the marker**, **Above the marker**, **Below the marker** or **Not shown**. The initial setting is **Not shown**. The centre is available on shapes. If both the number and amount use the centre, the number moves above. Symbols and pictures keep their centre, with any previously centred amount shown below.
3. Check the preview and the map. The label uses the latest event at that marker, in its recorded unit. A dash means that event has no recorded amount. Zero stays visible. For Tally this label is separate from the next tap amount and the running total. To suppress amount labels for just one group, choose **Settings → Groups → Appearance → Hide last amount**.

### Read reports

**Reports → Quantities by group** keeps units separate. Missing amounts are excluded from averages by default. In the group’s **Report settings**, choose **Count missing as zero** to include them in the average for the current unit. For example, 4, 0 and a missing amount average 2 by default and about 1.33 with the option enabled. A recorded zero always counts. The report option leaves the underlying records unchanged.

## Enable and check phone alerts

If an active reminder needs phone alerts, the native app can show **Phone alerts off → Set up** at the top. Tap it to open the relevant control. Android can then show **Precise alarms off → Set up**. A blocked permission or error offers **Review**. Saving a reminder alone never grants permission. The browser edition uses in-app reminders and calendar export.

1. Open **Reminders → Phone alerts → Enable phone alerts**. Allow notifications. On Android, choose **Allow precise alarms** if offered, grant access under **Alarms & reminders** and return to Jabbity.
2. Choose **Test in 15 seconds**, then lock the screen. This checks basic delivery. Use a sample schedule to test **Complete**, **Snooze** and **Skip** on a real due alert.
3. Choose **Check again**. Verify the next time, the number queued and each group’s alert switch. Muting a group silences its schedules and record reminders on that phone. They remain in the agenda.
4. If alerts are late or silent, check notification permissions, sounds and the group switch. On Android check notification categories, precise alarms, Do Not Disturb and battery restrictions. Reopen Jabbity after any force-stop. On iPhone check Focus and Scheduled Summary. Test again after a reboot or a change of time zone.

### What happens on the lock screen

Each occurrence has its own notification, including two reminders due at the same instant. The group is the title. The expanded body shows the action, label or target, amount/dose (or whether it needs entry), due time and original time if changed. Notes are never included. If you prefer private lock-screen alerts, turn off **Show group, label and amount in phone alerts** under **Phone alerts**. Phone settings control whether text is visible while locked and whether alerts are visually grouped.

Expand one notification for its own actions. Series: Complete, Snooze, Skip. Circuit: Complete site, Snooze, Skip site. Countdown: Complete step, Snooze, Skip. Tally: Log amount, Snooze, Skip. Review reminders: Mark reviewed, Snooze, Skip. When an amount must be entered, Enter amount opens the exact occurrence and waits for entry. Unresolved earlier turns or unavailable targets open for review. Replies open Jabbity and wait for unlock. The app verifies the original occurrence and current target before recording. Duplicate or stale replies cannot silently add records.

A swipe only dismisses the phone alert. To send it again, open **Reminders → Agenda → Due**, tap the unanswered time, then **Resend notification**. It sends that notification immediately with its existing due time and replies. It creates no new reminder, snooze or response. Enable phone alerts and unmute the group first. Resending may use refreshed details if the group or target has changed. If an item has already been answered or removed, it cannot be resent.

### How far ahead alerts are queued

The phone holds up to **60 individual future notifications** across enabled groups. Multiple reminders at one instant use separate queue positions. A warning appears if the final queued time has more simultaneous occurrences than can fit. Other unanswered items remain in Due. Open Jabbity before the last queued time to refill the list. One hourly schedule can use the entire window in roughly 60 hours. Check the queue again after travelling or changing the clock. Phone settings can delay or silence alerts. Keep an independent reminder for anything time-critical.

## Set up a schedule and use reminders

A schedule sets the timing and action. A reminder is one time on that schedule.

**Body** shows a single reminder. A current due time takes priority, followed by the next future time, then an overdue item if there is no next time. Tap the strip for its actions. Check **Reminders → Agenda → Due** for other unanswered reminders. The shorter display leaves the phone’s alert queue intact.

**Agenda → Upcoming** normally lists one next time per recurring schedule. The date heading groups times for that day. Tap the **time** to reply or adjust it, the **group name** to open group details or a **marker label** to visit its linked item. The time opens details such as reminder name, original time, amount, step or site when relevant.

### Add a schedule

- For a main activity schedule, open **Settings → Groups**, select the group and choose **Add schedule** or **Edit schedule**. The same editor opens from **Reminders → Schedules** when you select a group. **Fixed start** keeps a regular pattern. **Last completion** counts an interval from the last matching record or the starting time. Check the preview before saving.
- For a separate reminder, choose **+ Reminder** or the bell beside a marker or record. A bell with existing reminders opens their list. Choose a group and link, then **Review only** or **Log the next activity**. Reviewing an existing record closes the reminder without adding another record. Choose **Once** or a repeating interval and optional end.
- For calendar-based schedules, check the calendar zone on the schedule card. Times appear in the device’s current zone. Review the next few times around daylight saving changes, especially if you chose elapsed 24-hour days.

### Change selected future reminders

1. In **Reminders → Schedules**, find an active repeating schedule with an upcoming time. Choose **Future exceptions**. You can also open the time in Agenda and find the same option under **Schedule**.
2. Use **From date** and select one or more reminders. The picker shows ten at a time. **Select these** selects the displayed page, and selections carry between pages and dates. **Changed only** shows future times already moved or snoozed. Use **Clear selection** to start over.
3. Choose **Adjust**, then **Move earlier**, **Move later**, **Set local time** or **Restore original times**. A shift starts from the displayed time. A local time uses the displayed date and time zone. If daylight saving makes the time impossible or ambiguous, use a shift in minutes instead.
4. Check the before-and-after list, any shared alerts and the number of reminders that will change. Use **Edit selection** to revise it, or choose **Apply** and confirm **Apply changes**. Unselected times and the repeating pattern stay as they were. Two times sharing one alert still need separate replies.
5. To repeat the same adjustment elsewhere, select the new reminders and use **Time adjustment → Recently used** or **Presets**. The eight most recent adjustments store only timing instructions. They carry no group, marker or date links.

Changes apply only to the selected occurrences. Past times drop out of the future picker. Unanswered reminders remain in **Due**, and moves and replies remain in **History**. When each occurrence is resolved, no adjustment rolls forward to later reminders. For **Last completion** activity schedules, only the next time is predictable. Complete or skip the outstanding reminder before changing the next one. Circuit and Countdown turns keep their original order.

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
| **Agenda → Upcoming** or **Due** | Filter by group or jump to a future date. Tap the time for actions, the group name for group details or the marker label for its linked item. |
| **Time → This reminder only** | Complete, skip, snooze or **Move time** for this occurrence. Check the proposed time. Moving one time leaves the rest of a fixed schedule in place. |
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

This archive updates the signed Android release to v2026.12.30.1. It keeps the same Android-only workflow and signing configuration. Include the hidden .github folder.

1. In GitHub Desktop, select the repository, switch to main, fetch and pull. For a fresh clone, use **File → Clone repository → URL** with `https://github.com/themaptable-prog/Jabbity.git`. Preserve any uncommitted work.
2. Open the clone in Explorer or Finder. Extract the new source archive elsewhere.
3. Copy the contents of the extracted folder containing `index.html` into the clone’s root. Overwrite the corresponding files. Keep the clone’s own .git folder and exclude APKs, backups and signing material.
4. Verify that `.github/workflows/mobile.yml` starts with `name: Jabbity Android release` and that `package.json` specifies Jabbity release version `2026.12.30.1`. Commit all the changed files and push to main. Do not create a tag or GitHub release separately.

### Run the Android release

Open https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml. Choose **Run workflow → main → Run workflow**. There are no inputs. The initial job performs the checks, builds and signs, then verifies the APK. The second job publishes the verified update. If it fails, open the first failing step and read the log. Start a fresh workflow run after correcting the source (do not rerun an old commit). GitHub Pages is a separate workflow.

The Android release build uses Google Cloud’s Maven Central mirror by default and retains Gradle dependency caches across app-only release numbers. Transient download failures or mirror lag can trigger a bounded retry using canonical Maven Central. A compilation, test, signing or verification error still blocks publication. If a dependency outage persists, wait before starting a fresh run; the earlier failed run does not create a tag. Keep the same app version when only repairing the workflow for an unpublished release.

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

Review workflow and signing changes before running **Jabbity Android release** on main. Existing signing secrets remain unchanged. A successful run publishes the release automatically. Test the APK with sample data before relying on it. For the first switch from a preview, follow the backup, restore and alert handover above. Keep the same key for all future releases. Losing it prevents an in-place update. See [Android app signing](https://developer.android.com/studio/publish/app-signing) and [Android alarm behaviour](https://developer.android.com/develop/background-work/services/alarms).

### Publish an Android update

1. Ensure the tested changes and signing workflow are on the default branch. For a subsequent update, advance the release version first as described below.
2. Open https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml. Choose **Run workflow**, select main and start the run. There are no preview or publish inputs.
3. Wait for both checks/signing and publication to succeed. At https://github.com/themaptable-prog/Jabbity/releases confirm the tag `v2026.12.30.1`, the APK `Jabbity-Release-v2026.12.30.1.apk` and `SHA256SUMS.txt`. The checker requires a public repository and the expected APK filename. The workflow creates the tag itself.
4. Check from Preview 4 or an earlier signed build that includes the updater. If publishing fails, review the job log. The publish job needs permission to write repository contents. It refuses existing tags and older or repeated release numbers. Keep published tags intact and advance the version for a correction.

### Prepare the next dated release

Keep **v2026.12.30.1** for this source. For the next release, run `npm ci`, then `npm run release:next` once. The command uses the Sydney calendar date. The next release on 30 December 2026 becomes **v2026.12.30.2**. The first release on 31 December becomes **v2026.12.31.1**.

Commit the updated `package.json`, `package-lock.json`, `app/base.js` and `sw.js` with the source changes. Run `npm run build` again after any further front-end edits. Use `node tools/release.mjs` to display the version without advancing it. Apple’s marketing version and npm use three numbers, currently `2026.1223.5`. GitHub uses its [workflow run number](https://docs.github.com/en/actions/reference/workflows-and-actions/variables) for the native build number. Start a fresh run to increase it. Re-running the same run keeps its number. Check that both the dated version and native build number exceed those of the installed signed release.

## Home-screen widgets

1. Install this native release and open it. Go to **Settings → Privacy → Home screen widgets** and enable sharing. Confirm that you accept the display of reminder names, times and markers outside the app.
2. On Android, hold an empty area of the home screen, choose Widgets, find Jabbity and add Reminders or Body. Long-press each placed widget and drag its resize handles; the launcher sets the available grid sizes and Jabbity fits the map to the resulting viewport. If your launcher remembers the old minimum resize size, remove and re-add the widget (not the app).
3. On both Android widgets, tap the theme button to cycle Auto → Dark → Light → Auto. Use the ‹ / › controls to cycle through groups, including All groups. Tap a selected group name to return to All groups. Each widget keeps its own selection. Auto follows device appearance on refresh.
4. On Android Body, tap Front/Back to change side, − / + to zoom, and the arrows to pan once zoomed. Zooming back to 1× fits and centres the entire body. Tapping the body opens Jabbity; it never records an activity. The widget respects permanent marker visibility rules but has its own group selection.
5. On iOS 17 or later, add Jabbity reminders or Jabbity body in the system widget gallery. Medium and large body styles have side, zoom, pan and reset controls. Tapping the image opens Body.
6. Compare the widget with Jabbity after an edit, notification reply and snooze. Tap two distinct reminder rows. No action should record a new activity. Verify that disabling sharing removes names and images.

The mobile builds generate both Android providers and a WidgetKit extension in the iOS project. They use local snapshots, not cloud synchronisation. They are not background scheduling engines. Widgets display a timestamp and may be delayed by OS refresh limits. Open Jabbity for the full live agenda. Android home-screen widgets do not support direct drag/pinch; use the directional and zoom controls. In All groups the map shows the newest 200 drawable markers, or the newest 200 for an individual group; a 200+ label indicates more. Reopen Jabbity after upgrading to refresh the old widget snapshot.

### iPhone signing for widgets

The widget extension builds with deployment target iOS 17. The app remains compatible with iOS 15 and later. iPhone CI builds are disabled; verify that `JabbityWidgets.appex` is embedded when building locally. On a Mac, for a signed device build select your development team in the App and JabbityWidgets targets. Register the App Group `group.com.themaptable.jabbity` in the Apple Developer account, enable the App Groups capability for both bundle IDs (`com.themaptable.jabbity` and `com.themaptable.jabbity.widgets`), and select the same group on both. Provision both targets with your team's signing profiles. The shared container is required for snapshots; an unsigned simulator build may not provide it. Android uses your existing signing key and requires no new signing secrets.

## Use Jabbity on iPhone

### Safari and the Home Screen

Open the HTTPS site in Safari and choose **Share → Add to Home Screen**. Open the installed web app before restoring your backup. It offers the map, records, reports, offline cache and in-app agenda. Closed-app phone alerts require the native app. In the web edition, **Reminders → Schedules → Save calendar file** exports up to 30 upcoming times for that schedule. Check that your calendar retained the alarms. Imported calendar entries are static. Remove old copies after changes or before enabling native alerts.

### iPhone Simulator on a Mac

The GitHub workflow no longer builds iPhone simulators. To use the simulator, generate the iOS project locally on a Mac with `npm ci` and `npm run ios`, open it with `npx cap open ios`, select a simulator in Xcode, and run. A physical iPhone requires a signed device build.

### Native alerts on a physical iPhone

Use a Mac with [Xcode 26 or later and its command line tools](https://capacitorjs.com/docs/v8/getting-started/environment-setup), Node.js 24 and an Apple account. From the project root run the following.

```sh
npm ci
npm run ios
npx cap open ios
```

1. Add your Apple account in Xcode settings. In the **App** target’s **Signing & Capabilities**, enable automatic signing and select your team. If needed, choose a unique bundle identifier you control. Keep it stable for updates.
2. Connect and trust the iPhone. Enable Developer Mode if requested. Select the phone as the destination and choose **Run**. Follow the restore and alert tests above. Personal testing builds can require periodic re-signing. See [Apple’s device testing guide](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices).
3. For [TestFlight](https://developer.apple.com/testflight/), use an Apple Developer Program team, an App Store Connect app record and a unique build number. Choose a device destination, then **Product → Archive** and distribute through App Store Connect. The Android-only workflow does not build or submit iOS releases.

## Verify before relying on the new installation

Use sample data for these checks. Keep the previous backup until the new log and phone alerts are verified. Run the alert checks on the actual Android phone and on a physical iPhone if you use the signed iPhone build.

- After updating the supplied Preview 4, verify the version, group counts and schedule times before recording anything. Check the next alert, close and reopen the app and confirm that the original log is still available.
- On Body, try **All off**, **Active only** and **Use**. Hold the selected name, save a multiline group note and reopen the group. Expand each list and open an older event. Check that the marker and amount match.
- Set amount labels above, below and on a shape. Record an actual zero, then an event without an amount. Confirm the marker changes from zero to a dash and older entries retain their units.
- With a test schedule active, check the phone alert setup prompt and any Android precise alarm prompt. Grant permission, run the 15-second delivery test and check that the notice clears. Avoid switching off live reminders you depend on.
- Set up a repeating schedule, change two non-consecutive dates and leave a third unchanged. Confirm all three in **Future exceptions**, restore one and check **History**. Verify the changed alert on the lock screen.

- Enable both home-screen widgets; compare front and back markers, zoom and pan, tap the body and two reminder rows, disable sharing and verify that the snapshot clears. Set rule Next reminder to Both, test a snooze, and confirm that marker-specific labels do not predict an unresolved circuit turn.
- Set two test reminders from different groups to exactly the same time. Expand both notifications, check group, action, label, amount and time. Reply to one and confirm the other is still due. Swipe the other away, resend through Due and check that its original time and history are unchanged. Test an amount requiring entry and a review-only notification.
- Complete a Series reminder with the screen locked. Unlock, reopen the app and place the pending marker. Verify one record at the completion time.
- Snooze a reminder twice. Check the delays and the next independent time. Move one occurrence, cancel the second delete prompt and verify that it remains. Test deleting just one time and then the series.
- Skip the final Circuit site and inspect its history. Correct the skip and check that the live turn stays in place. Complete the last Countdown step and place its marker after the schedule stops.
- Try a group default, a marker override, zero and an omitted amount. Change a default and verify earlier records stay unchanged. Check both average settings.
- Log a Tally amount, verify the marker and unit, then try **Ask each time**. Check that no quantity is logged until you enter one.
- Export a JSON backup. Restore it into a spare installation with alerts off. Compare records, pending locations, replies and upcoming times after reopening.
- On Android, check offline, then online. Test cancelling before installation. For a signed upgrade, compare the pre-update counts with **Settings → About** after reopening, then repeat the phone alert test.
- For automated checks in the source folder, run `npm ci`, `npm run build`, `npx playwright install chromium webkit` and `npm test`. On Linux use `npx playwright install --with-deps chromium webkit` for browser dependencies. These tests simulate phone services. Confirm notification delivery on each physical phone.
