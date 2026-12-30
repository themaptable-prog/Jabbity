# Jabbity v2026.12.30.4

This package contains the web app, Android and iPhone project generators, WidgetKit extension, Cloudflare Worker, D1 migrations, deployment manager and tests. No intermediate version is required.

## Record and correct an event

In the standard layout, open a reminder and choose On time, Now or Another time. On time appears once the scheduled time has arrived. Save only after checking the actual date, amount and schedule impact. A separate entry leaves a rolling reminder open. Moving the reminder changes when it is due. Snoozing delays its alert.

Today expands missed priorities and shows recent entries by entry time. History sorts by actual time. Tap a saved event to correct it. A matching medication within 15 minutes prompts a duplicate check. Eligible unlinked series records can be reused explicitly. Count stock now starts a fresh baseline even with the same count. Site placement stays pending until completed. Classic and phone quick actions retain separate paths. Choose the review preference in More for phone replies.

## Protect profiles and check delivery

Keep the adult key before opening a managed profile. The prompt protects navigation on a shared device. For independent access use separate keys and pair devices with limited grants. A full restore requires review of service access and pairing. Creating a family inside an existing account sends no email. Verification is a separate step. Joining a family does not automatically share records.

Update both sides for reply acknowledgements. Shares include up to six open and six upcoming turns per schedule within scope. A reply to an inactive profile needs that profile opened and synchronised. Receipt alone does not mean the record was changed. Check Phone alerts for the last confirmed time per profile. Widgets are snapshots and may be stale.

## Windows publisher

Save the PS1 in a writable directory. Run the downloaded release script from there with Node.js 24 or later and GitHub CLI. The default operation publishes one source commit to themaptable-prog/Jabbity on main, dispatches the Android release workflow, follows the build and verifies the downloaded APK against the release checksum. Publishing requires access to that repository. It never force-pushes. An unknown source tree stops the release. A download checksum cannot replace checking the signing identity.

- Use `-Test` for a local package integrity check. Add `-Verify` to a Cloudflare command to resume validation after pausing for phone checks.
- Use `-CheckEmail` to inspect production configuration without sending. Only `-TestEmail` requests a real code at the address entered. Sender acceptance cannot establish inbox delivery. Never paste the code or key in chat.
- Use `-Export` to extract the full source tree without publishing. The new directory will be Jabbity-source-2026.12.30.4.
- Use `-Cloudflare Stage` or `-Cloudflare Production` for a separate guided service update. These modes do not publish a GitHub release. Read the checklist below first.

## Using the new layout

Start with Today. Add a medication or skin observation. Use Body in the header for direct access. Tap a medication name on Body to select it, and use the separate visibility controls for the map. Older groups retain their IDs, history, styles and existing site behaviour. The original Site entry remains available on Body.

For new tablets, site tracking starts off. Turn it on for an injection or application. A completion with site tracking enabled creates a record immediately. Use Place site under Priorities to finish that record. A scheduled reply and an additional record have different effects. Use the scheduled time to change the timing or amount. Recording separately leaves the schedule open. The default grace for a new quick schedule is 5% of the interval. The full editor supports individual exceptions and series changes.

Missed means the response window closed without a recorded answer. A later response to a different fixed occurrence leaves the old time unresolved. Ordered site rotations and rolling intervals show the current actionable turn. The app does not infer what was taken. A stock estimate uses amounts recorded since the count was set. If amounts are missing, review the count.

The person button opens profile choices. Family appears only for a member of a family. Each enabled local profile in the unlocked collection contributes to a common 60-notification horizon. Alerts are enabled separately per person. Separate locked collections are outside that horizon. A response for a different person opens their profile and checks the original reminder before applying it. Shared records stay in the granted view. Family membership alone does not grant record access.

Use More → Settings → Privacy to enable widgets. Adjust side, pan, zoom and visible medications in Body. The widget displays a rendered snapshot of the last map viewport. Tap it to return to Body. A widget update can be delayed by the OS. Device widgets and detailed notifications can be read outside the app.

## Account, recovery and privacy

The original log opens as Me without registration. It remains in device storage without Jabbity key encryption. Name is optional. Creating an online account copies this log into encrypted storage. The original is kept and changes separately. Keep the new key in a password manager. Android users may enable Remember on this phone. Without a remembered session, a cold restart can reopen the original log and replace active alerts. Review the active person after restarting. Never give the owner key to a child.

Email verification issues a service credential. Email does not recover encryption keys, link installations automatically or replace the backup locator. Keep a separate file. The Worker stores no plaintext email directory. The provider receives the recipient address. Cloudflare handles transient requests, hashed routing data, encrypted messages, service credentials in hashed form and expiring rate-limit entries. Do not enable request-body or email event logging. Provider-side records may exist.

Joining a family uses a public device code after verification. Exchange public codes both ways, compare fingerprints independently and grant only selected data. A managed child can be added within an online family by its organiser. They can use a separate installation with a limited share. The local family role list is not a shared administration directory. The owner device processes shared replies. Check pending deliveries and possible duplicate reports. Background work is best effort. Removing access cannot erase received copies.

## Cloudflare update checklist

1. Preserve the private state from the previous setup on the same Windows computer. Keep existing D1 IDs and pilot keys. Do not supply Gmail or your Cloudflare login to the email prompt.
2. For verification email, configure a sending-only Resend key authorised for jabbity@themaptable.com. Verify the sender first. Do not replace another application's MX records or modify unrelated Workers. The service works with no new tables. The new email endpoint defaults to disabled until the secret is supplied.
3. Run the downloaded script with `-Cloudflare Stage`. Confirm the expected staging Worker, account suffix, D1 and hostname. The hidden Resend prompt is optional. The CLI preserves an existing binding. Blank defers email verification. Test the disposable data flows and follow the sign-off prompts honestly.
4. Verify on test devices before running `-Cloudflare Production`. Keep production and staging credentials separate. The app requests email codes from production. Use a test address you control to verify real delivery after rollout. The update itself sends no verification email.
5. Verify registration, an encrypted backup, a separate restore, two-way pairing, scope and withdrawal before using real records. Check that other services have not changed. Retain the previous Worker and D1 checkpoint for rollback. Never send keys, backup files or recipient addresses in chat.

## iPhone

Run `bash tools/check-iphone.sh` on a Mac with Xcode. Open ios/App/App.xcodeproj. Select the signing team for App and JabbityWidgets. Provision com.themaptable.jabbity and com.themaptable.jabbity.widgets with the same App Group group.com.themaptable.jabbity. Install on an iPhone running iOS 17 or newer and enable widgets in Jabbity. The Safari installation does not contain the WidgetKit extension. Android publishing runs separately.

## Release evidence and remaining gates

The 46 automated suites include missed doses, confirmation conflicts, late entries across a stock count and shared replies. Existing UI tests exercise the retained Classic layout. The manager has 33 checks. Simulated notifications, synthetic relay traffic and project generation do not verify physical devices. Test a signed in-place Android upgrade with a separate backup, disconnected alarms, screen lock, restart, date and timezone changes, simultaneous notifications, missing amounts, multiple profiles, widget refresh, profile changes, device conflicts and restore. Check iPhone signing, extension loading, real notifications and App Group access. Complete independent security review and production approval before broader use.
