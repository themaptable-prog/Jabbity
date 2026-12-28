# Jabbity Cloudflare checklist

Use this for first setup and every later update. Run one environment at a time. Start with **stage** and fabricated data. The original log, timing, Android releases, local accounts and encrypted files work without this service.

Use the Cloudflare login that owns the **themaptable.com** zone. The login is only for the operator. Jabbity uses device codes. It has no registration form, email integration, email binding or recipient directory. Do not add Gmail credentials. Leave the other Workers, email sender bindings, Email Routing, nameservers, apex, wildcard routes, MX, TXT, SPF, DKIM and DMARC records alone. No new sender is required.

| Resource | Staging | Production after approval |
| --- | --- | --- |
| Worker | jabbity-relay-stage | jabbity-relay-production |
| D1 | jabbity-stage | jabbity-production |
| HTTPS API | jabbity-stage-api.themaptable.com | jabbity-api.themaptable.com |
| Allowed HTTPS web origin | https://jabbity-stage.themaptable.com | https://jabbity.themaptable.com |
| Local config | wrangler.stage.toml | wrangler.production.toml |

The native clients use their bundled origin. The two web origins are choices for isolated deployments. The script does not create a frontend or change GitHub Pages. The Android pilot can run before a web hostname exists. Keep any existing Pages site and its installed app data intact. A different hostname gets separate storage. Move data with a verified export. Do not allow a shared hosting origin used by unrelated apps.

## Automatic installer for Windows

The v2026.12.28.6 installer includes the v2026.12.28.3 application. Its default run configures both environments on themaptable.com. Run it under your usual Windows user account. A single invocation can make live changes after its checks pass.

~~~powershell
.\Jabbity-Setup-v2026.12.28.6.ps1
~~~

1. The installer checks the embedded package, Node.js 24 or later and the pinned Cloudflare tools. Every run tests the relay, rehearses both D1 migrations and runs each Worker locally before signing in. The default installer and -Local do not install the app packages, Playwright or its test browsers. Browser-based app tests remain in tools/check-mobile.sh for the Android release. Cloudflare may open your existing browser for account authorization.
2. It reuses the dedicated jabbity-themaptable Wrangler session. Approve the browser prompt if Cloudflare needs authentication. Use -RefreshLogin to sign in again. If DNS inspection is denied, the masked prompt takes a token limited to DNS Read on themaptable.com. The installer saves it encrypted for reuse. Do not enter a password or global API key.
3. It checks ownership, migrations, bindings and DNS conflicts in both environments. Unknown existing resources require manual investigation. It creates separate random pilot keys when needed. Windows protects these and any DNS token under the current user. Only encrypted credential files are stored in the local Jabbity configuration folder. Never share that folder.
4. It takes database recovery bookmarks and records Worker versions before updates. It deploys staging and tests authenticated delivery, separation, receipt retries, backup and removal with disposable data. Production is attempted only after fresh automated staging verification. The installer checks production independently and leaves working keys intact on reruns. Stopping after a partially successful run never rolls back the database automatically.
5. Successful installation is a service check. Physical device testing, independent security review and dashboard policy checks including rate limits remain unconfirmed. Keep separate reminders during testing and use sample data. Check STAGES.md for the device tests. This script does not publish a GitHub release or update a phone.

To access the production pilot key on the original Windows profile, run the following privately. Add -Stage for the staging key. Keep the secret in a password manager and use it only as the pilot key in Jabbity. Individual account encryption keys stay separate.

~~~powershell
.\Jabbity-Setup-v2026.12.28.6.ps1 -ShowPilotKey
~~~

Use -Report for the most recent failure, -Test for the simulated deployment checks only and -Export for a clean source folder. The -Offline switch starts the separate browser app. No automatic chat or email reports are sent. The menu and command descriptions below apply only to the manual manager in the exported source.

## Running from the exported project on Windows

The following menu numbers apply to Jabbity-Cloudflare.ps1 inside the exported project.

For the first installation and each update, extract the **entire folder**. Open PowerShell in the Jabbity directory containing package.json. Launch the menu with this command.

~~~powershell
.\Jabbity-Cloudflare.ps1
~~~

