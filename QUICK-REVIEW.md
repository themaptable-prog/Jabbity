# Jabbity v2027.01.03.1 • Quick setup and reminder review

This is source for an Android release candidate. No server, calendar integration, account permission or remote scheduling change is required. Use sample data until you have checked your own devices.

## Set up a child on this phone

Open **More → People and sharing → Add a child**. If asked, verify the adult’s email and save the recovery key. Leave the display name blank to try the suggested name. **Save child** creates the profile and its family together. **Edit names** on the confirmation lets you change either name. Later, open **People and families**, select the family and choose **Edit names**. A managed profile is protected from removal. Use sample names and records for testing.

| When you start an action | What Jabbity can do for you | What stays your choice |
| --- | --- | --- |
| Add a managed child | Use the selected family you manage or your only managed family. If you manage none, create My family. Use a numbered name if needed. | If you manage several, choose one or create another. A family you joined does not give you management rights. No new family or child is saved if you back out before Save child. |
| Add an ordinary profile | Suggest a numbered name. Include it in the selected family you manage. | Without a selected family, an ordinary profile stays separate. |
| Create or join a family | Suggest a local name that is available. | Check the organiser’s device before joining. Manage members changes this phone’s list only. Keep an adult in charge. |
| Connect a device | Suggest a numbered device name. Rename it in Share with a device. | Check the other phone’s code. A device name alone cannot confirm who has the phone. |
| Share a medication | Offer to add one when there are none in the Today layout. Preselect a sole medication. Suggest a neutral name when you leave the shared name blank. | Choose what to share, check the dates and preview, then confirm the recipient. Replies stay off unless enabled. To change an active share, stop it and share again. |
| Set an amount | A usual amount can be just a number, including zero. A blank amount stays unknown. With a unit or stock tracking but no usual amount, Jabbity asks each time. | Never infer a dose, strength, count or refill threshold. Adding a unit later does not convert earlier numbers. Keep different units separate in reports. |
| Add a schedule or record | Reuse the medication’s existing preferences. Rotation enables sites. A site can be placed after recording where the tracking mode allows. | Confirm actual times, sites, duplicate doses, changes affecting future reminders and missed entries. Never guess a past dose. |
| Back up or reconnect | Offer email setup when needed. A previously configured connection can be checked again. | Save the recovery key, choose backup frequency and approve deletions. Phone permissions, stored sign-in and sharing require your decision. |

### Checks before using real records

1. Install over the signed v2027.01.02.3 app. Confirm medications and history survived. Add a sample medication with a usual amount of 1.25 and an empty unit. Complete a reminder, restart and edit the amount to zero in History. Add a unit to the medication and confirm the older record still shows just zero.
2. With a test adult, start Add a child and back out. Confirm the family list is unchanged. Reopen and save. Check the highlighted names. Rename, reopen, then verify the same people appear. With two managed families and no selection, confirm you must choose before saving.
3. Check that no other phone can see records until you explicitly share. Follow the separate three-device plan below. A child profile on an adult’s phone does not enrol a separate child phone.

## Connect two phones

1. Open **More → People and sharing** on each phone. For a family, the organiser can start with **Create a family** and the other person with **Join a family**. Follow email verification if offered. Keep the private key for each phone in a password manager. Creating a family does not send an invitation or share health information.
2. On the organiser’s phone, open **Share with a device → Show my code**. On the other phone use **Join a family**, or **Share with a device → Add a device** for two people connecting outside a family. Scan the QR code or paste the connection code. Use **Show text to copy** when you cannot scan. Do not exchange private keys, backup codes or email codes.
3. Tap **Check their code**. Compare every character with **My safety code** shown by the other person, in person or on a call you trust. Different phones have different codes. If they differ, cancel. If they agree, confirm and swap roles. Each device needs to check the other one. Connecting by itself shares no records.
4. Select **Share from [person]**, choose a medication, choose all records or a specific entry, then check the name the other person will see. Limit dates if desired. A date range filters record times. It does not revoke access later.
5. Choose the details they can see. **Allow reminder replies** is off by default. It requires a whole medication and shares times, amounts and review results. Site labels remain optional. **Review before sharing** shows exactly who will receive what. **Change details** preserves choices. Press **Share with [device]** to save and queue the share.
6. Check **Sync and delivery** on the sender and **Shared with me** on the other phone. If the device is unavailable, confirm with the person before recording an event. **Stop sharing** ends further sharing and queues a withdrawal. Copies already received may remain.

The question-mark controls explain less common details. The final recipient, effect of enabling replies and limits of withdrawal remain visible without opening help. **Join a family** and **Add a device** use the same device checks. The family option also creates a local family link. An invitation for setting up service access is a separate advanced feature.

## Try it in the standard layout

