# Jabbity notification review

**v2027.01.02.1 · 2 January 2027 · Source release candidate**

## What changed

The previous source used private wording by default for protected profiles, sent generic shared alerts and reused one ID for incoming updates. Calendar alarms also instructed the reader to open Jabbity. These were separate paths. This review covers the saved v2026.12.30.4 app source from the pilot package. An installed APK, its system settings and the live repository were unavailable for comparison.

Open **More → Phone alerts**. When there is an affected reminder or report, the setup banner takes you to the next control and highlights it. Enable it or use the adjacent choice to keep it off. The app remembers that answer for the profile. Revisit Phone alerts to change it. Resolve one issue at a time. A registration or queue error still needs a retry.

| Setting | New default and upgrade behaviour |
|---|---|
| Phone alerts | Use existing system permission for the active profile. Request missing permission from the setup control. Respect saved Off and medication mutes. |
| Precise alarms | Use when Android allows it. The banner offers setup or acceptance of less precise timing. |
| Medication details | On, including newly opened protected profiles. An existing hidden setting stays hidden pending the user's choice. Hiding details also replaces direct replies with review. |
| Reply controls | On where the target, permission and amount allow them. If button registration fails, retry through Phone alerts. |
| Shared reminders | On for eligible shares unless previously switched off. A child profile cannot browse other people's shares. |
| Shared reports needing review | On for actionable reports such as possible multiple doses and failed application. |
| Routine sharing updates | Off to keep everyday parent and child confirmations quiet. Enable on each receiving device in Phone alerts. Transport acknowledgements stay silent. |

**Privacy.** A detailed alert passes readable medication information to the device notification system. Lock-screen previews, connected watches and notification history may expose it. Check the phone's preview settings. Jabbity cannot override their visibility. No private notes, keys or internal record IDs are needed in the alert text. The update does not add a cloud reminder service.

## What an alert should tell you

A fictional example of the expanded content for a local reminder follows. The amount is a configured value, never a recommendation.

> **Alex · Sample medication**  
> Take dose · 1 tablet · 08:10  
> Label · Morning  
> Amount · 1 tablet  
> Due · 2 Jan 2027, 08:10  
> Originally · 2 Jan 2027, 08:00  
> Snooze · 30 min  
> **Taken now** · **Snooze** · **Skip**

The compact line prioritises action, amount and effective time. Expanded text gives the available target, original time after a change, missing input and next snooze. Personal profile names appear when there are multiple profiles. A shared alert uses the approved alias and sender. The current sharing format does not supply a reliable application type or site for every future turn. Jabbity uses **Report done** when appropriate and never substitutes an unrelated record's site.

## Event and response inventory

These are the implemented choices. A plain tap opens the matching item when it is still available. Expand the alert for quick actions. The operating system controls button visibility. Swipe dismissal leaves the occurrence unanswered. Local actions may bring Jabbity forward and wait for unlock or an open editor to finish.

| Event | Expanded actions or destination | Effect |
|---|---|---|
| Dose due | Taken now, Snooze, Skip | Records the configured amount and actual reply time if safe. Use More → Notification completion to choose scheduled time or review. |
| Application due | Applied, Snooze, Skip | Records the application. If placement is required the original entry remains available for placement. |
| Observation or task | Record or Complete, Snooze, Skip | Records the activity. Open the item to supply additional information. |
| Scheduled-time or review preference | Taken on time, Applied on time or Review & save, plus Snooze and Skip | Only eligible actions use the scheduled time. Other cases open for review. Changing the preference invalidates old completion shortcuts. |
| Series without an application label | Complete, Snooze, Skip | Creates one entry. Required site placement can follow on the same entry. |
| Circuit | Complete site, Snooze, Skip site | Completing records the current site. Skipping advances the rotation without recording a use. |
| Countdown | Complete step, Snooze, Skip | Only completion consumes a step. |
| Tally | Record amount, Snooze, Skip | Applies the configured amount once. Skip adds nothing. |
| Variable amount or required input | Enter amount, Snooze, Skip | Opens entry for the exact occurrence. No quantity is inferred. |
| Medication, marker or record follow-up | Mark reviewed, Snooze, Skip | Review closes the follow-up without creating a dose. A linked activity reminder follows the activity rules above. |
| Changed, blocked or hidden target | Review reminder | Review the earlier turn or current target. An obsolete tap may fall back to the agenda. |
| Moved, snoozed or repeat occurrence | Same eligible actions as the underlying item | One alert per occurrence. Snooze uses the schedule, medication, profile or 10-minute default in that order. A custom delay or overlap opens review. |
| Missed, dismissed or late occurrence | Tap its time in Due or Missed. Choose an eligible on-time entry, now, another actual time, snooze, skip or Resend notification | Resend is for open local occurrences. It keeps the due time. Moving a reminder changes its schedule. Recording a time changes history. |
| Pending marker or skipped-item review | Open For review or Place markers | Finish the existing entry or review the skip. No separate repeat notification is generated solely for missing placement. |
| Shared turn with response access | Report done, Snooze, Skip | Opens confirmation addressed to that sender and turn. Choose who acted. Sending still requires confirmation. |
| Shared turn needing owner input | Review, Snooze when available, Skip | Owner supplies the amount or site. Without a permitted delay the shortcut is omitted. |
| Shared turn without preset snooze | Report done, More options, Skip if actionable | The full view offers I gave or took it, Confirm someone else did it, eligible Taken on time and permitted skip or snooze. |
| New or revised share, withdrawal | View changes when routine alerts are enabled | Shows sender, approved alias where available, time, shared count, latest permitted details and open reminder where available. Withdrawal leads to delivery status. Read-only access grants no response. |
| Received completion, observer report, skip or snooze | Review reports | Shows reporter, action, time, available amount and application status. A confirmed observation can complete an open turn. It does not count as another independent administration. |
| Applied, Already answered or Needs review outcome | Review reports | The first two are routine. Needs review is actionable. A receipt alone does not prove completion. Review an issue before clearing it. |
| Possible multiple doses | Review reports | One completion remains recorded. Check the independent reports, then confirm Same event confirmed, Multiple administrations reported, Incorrect report or Still uncertain. A decision changes review status only. |
| Test alert | Alert settings, Test again | Schedules a test 15 seconds ahead. Never adds activity. |

