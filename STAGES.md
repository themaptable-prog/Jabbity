# Jabbity v2027.01.03.1 · Combined pilot

Use [Setup and device checks](QUICK-REVIEW.md) for automatic family setup, editable names, sharing and amounts without units. This update goes directly from v2027.01.02.3. The signed Android release still needs to run on GitHub.

See [Quick setup and reminder review](QUICK-REVIEW.md) for one-tap recording, awake hours, corrections, markers and the three-device test plan.

Read [the current release checklist](RELEASE.md) first for account verification, family views, reminder behaviour, widgets and installation. Older navigation instructions apply to Classic layout.

**Current stage 10 of 10, release validation in progress.** This is one source update, including Stage 1. Install no intermediate release. The ordinary local log remains the default. People & sharing offers connected accounts first. Offline accounts remain available. Existing logs stay local until you deliberately copy or share data. This is a development build for synthetic-data testing.

**Next** — Test the signed upgrade with sample records and disposable profiles. No service update is needed for notification changes. Keep a separate reliable reminder method. Enabled profiles in the open collection share the reminder queue. The widget reflects the active profile. Switching can replace pending and delivered alerts. A cold launch returns to the ordinary log unless the user has enabled a remembered Android account. Do not use the pilot as the sole record of medication.

**Remaining** — Live service deployment, signing with the repository's existing key, physical Android and iPhone tests, independent privacy and security review, resolution of the limits below and production approval. No live cloud, DNS, mail or GitHub changes were made in preparing this source.

## Agenda and Body device checks for v2027.01.03.1

1. Open Reminders with due, missed and future sample times. Check the move to Missed at the end of the grace period. The original schedule and all replies should be unchanged. Record a later dose, then select Taken on time on the missed dose. Verify both timestamps, the next reminder and the stock estimate. Check a moved and snoozed occurrence and a pending site.
2. Filter to a medication and tap Upcoming or Due. Repeat with the pin filled. Restart and verify that the pinned medication stays selected. Open an alert from another medication and check the exact time first, then return to the pinned medication.
3. Complete a sample Series reminder through a notification. Use the location icon on Body to place the marker. Verify the original timestamp and only one record under Recent and History.
4. Tap a hidden medication name on Body. It should become visible and selected. Toggle another medication's visibility and check that the selected medication stays the same.

## Android continuity checks from v2027.01.03.1

1. Upgrade the existing signed APK in place and keep an independent backup. Check the original log first. Test only with disposable data on Staging.
2. Under People & sharing, select **This phone** in a connected test account. Both Remember and Background sync start off. Enable them, restart and check the selected person. Check that **Lock and return to original log** forgets the session across another restart.
3. Use **Create a setup invitation** on the operator account. On the second device use **Advanced setup → Use a device invitation** within ten minutes. Try reusing the same invitation. Verify it fails. This grants relay access only. Pair under **Share with a device** in both directions, compare safety codes privately and share one sample group.
4. Enable local alerts on both phones, including shared turns for the recipient. Trigger an alert and complete the turn on the other phone. Leave the receiving app closed, with network and background work allowed. Check for stale alert removal, then open This phone to see the last closed-app check. Also test offline and after a reboot. Android can delay jobs. A force stop, passcode lock or failed sync can prevent a check. Opening Jabbity refreshes the schedule and widget. No remote push alarm is sent.
5. In **Encrypted backups** select two versions and six hours. Save the private key and backup code separately. Upload twice and fetch the older version into a fresh account. Check it contains only the expected data. Test withdrawal of a share and then withdraw the invitation's connection. Copies already delivered cannot be erased remotely.
6. Record the build, device model, Android version and outcomes. Keep codes, QR images, device labels, health information and private logs out of reports.

## What each stage delivers

| Stage | In this source | Next check or remaining work |
| --- | --- | --- |
| 1 · Timing | Early and late choices, linked history, preview and validation in schema 16 | Check an upgrade from the installed signed version without installing Stage 1 separately. |
| 2 · People | Key-based local accounts, an owner, multiple profiles and families, different roles in each family, protected child profiles | Test independent child export. The owner has all local profiles. Family roles organise people, while verified device grants control remote access. |
| 3 · Navigation | Today and family views, person-specific records and one merged local notification horizon | Test simultaneous alerts across profiles on real devices. |
| 4 · Encryption | Authenticated encrypted local logs and account metadata, key confirmation, fresh device secrets on recovery | Review key handling, WebView lifecycle and secure storage. No independent cryptographic assessment has been completed. |
| 5 · Access | Per-device grants for one medication or one record, event time, amount, marker label, date range and optional limited responses | Verify aliases and selected fields. Each recipient receives their own snapshot. Withdrawal stops new disclosures. Recipients may retain previous ones. |
| 6 · Connection | Worker, D1, opt-in email verification, QR pairing and manual safety code checks | Verify real mail delivery, pairing and access withdrawal. |
| 7 · Sync | Signed, encrypted updates, device receipts, local retries, retries of requested views and revision checks | Test loss and reconnection. This is owner-mediated sharing. Other devices need the owner's unlocked app to process replies and redistribute the result. |
| 8 · Recovery | Validated encrypted file, independent profile file, optional versioned encrypted cloud copies and restore into a new account | Test loss of a device and re-pair after restore. Check scheduled uploads and retention. Keep an external copy. |
| 9 · Coordination | Local alerts, optional device update notices, shared responses, stale-device warning, separate reports and multiple-administration review | Test simultaneous activity, real notification delivery and cross-platform resumption. No silent background sync guarantee. |
| 10 · Rollout | Automated browser, SQLite relay, Java and mobile preparation checks plus deployment checklist and rollback process | Staging, physical test evidence, security review and production sign-off remain open. |