Or double-click **Jabbity-Cloudflare.cmd**. It invokes the same PowerShell file and waits at the end so its result stays visible. Windows PowerShell 5.1 and PowerShell 7 are supported by the launcher. If your computer restricts local scripts, follow its signing or approval policy. The script does not change it. Node.js 24 or later and npm are required. If Node is missing, you will be offered its LTS installer through Windows Package Manager. Open a new shell afterwards.

**Quick check** — Run this from the extracted folder. It needs Node 24 or later. It uses no account credentials and installs no packages.

~~~powershell
.\Jabbity-Cloudflare.ps1 -Mode Test
~~~

Type a menu number and press Enter. PowerShell echoes the selection immediately. At **INPUT REQUIRED**, follow the prompt. Secret entry is masked. While waiting for you the launcher pauses the inactivity timer. During longer jobs expect a named task and an elapsed-time update about every five seconds. The full browser suite also prints the current test and total. A step limit applies to each task. If the manager gives no feedback for 90 seconds outside a prompt, the launcher stops it.

**Check a slow run** — Open a second PowerShell window in the same folder. Use Production in place of Stage for a production run.

~~~powershell
.\Jabbity-Cloudflare.ps1 -Mode Status -Target Stage
~~~

Check the UTC timestamp and task. A snapshot can remain after a crash. If necessary use Ctrl+C in the first window. If a live change may have started, inspect the target with option 1 before retrying. A stopped local process cannot undo a request already received by Cloudflare. To get the current snapshot or last saved review, run this and share only the report text. Never share private JSON, a token, a pilot key or an entire terminal transcript.

~~~powershell
.\Jabbity-Cloudflare.ps1 -Mode Report -Target Stage
~~~

**First run** — Choose **2**, then **1** for staging. You can also run the whole guided path directly.

~~~powershell
.\Jabbity-Cloudflare.ps1 -Mode Update -Target Stage
~~~

| Menu | What it does |
| --- | --- |
| 1 · Inspect | Checks the Cloudflare account, zone, domain, DNS, routes, Worker, D1 and migrations. No remote changes. |
| 2 · Setup or update | Runs local checks, shows the deployment plan, waits for approval, creates missing resources, records rollback data, applies migrations, deploys, sets the first pilot key and verifies the service. Running again checks current progress. |
| 3 · Verify | Rechecks the live service with disposable messages and a snapshot. Finish the physical-device and operator checks here. |
| 4 · Local | Runs the app and CLI test suites, Wrangler local D1 migrations, deployment dry run and local Worker smoke tests. No Cloudflare credentials or deployment. May download dependencies. |
| 5 · Progress | Reads this computer's saved checklist for this environment and revision. |
| 6 · Report | Displays the latest copyable report for the selected environment. |
| 7 · Rollback | Requires a recorded previous Worker version, unchanged current version and explicit operator confirmation. Leaves D1 data untouched. |
| 8 · CLI tests | Simulates deployment, rollback and safety checks with no live Cloudflare requests. |

### What to type and what to save

- **INSTALL** confirms a named local dependency installation. The launcher checks package versions and installs locked dependencies when needed. Allow time for two browser engines and the app tests. A successful full local check is reused for the same revision. Each deployment repeats the Worker rehearsal.
- **Cloudflare API token** is an alternative to browser login when using -Auth Token. Open https://dash.cloudflare.com/profile/api-tokens using the account that owns the zone. Create a custom token for the intended account and zone. Use Workers Scripts Edit, D1 Edit and Account Settings Read on the account, plus Zone Read, DNS Read and Workers Routes Edit on the zone. Choose a short expiry. Copy the token alone into the hidden prompt. It is never saved by the launcher. Save it in your password manager if reusing it. Do not enter a password, login email or global API key.
- **Account and database** are discovered automatically. Compare the last six characters shown locally with your Cloudflare dashboard. A matching existing database on a new computer requires the explicit adoption phrase. Stop if you cannot confirm ownership.
- **Pilot key** is shared between the dedicated Worker and the pilot devices. On first setup you can supply your own securely generated 43-character base64url key or request a new one. Generation displays the secret once in the terminal. Use a private terminal with no transcripts or screen sharing. Save the key in your password manager under the environment name. The launcher requires you to paste it again before deployment. Existing keys are checked and preserved. Use different keys for staging and production. Keep personal encryption keys separate. A lost deployed key cannot be retrieved by this tool.
- **DEPLOY stage** is the exact staging confirmation. Production has a separate confirmation and requires completed staging checks for the same revision and account, plus operator confirmation of independent review. Press Enter at confirmation prompts to pause. No first-time production override exists.
- **DEVICES PASS** and **CHECKS PASS** are your sign-offs. Only enter them once the corresponding tests are complete. Leave blank to pause and return with option 3. Verify rate limiting on the exact hostname, disabled logging, other services and mail in the dashboard. Tests verify DNS and route consistency. They do not deliver test emails or modify unrelated applications.