**Scope and safeguards.** Use the exact reminder for custom time, changed amount, place now, schedule exceptions and deletion. Deleting one occurrence and deleting a series stay in the app with separate confirmation steps. A recent similar medication entry, shared administration access, a changed site or amount, or an invalidated occurrence may require review. Actions do not guess who gave a dose. When disconnected, check with the people involved before recording. A device may still show an old alert until its next successful reconciliation.

## Other surfaces and automation recommendations

| Event or surface | Current behaviour and recommended policy |
|---|---|
| Device unreachable, retry, receipt or background check | Delivery status shows progress and allows retry. Keep routine confirmations quiet. A future optional alert could offer Retry and View status after repeated failures. Never interpret delivery as administration. |
| Missed escalation, unfinished placement or low stock | In-app review. A future opt-in alert could offer Review time, Place marker or Recount respectively. Suppress it as soon as the matching item is resolved. |
| Family invitations, verification code, backup and app update | In-app flows or verification email. Keep authentication, approval, restore and installation explicit. Never put codes or keys in Jabbity alerts. |
| Widgets | Display a snapshot and open the relevant app view. Do not count a glance or a tap on the body as a response. |
| Browser and Home Screen web app | In-app agenda and calendar export. Save calendar file offers Export with details or Export times only. These files are unencrypted static copies of up to 30 upcoming events. A calendar can sync them. Edits, cancellations and actions do not flow back. Previously imported calendar alarms need removal in that calendar. |
| Free-text replies and automation | Use validated actions for amounts, dates and identity. Do not let a typed message, a timeout, a dismissed alert or an acknowledgement create a dose. |

## Remaining device checks

1. Upgrade the signed Android app in place with a separate backup and sample data. Check profile, records and queue. Try permission denied, grant, exact alarms off, explicit opt-out, relaunch and settings recovery.
2. Lock the phone, expand simultaneous alerts for two people, answer one and verify the other remains. Test cold start, app closed, restart, time-zone changes, snooze steps and a missed on-time entry.
3. Dismiss and resend. Try an old action after changing a dose, site or time. Confirm one entry after repeated taps. Place a missing marker without creating another record.
4. Pair two disposable devices. Check observer versus independent reports, offline conflict, withdrawn access and routine updates off and on. Verify lock-screen and wearable privacy. Repeat on a signed native iPhone build.
5. Check queue coverage under Phone alerts. The native queue holds up to 60 upcoming occurrences across enabled profiles and shares. Reopen before coverage runs out. Foreground sync can post new update notices. The existing Android background job can retract stale alarms but cannot guarantee a new review notification while closed. Retain a separate reminder method during validation.

Android supports up to three action buttons. iPhone surfaces may expose fewer. The app uses the body tap for the full context. Native project generation and simulated bridges cannot establish real lock-screen behaviour.

- [https://developer.android.com/develop/ui/compose/notifications/create-notification](https://developer.android.com/develop/ui/compose/notifications/create-notification)
- [https://developer.apple.com/documentation/usernotifications/unnotificationcategory/actions](https://developer.apple.com/documentation/usernotifications/unnotificationcategory/actions)
- [https://capacitorjs.com/docs/v8/apis/local-notifications](https://capacitorjs.com/docs/v8/apis/local-notifications)