## How to test without changing the original log

1. On a spare device, use the person button → Create a family. Use disposable test data, confirm the email code and save the recovery key. The original log stays available.
2. Use the active person's name to reach **People & families**. Create a protected child, add family memberships and switch. Check marker, history and reminder counts and the widget. An owner-controlled profile is a way to organise data. For a child using their own device, create a separate account and grant access only to their records. Never give out the owner's key.
3. In **Encrypted backups** save an account file. Use **Export only [name]** for an independent, single-person file and a fresh key. The file omits other profiles, account contacts, family membership and shared views. Check names in the person's own notes before forwarding. Free text is copied as written. Store the key separately. Test **Restore encrypted copy** into a new account with a new key. Verify original counts, schedules and pending placements. A wrong key or modified file must fail. Keep backups outside the repository.
4. Once the PowerShell launcher confirms synthetic verification, open **Connection settings** in each test account. Choose Staging, use the operator key only on the operator device and invite the others with individual codes. Use different account keys on each device. Confirm the default is quiet. For cloud recovery also save the secret locator from **Encrypted backups**. Recovery requires that locator, the pilot key, correct environment and original account key.
5. Under **Share with a device**, exchange only public device codes in both directions. Confirm each safety code with its owner through a trusted channel. Verify both devices before sending. A provider working with many households adds each owner separately. They receive no list of the owner's other relationships.
6. On the owner device, choose a person, select a verified contact, **Share from [name]**, medication, record, optional dates and fields. Give the view a neutral name. Use Review before sharing, then confirm. Confirm only the selected information appears under **Shared with me**. Marker labels may contain personal information. Read-only grants cannot send responses. To allow responses select the medication, time and amount and explicitly enable responses. This also sends the next eligible activity time and expected amount for each activity schedule. No Worker schedules or delivers reminders.
7. Use **Sync and delivery**. Check the recipient, then the owner, then the other recipient again. Foreground checks also run on opening, reconnecting, returning to the screen and approximately once a minute. Require **Received** for device confirmation. **Awaiting device** only indicates relay acceptance. **Ask for the latest updates** asks for another projection. A contact time is neither a live presence check nor evidence that an activity happened.
8. On two test devices open the same turn before going offline. Independently record **I gave or took it**. Reconnect and sync the owner. Expect one completion and two reports in **Activity & review** with a possible multiple-dose warning. Record the result after checking the actual situation. Review changes the status and retains the reports. It never adds a second event. If someone is simply documenting another person's action, use **Confirm someone else did it**. Test skip, inherited snooze, changed amount and a stale turn. An amount requiring input must be recorded on the owner device. Test a second recipient who stays offline through revocation.
9. Verify Android and native iPhone phone permissions and local alarms. Review **More → Phone alerts → Shared reminders**. Eligible shared alerts offer response buttons and require confirmation. See [the notification review](NOTIFICATION-REVIEW.md). An offline device can retain a stale alarm until it reconnects. Browser-only installations need the app open for reminder checks. Test a cold restart and unlocking again before considering any real use.

## Pilot boundaries

- Sync sends encrypted views and responses through the owning account. It does not provide simultaneous editing of group definitions, distributed administrator roles, organisation management or guaranteed receipt while a device is asleep. Only the selected local person's outgoing views and pending replies are reconciled. Switch to that person to process waiting actions.
- **Lock and return** closes the private session. Keep the device itself locked when unattended. An unlocked browser, a modified client, compromised device or lost decryption key falls outside the guarantees of the encryption. Unencrypted exports of reports, calendars, the original log and any opted-in OS alerts or widgets need their own protection. Account backups exclude device credentials, pending messages and provider views. They can include historical review decisions. No developer key can restore a lost private key.
- The relay receives a shared access credential, opaque mailbox or snapshot identifiers, sizes and timing. Cloudflare can observe connection metadata and may retain infrastructure or recovery records. The Worker does not collect identities, email, plaintext schedules or a family directory. Disabling application logs cannot guarantee zero provider records.
- Account storage uses the browser or WebView storage quota. A large history or many offline recipients can exhaust it. Keep verified external files. The pilot accepts 200,000 encoded characters per message and 1,500,000 per snapshot. Reduce the scope for large shares. Delivery history retains recent results and pending messages. Undelivered envelopes expire after seven days at the relay. Retry from a device that still has the pending update. The latest manual cloud snapshot remains until replaced or deleted.
- Treat access withdrawal as prospective. It cannot erase received copies or guarantee delivery to an offline recipient. Avoid sharing data with an untrusted device. Before distributing beyond a closed pilot, review device loss, key rotation, abuse limits, replay and deletion handling with an independent reviewer.