### What to send back to this chat

If the launcher says **REVIEW**, stop and paste only the text between **COPY FOR CHAT** and **END REPORT**. The report contains the build, environment, step, issue category, numeric status codes when available, attempted operations and a question. It is generated from known labels. No automatic chat connection is used. Avoid sending terminal transcripts, screenshots, account identifiers, API responses, keys or private state. **PAUSED** means outstanding manual checks. **STOPPED** means you cancelled. **PASSED** applies to the selected command only.

Your Windows records are under the following folder. The launcher prints the actual location on your system.

~~~text
%LOCALAPPDATA%\Jabbity\Cloudflare\themaptable.com\
~~~

Keep the two private JSON files outside Git. They contain account and resource IDs, recovery bookmarks, version history, a pilot key fingerprint and sign-off dates. They do not contain the API token or usable pilot key. Keep a private copy for rollback. Files ending in **-for-chat.txt** are the shareable reports. If the launcher can confirm the earlier process has exited, it will offer to clear its old run marker. Type **RETRY** only once you know the old run is closed. Leave operation.lock alone if a process may still be active.

A failure after a write can leave that change in place. Use inspection before retrying. If a hostname, wildcard, binding or table is unexpected, the launcher stops for review. It does not delete conflicting resources, clear a DNS record, perform a database rewind or silently rotate a key. New custom domains may take time to serve HTTPS. Use Verify again after checking the hostname and certificate. A failed first deployment has no previous Worker to roll back to.

### Resuming and promoting

~~~powershell
.\Jabbity-Cloudflare.ps1 -Mode Status
.\Jabbity-Cloudflare.ps1 -Mode Verify -Target Stage
.\Jabbity-Cloudflare.ps1 -Mode Report -Target Stage
~~~

Only after completing staging and independent security review, start production with the following command. It always asks again before changing live resources.

~~~powershell
.\Jabbity-Cloudflare.ps1 -Mode Update -Target Production
~~~

Exit codes are 0 for success, 1 for review, 2 for cancellation and 3 for outstanding manual checks. The launcher has no unattended consent flag. The Worker and D1 are the only deployment targets. GitHub Pages, Android signing, iPhone distribution and Cloudflare email are separate operations.

## Manual alternative and reference

The remaining commands document the individual steps for operators who prefer Wrangler directly. **Choose one process.** The guided launcher uses its own private checklist and temporary configuration. You do not need to run the manual commands after using it. The earlier check.mjs tracker has separate records and cannot approve a production run in the launcher.

### Manual progress tracking

Use PowerShell 7 and Node.js 24 from the repository root. Each code block shows commands to copy. Stop on any command failure. Check the output before marking each step. Use the same shell for the remaining steps.

~~~powershell
$Target = 'stage'
$DbName = "jabbity-$Target"
$Cfg = "wrangler.$Target.toml"
$env:WRANGLER_SEND_METRICS = 'false'
Set-Location cloud
node check.mjs status $Target
~~~

Run the status command again whenever you resume. The tracker writes only timestamps to a local, ignored JSON file keyed by release, environment and a digest of the web build, checklist, Worker, config template and migrations. A different build starts a new checklist. Step 6 is signed off by automated tests only. The checklist does not enforce deployment permissions or modify live services by itself. Save the previous Worker version and database bookmark in a private release record. Never paste account IDs, keys or personal data into a public issue.

## 1 · Verify isolation

~~~powershell
npx --yes wrangler@4.177.0 login
npx --yes wrangler@4.177.0 whoami
npx --yes wrangler@4.177.0 d1 list
~~~

