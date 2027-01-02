# Jabbity v2027.01.03.1

Use [Setup and device checks](QUICK-REVIEW.md) for automatic family setup, editable names, sharing and amounts without units. This update goes directly from v2027.01.02.3. The signed Android release still needs to run on GitHub.

See [Quick setup and reminder review](QUICK-REVIEW.md) for one-tap recording, awake hours, corrections, markers and the three-device test plan.

This package contains the web app, Android and iPhone project generators, WidgetKit extension, Cloudflare Worker, D1 migrations, deployment manager and tests. No intermediate version is required.

## Android update status

This release includes the v2027.01.02.1 notification work. The signed Android app checks the public GitHub release only on request. When no newer release is offered, a short, optional lookup compares the version in main. A source version can explain a gap but can never enable a download. If that comparison is unavailable, the public release result still stands. A newer release must have the expected APK name, URL, uploaded state, byte count and GitHub SHA-256 digest. Existing installer, signing identity, version and data compatibility checks remain in force.

A green Pages deployment only updates the website. Before announcing an APK, check that the Android release run completed both build and publish and that the correct APK appears at [https://api.github.com/repos/themaptable-prog/Jabbity/releases/latest](https://api.github.com/repos/themaptable-prog/Jabbity/releases/latest).

## Record and correct an event

In the standard layout, open a reminder and choose On time, Now or Another time. On time appears once the scheduled time has arrived. Save only after checking the actual date, amount and schedule impact. A separate entry leaves a rolling reminder open. Moving the reminder changes when it is due. Snoozing delays its alert.

Today expands missed priorities and shows recent entries by entry time. History sorts by actual time. Tap a saved event to correct it. A matching medication within 15 minutes prompts a duplicate check. Eligible unlinked series records can be reused explicitly. Count stock now starts a fresh baseline even with the same count. Site placement stays pending until completed. Classic and phone quick actions retain separate paths. Choose the review preference in More for phone replies.

## Protect profiles and check delivery

Keep the adult key before opening a managed profile. The prompt protects navigation on a shared device. For independent access use separate keys and pair devices with limited grants. A full restore requires review of service access and pairing. Creating a family inside an existing account sends no email. Verification is a separate step. Joining a family does not automatically share records.

Update both sides for reply acknowledgements. Shares include up to six open and six upcoming turns per schedule within scope. A reply to an inactive profile needs that profile opened and synchronised. Receipt alone does not mean the record was changed. Check Phone alerts for the last confirmed time per profile. Widgets are snapshots and may be stale.

## Publish from this source ZIP

See [the notification review](NOTIFICATION-REVIEW.md) and [the Android publishing steps](SETUP.md). This is source for the existing workflow. Compare with current main before merging. Preserve any newer work, especially service changes. The notification update only needs app files and native templates. No Cloudflare deployment, database migration, pilot key or email setup is required.

Commit your changes including sw.js, push and start **Jabbity Android release** on the default branch at [https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml](https://github.com/themaptable-prog/Jabbity/actions/workflows/mobile.yml). This runs checks, builds, signs and publishes the APK if successful. Confirm that v2027.01.03.1 is newer than your latest published release first.

## Using the new layout

Start with Today. Add a medication or skin observation. Use Body in the header for direct access. Tap a medication name on Body to select it, and use the separate visibility controls for the map. Older groups retain their IDs, history, styles and existing site behaviour. The original Site entry remains available on Body.

For new tablets, site tracking starts off. Turn it on for an injection or application. A completion with site tracking enabled creates a record immediately. Use Place site under Priorities to finish that record. A scheduled reply and an additional record have different effects. Use the scheduled time to change the timing or amount. Recording separately leaves the schedule open. The default grace for a new quick schedule is 5% of the interval. The full editor supports individual exceptions and series changes.

Missed means the response window closed without a recorded answer. A later response to a different fixed occurrence leaves the old time unresolved. Ordered site rotations and rolling intervals show the current actionable turn. The app does not infer what was taken. A stock estimate uses amounts recorded since the count was set. If amounts are missing, review the count.

The person button opens profile choices. Family appears only for a member of a family. Each enabled local profile in the unlocked collection contributes to a common 60-notification horizon. Alerts are enabled separately per person. Separate locked collections are outside that horizon. A response for a different person opens their profile and checks the original reminder before applying it. Shared records stay in the granted view. Family membership alone does not grant record access.

Use More → Settings → Privacy to enable widgets. Adjust side, pan, zoom and visible medications in Body. The widget displays a rendered snapshot of the last map viewport. Tap it to return to Body. A widget update can be delayed by the OS. Device widgets and detailed notifications can be read outside the app.

## Account, recovery and privacy

The original log opens as Me without registration. It remains in device storage without Jabbity key encryption. Name is optional. Creating an online account copies this log into encrypted storage. The original is kept and changes separately. Keep the new key in a password manager. Android users may enable Remember on this phone. Without a remembered session, a cold restart can reopen the original log and replace active alerts. Review the active person after restarting. Never give the owner key to a child.

Email verification issues a service credential. Email does not recover encryption keys, link installations automatically or replace the backup locator. Keep a separate file. The Worker stores no plaintext email directory. The provider receives the recipient address. Cloudflare handles transient requests, hashed routing data, encrypted messages, service credentials in hashed form and expiring rate-limit entries. Do not enable request-body or email event logging. Provider-side records may exist.

Exchange connection codes both ways and compare the full safety code for each device. Check the recipient and fields before sharing. A managed child can be added within an online family by its organiser. A separate recipient device with limited access does not automatically inherit child restrictions. The local family role list is not a shared administration directory. The owner device processes shared replies. Check pending deliveries and possible duplicate reports. Background work is best effort. Removing access cannot erase received copies.

## Service setup

The current notification changes leave the Worker and D1 untouched. For separate service administration, see CLOUDFLARE.md.

## iPhone

Run `bash tools/check-iphone.sh` on a Mac with Xcode. Open ios/App/App.xcodeproj. Select the signing team for App and JabbityWidgets. Provision com.themaptable.jabbity and com.themaptable.jabbity.widgets with the same App Group group.com.themaptable.jabbity. Install on an iPhone running iOS 17 or newer and enable widgets in Jabbity. The Safari installation does not contain the WidgetKit extension. Android publishing runs separately.

## Release evidence and remaining gates

The 50 automated suites include missed doses, confirmation conflicts, late entries across a stock count and shared replies. Existing UI tests exercise the retained Classic layout. The manager has 33 checks. Simulated notifications, synthetic relay traffic and project generation do not verify physical devices. Test a signed in-place Android upgrade with a separate backup, disconnected alarms, screen lock, restart, date and timezone changes, simultaneous notifications, missing amounts, multiple profiles, widget refresh, profile changes, device conflicts and restore. Check iPhone signing, extension loading, real notifications and App Group access. Complete independent security review and production approval before broader use.