## Publish this build after validation

1. Use the existing signed app's **Settings → Data → Back up to a file** if possible. Store the file privately. It contains readable data. Do not put it in GitHub. Record your current marker and event counts.
2. Start with an up-to-date copy of main. The app source baseline was v2027.01.02.3. Review any newer work on main before copying this source over it. Keep the repository's .git folder. Include .github and sw.js. Commit and push the changed files. Keep the existing signing secrets.
3. Open https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml and select **Run workflow** on main. A push alone does not publish an APK.
4. Wait for checks, signing and publication. Check https://github.com/themaptable-prog/Jabbity/releases for v2027.01.03.1. Use the app's update check or install Jabbity-Release-v2027.01.03.1.apk over the current signed release. Keep the old app installed. Do not use a preview package.
5. Verify the version, counts, For review items, future times and phone alerts. The log migrates to schema 16, which reads schemas 12–16. Earlier apps cannot read schema 16. Keep your older export. If there is too little device storage for the migration safety copy, a migrated log can open read-only. Free space and reopen the app.

## Check the new recording and family controls

1. In Today use a test medication with 12 missed times and a current reminder. Expand priorities, record a separate dose, then open the reminder. Review the duplicate warning. Select the existing entry if it represents the same dose. Check one History record and one answer. Recheck after closing the app.
2. Test an overdue rolling schedule. A separate entry should leave it due. Use an actual time in the reminder editor and compare both previews before confirming a restart. Edit a saved time via History, then verify the correction and count.
3. Recount the same stock value twice with an intervening dose. Check the new count time and remaining quantity. Change medication details and leave without saving. Verify the discard decision.
4. Keep the adult account key private and accessible before switching to a managed child. Verify the selector requests the adult key and only individual export is offered. Restore on a test device and review connections.
5. Compare each person's confirmed queue in Phone alerts with a test phone. Check the first excluded alarm for a full queue, a dismissed and resent alert, the widget age and a missed reminder. A queued request cannot prove OS delivery.
6. Exchange replies with another device. An unprocessed report for an inactive profile should require review. Open the receiving profile and sync both devices again to see the final result.

## Test the recording decisions

Use a test Series with one fixed 24-hour interval, first due four hours from now. There should be no earlier outstanding reminders. On Body, tap a blank position. Cancel once and check the event count has not changed. Repeat, choose an option and check the preview. Use Undo between cases.

| Complete this reminder? | Following reminders | Expected times after recording |
| --- | --- | --- |
| Complete now | Keep times | 28 h, 52 h, 76 h |
| Complete now | From this record | 24 h, 48 h, 72 h |
| Leave open | Keep times | 4 h, 28 h, 52 h |
| Leave open | From this record | 4 h, 24 h, 48 h |

- The new interval starts at the recorded tap time. Changing the interval reference in the dialog takes a second confirmation. The selected occurrence keeps its original identifier. Timing choices appear in the group's events and linked reminder history.
- To choose a particular occurrence, open **Reminders → time → Record with timing options**. Complete and the existing phone replies still follow their direct paths. An unplaced Series or Countdown record remains in For review until you place the marker.
- Under **Settings → Groups → group → Schedules and reminders → Early and late records**, choose separate early and late defaults. Ask each time is the initial behaviour. A blank early window has no time limit. Zero disables early matching. A single eligible match can use the configured default. More than one prompts you to choose. If a Tally amount differs, review the offered amount.
- A Circuit extra record should leave the turn unchanged. A Countdown extra record should use no step. A Tally should count exactly the recorded amount. Existing off-order Circuit controls and completed-course reuse retain their own behaviour.
- Check a late reminder, a snooze, an exception, a background notification action and a restart. The preview covers the chosen schedule only. An open overdue occurrence stays due even if future reminders move.
- Rolling intervals can restart on completion. They cannot simultaneously restart and keep the original reminder open. One-offs, overlapping times, multiple rhythms, later exceptions or intervening due times can prevent a restart. The screen explains unavailable choices. Merging incompatible adjusted schedules is refused. Full replacement restores the chosen backup.
- A test failure should be investigated using the release, group type, repeat type, chosen buttons and expected versus displayed times. Use fabricated data in screenshots.