Open https://dash.cloudflare.com/ and confirm the selected account owns the intended zone. If several accounts are available, use the matching account ID for this shell only.

~~~powershell
$env:CLOUDFLARE_ACCOUNT_ID = Read-Host 'Account ID for the zone'
~~~

Inspect Workers & Pages, domain routes and DNS. Check for an existing app or a wildcard using the proposed API hostname. Stop if there is any ambiguity about ownership or routing. On an update confirm the Worker and D1 IDs match the private record. On first setup the API hostname must be unused. The custom domain is created by the Worker deployment. Never approve replacing a route belonging to another app.

**First setup only**, create the dedicated database if absent. If Wrangler offers to edit an existing configuration, decline. The tracker creates its own configuration.

~~~powershell
npx --yes wrangler@4.177.0 d1 create $DbName
~~~

**All runs**, copy the UUID from the D1 listing in this account. This command fails on a conflict with an existing config. Review any difference before replacing the local config.

~~~powershell
$DbId = Read-Host 'Dedicated Jabbity database UUID'
node check.mjs config $Target $DbId
Get-Content $Cfg
node check.mjs done $Target 1
~~~

## 2 · Review and rehearse

Run from cloud. Install the app dependencies and browser engines if missing. Use a clean checkout for the build. If Windows does not provide both browser engines, run the full suite on a Linux development machine before promotion. Keep all diagnostic outputs private.

~~~powershell
Push-Location ..
npm ci
npm run build
git diff --exit-code -- sw.js
npx playwright install chromium webkit
npm test
Pop-Location
npx --yes wrangler@4.177.0 d1 migrations list DB --local --config $Cfg
npx --yes wrangler@4.177.0 d1 migrations apply DB --local --config $Cfg
npx --yes wrangler@4.177.0 deploy --dry-run --config $Cfg
~~~

Read every pending SQL migration. Use additive changes compatible with the previous Worker and client. Never edit a migration already applied. Match the dry run binding, allowed origin and domain to the table. Keep observability and traces disabled. No R2 bucket, cron service outside this Worker, mail API key or push subscription is needed. The hourly trigger deletes expired envelopes only.

For a local relay rehearsal, create an ignored temporary development key and run the local Worker. Use a new key for staging. These commands are for local testing only. Stop the server with Ctrl+C after the smoke test. Keep the local test configuration away from deployment commands.

~~~powershell
node check.mjs config local
node -e "require('node:fs').writeFileSync('.dev.vars.local', 'PILOT_KEY='+require('node:crypto').randomBytes(32).toString('base64url'),{flag:'wx'})"
npx --yes wrangler@4.177.0 d1 migrations apply DB --local --config wrangler.local.toml
npx --yes wrangler@4.177.0 dev --local --config wrangler.local.toml --env-file .dev.vars.local --ip 127.0.0.1 --port 8989
~~~

In a second PowerShell from the repository root run the following. Keep the key out of shell history.

~~~powershell
Set-Location cloud
$env:JABBITY_PILOT_KEY = (Get-Content .dev.vars.local -Raw).Split('=')[1].Trim()
try { node check.mjs smoke local } finally { Remove-Item Env:JABBITY_PILOT_KEY }
~~~

Return to the first shell and record the result.

~~~powershell
node check.mjs done $Target 2
~~~

## 3 · Record the rollback point

On an existing Worker save the last healthy **version ID** from deployment history. A deployment ID is different. On first setup record that there is no prior version. In both cases record the D1 bookmark before applying SQL.

~~~powershell
npx --yes wrangler@4.177.0 deployments list --config $Cfg
npx --yes wrangler@4.177.0 d1 time-travel info DB --config $Cfg
~~~

Skip the deployments command when no Worker exists. Stop if a required recovery point cannot be retrieved. Record scope, previous release, UTC time and rollback owner.

~~~powershell
node check.mjs done $Target 3
~~~

## 4 · Apply the remote migration