| Goal | Where to go | Result |
|---|---|---|
| One or two daily times | Today → + Add → Quick setup → Daily medication or Twice a day | Enter the name and time or times. Each time starts at its next occurrence. An earlier time today will have no missed item. |
| Repeat while awake | More → Awake hours, then Today → + Add → During awake hours | Choose a whole-hour interval. Check the actual times before saving. Each day starts again at wake-up. This pattern does not enforce a minimum elapsed interval across bedtime or a clock change. |
| Try water reminders | Today → + Add → + Add water reminders | Creates a task immediately. Every two hours from 07:00 through 21:00 with the initial hours. Tapping again opens existing Water schedules. This is an example reminder pattern, with no quantity or intake target. |
| Change a time | Medications → name → Schedules and reminders | Each generated time is an independent daily schedule. Changing one leaves the others alone. To replace the entire pattern, review all the times. |
| Record a due dose | Today, Schedule or Reminders → Due → Taken now | One tap saves the current time and displayed default amount, if configured. Applications and tasks use Applied now and Complete now. Use Time or amount in the standard list or the time in the agenda to make a different choice. |
| Change the default interaction | More → One-tap recording | Turn this off to open the recording form. More → Notification completion separately controls the phone reply time or review preference. |
| Turn markers off | Medications → name → Medication details → Tracking → Record body sites → Off → Save | Series and Countdown keep their history and pending placements. New records can be completed without a site. Tapping empty Body space cannot start a new site for that medication. Repeat with On to resume. |
| Correct a phone action | Today → Recent replies · 24 hours | Tap Edit record for a completed activity. Review opens reminder history for skips, snoozes and review-only replies. Swipe the temporary message away without altering the record. |

The awake window is a local profile preference, initially 07:00 to 22:00. Wake-up is included and bedtime excluded. Overnight windows work. Equal times are rejected. Changes apply to new presets and warnings. Existing schedules keep their times. The schedule editors check the start and up to 24 upcoming occurrences. An out-of-hours warning leaves the schedule intact. Future exceptions, timezone changes and distant clock shifts need their own review. Jabbity never infers an appropriate medication frequency.

Guided setup creates a Series with sites off. Enter optional amount, unit, strength and notes in Medication details. For an amount question from the very first reminder, use the full Medication form. Circuits rotate through named positions and tallies count against a marker. Those require sites. Changing those tracking modes would need a history conversion decision. To stop using sites, preserve the old history, pause its schedules and create a separate marker-free medication.

### Corrections and safeguards

The quick button is for a due, unblocked Series or Countdown with a known answer. Missed times, moving intervals, possible duplicate entries within 15 minutes, unresolved amounts, changed targets, response-enabled shares and specialised types keep the review path. Use the on-time choice for an eligible missed dose only when that is the actual event time. A missed item remains a separate occurrence.

The temporary message offers Review and, for the latest eligible completion, Undo. The latter reopens the reminder. A later change or restart ends immediate undo. Today also has a Recent phone replies shortcut when a phone response has been recorded. For an eligible recent reply, **Undo…** opens the record and asks before reopening just its reminder. This second path is limited to matching fixed Series records without a placed site, edits, notes, linked follow-ups or a sharing history for the medication. It never restores an older copy of the entire app. Editing the actual record remains available. For eligible fixed Series records, Delete record → Reopen reminder → Confirm delete is a separate correction path. Read the confirmation before deleting. Course and rotation progress are never silently rewound by deleting a record. An edit cannot recall another device's copy.

Recent replies keeps up to 60 references on this device and displays the three latest matching responses in 24 hours with an option to expand all remaining replies. It records successful local phone replies and one-tap completions. The original history remains authoritative. Successful shared reports and delivery receipts have their own Activity and review screen.

### Wording

The Body selector, Classic settings, calendar and reminder controls, accessibility labels, help, reports, backup messages, Android widget and other visible medication controls now use medication wording. Saved names, backup keys, filter values, internal group IDs, ARIA roles and Apple App Groups keep their meaning. A previous custom name containing “group” can still appear. The remaining product question is whether to put Water, observations and general tasks in a Routines section within Medications or give them a separate destination. Start with a section and preserve the existing records.

## Phone action review

See NOTIFICATION-REVIEW.md for the per-event options and prior notification changes. Tapping the alert itself is navigation. Swiping away an alert has no completion effect. Use Resend notification on an open local occurrence to recover a dismissed alert.

The pinned Capacitor Android implementation uses PendingIntent.getActivity for each action. Jabbity's action registration requests foreground handling and authentication for iOS. A successful action can already save without an extra form, but the app can come forward. No background-only claim is made for this release or for the installed web app.

