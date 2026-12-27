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

## How to track progress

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