~~~powershell
npx --yes wrangler@4.177.0 d1 migrations list DB --remote --config $Cfg
npx --yes wrangler@4.177.0 d1 migrations apply DB --remote --config $Cfg
npx --yes wrangler@4.177.0 d1 migrations list DB --remote --config $Cfg
npx --yes wrangler@4.177.0 d1 execute DB --remote --config $Cfg --command "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('packets','snapshots')"
node check.mjs done $Target 4
~~~

Expect both table names and zero pending migrations. No inspection of message bodies is needed.

## 5 · Deploy only the selected Worker

~~~powershell
npx --yes wrangler@4.177.0 deploy --config $Cfg
~~~

First setup or deliberate rotation only, generate a 43-character random base64url pilot key in a password manager using at least 32 random bytes. Use different secrets for each environment. Paste only into the secure Wrangler prompt. The data endpoints deny access until configured. Setting a secret creates a new Worker version. Routine updates preserve it.

~~~powershell
npx --yes wrangler@4.177.0 secret put PILOT_KEY --config $Cfg
~~~

~~~powershell
npx --yes wrangler@4.177.0 secret list --config $Cfg
npx --yes wrangler@4.177.0 deployments list --config $Cfg
~~~

Verify the custom hostname, TLS certificate, D1 binding, cron, secret name, disabled Workers Logs and tracing, and absence of Logpush, third-party logging and request body capture. Set a suitable rate limit on this exact API hostname under the zone's security controls before distributing access. Check limits and usage during a pilot. The pilot key is a shared admission control. Every pilot device needs it. It cannot decrypt records. A leaked key permits abuse of the relay and should be rotated. Do not distribute it publicly or put it in the app bundle. Set a budget before any broader release.

~~~powershell
node check.mjs done $Target 5
~~~

## 6 · Run the live smoke test

This explicitly sends random test bytes, removes the message, writes a temporary snapshot, reads and removes it. It checks origin rejection, incorrect credentials, idempotency and mailbox separation. Avoid recording a terminal session containing secrets.

~~~powershell
$env:JABBITY_PILOT_KEY = Read-Host -MaskInput 'Pilot key for the selected environment'
try { node check.mjs smoke $Target } finally { Remove-Item Env:JABBITY_PILOT_KEY }
node check.mjs status $Target
~~~

Expect PASS and DONE 6. Public health checks are available at https://jabbity-stage-api.themaptable.com/v1/health and, after production setup, https://jabbity-api.themaptable.com/v1/health. Expect protocol 1 with the chosen environment. Health alone cannot verify the database.

## 7 · Test real devices

Use STAGES.md and two or three independent test accounts. Confirm permissions, correct foreground receipt, reconnect, duplicate reports, withdrawal, missed notifications and encrypted restore. Test both mobile platforms. A web app on an iPhone does not have the bundled native local alarm bridge. Check the original Android app still updates and the ordinary log remains usable offline.

~~~powershell
node check.mjs done $Target 7
~~~

## 8 · Close the change or roll back

Verify unrelated apps, domain email and original routes against the baseline. Record the result and deployment version. No test email is required from Jabbity. Only approve production after independent security review and device testing. For production repeat steps 1–8 from a fresh shell with the target set to **production**. Use new synthetic profiles for that environment.

~~~powershell
node check.mjs done $Target 8
node check.mjs status $Target
~~~

**If anything fails**, stop promotion. Turn off foreground sync on test devices. Preserve encrypted exports. For an existing deployment, verify that the previous version still understands the current schema and bindings, then roll back that Worker only. Recheck the secret and routes, repeat the smoke test and reconcile any changes queued during the outage. On a first deployment disable the dedicated route or remove the pilot secret instead of selecting another app.

~~~powershell
$Previous = Read-Host 'Previously healthy Worker version ID'
npx --yes wrangler@4.177.0 rollback $Previous --config $Cfg
~~~

A Worker rollback does not undo D1 migrations. Prefer a corrective migration. A database rewind can remove newer messages or return withdrawn data. Pause writers, preserve the current bookmark and get a separate decision before any destructive restore. A restored database still needs the user's private keys for recovery. Keep a record of the incident and repeat all affected checks before restarting.

## References

- https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/workers/observability/logs/workers-logs/
- https://developers.cloudflare.com/workers/wrangler/commands/d1/
- https://developers.cloudflare.com/d1/reference/time-travel/
- https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/