| Event | Current action | Proposed handling without opening the app |
|---|---|---|
| Due personal dose, application or task | Complete, snooze or skip, subject to validation | Start with fixed personal times. Record now only when identity, time, amount, permission and schedule revision still match. Provide Undo after an actual save. |
| Reminder for a review | Mark reviewed, snooze or skip | Good candidate. A review never creates a medication entry. |
| Snooze | Next configured delay | Start here. Reschedule exactly one occurrence. Open review if the delay crosses another time. |
| Skip | Skip this occurrence | Support a simple fixed occurrence first. Keep a circuit skip in review because it changes the next site. |
| Missing site | Save the activity with placement pending when allowed | Finish the same entry on Body. Never create a second completion. |
| Variable amount, observation needing details, rolling schedule, circuit, tally or course change | Use current type-specific actions and review controls | Open the relevant editor until the native code can reproduce every applicable validation and write atomically. Do not guess an amount from free text. |
| Shared report, possible duplicate, stale action or locked profile | Confirm actor and target or navigate to the current state | Require review or authentication. A delivery acknowledgement cannot establish that someone took a dose. |

For a future Android build, use an explicit non-exported receiver and an authenticated, single-use action bound to profile, occurrence, revision, action and time. Save exactly once through one authoritative writer shared with the app. If protected storage is unavailable, show “Waiting for unlock” and retain a pending action with its original timestamp. Recheck identity, mute, access, recent records and target on unlock. Only show “Recorded” after durable success. A pending action must not erase the reminder. Use the corresponding native notification delegate on iPhone. Verify locked and unlocked phones, force-close, reboot, stale alerts, two alarms at the same time, lost storage and offline revocation before enabling.

Platform references

- https://developer.android.com/develop/ui/compose/notifications/create-notification
- https://developer.android.com/reference/android/app/Notification.Action.Builder
- https://capacitorjs.com/docs/apis/local-notifications
- https://developer.apple.com/documentation/usernotifications/handling-notifications-and-notification-related-actions

## Three-device rehearsal before remote scheduling

Use disposable profiles, the same test service and a fictitious task. Keep a separate reminder method for real medication. The current protected child profile has a restricted menu. It cannot be treated as a full recipient account for a second device. Family membership alone grants no automatic remote medication access. Test the protected profile and the separate recipient flow independently.

1. On parent A create a sample profile and one test task. Add a second private task. Verify the correct owner in Today. On the same installation check a protected child's profile isolation, schedule visibility and independent export separately. Record any unavailable controls.
2. For the delivery test use parent A as the owner, parent B as a second device and a disposable independent recipient on the third device to simulate a child's replies. Do not give a real child adult credentials. In More → People and sharing → Share with a device, pair both ways with each recipient separately and compare both safety codes in person. Never share recovery keys.
3. Share only the sample medication under a test alias. Start parent B read-only. For replies select the whole medication, event time and amount, then Allow reminder replies and Review before sharing. Check Shared with me on the recipients. A private item, notes, coordinates or other people's details must never appear.
4. Verify a reply from the third device. Refresh the owner and then the other recipient. Compare the actor, actual time, amount, pending site, outstanding alert and delivery state on each. Record when each device received the update. An unreachable device has unknown status.
5. Disconnect one device. Use the same sample turn to test two independent reports after enabling responses for the second parent. Reconnect and retry. Check for one canonical completion with a conflict for review. Repeat with a witness confirming somebody else's event. A witness report must not become another administration.
6. Repeat for snooze, skip, a stale alert, a pending marker, a cold restart and a withdrawn grant. Verify queued replies cannot regain revoked access. Check Activity and review. Stop testing if identity, duplicate handling or alert status is unclear.

Suggested next design: choose **For whom?** before entering the schedule, show the target name on every step, preview local times and affected devices, then submit a proposal. Only a named manager with a separate schedule permission could publish directly. Track proposed, accepted, delivered, scheduled locally and failed independently. Leaving a family or withdrawing permission must block new changes. The third-device proxy test cannot validate child onboarding or supervision.

## Optional appointments and costs

Keep this off by default and separate for each person. Start with private tasks for booking, appointment date and location, follow-up, bill due and claim status. Keep provider names, notes, invoice amounts and attachments out of shared medication views and lock-screen text by default. Separate access to dates, clinical details and money. No financial account connection is needed.

Jabbity already offers a one-way calendar file export for eligible reminders. It creates a portable unencrypted copy, which may sync outside Jabbity and cannot be withdrawn by revoking a share. For appointments, start in Jabbity only. If requested later, offer a user-reviewed, single-event handoff with the generic title “Appointment” and times only. Avoid background calendar reading or two-way sync until conflict resolution, cancellation, privacy and calendar ownership have been agreed.

- https://developer.android.com/identity/providers/calendar-provider
- https://developer.apple.com/documentation/eventkit/accessing-calendar-using-eventkit-and-eventkitui
