// Release dates follow the project owner's calendar, even on a UTC runner.
// Building the same commit must never assign a second release number.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const read = file => readFileSync(file, 'utf8');
const writeJSON = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const constant = /^const APP_VER = '[^']+';$/m;

export function localReleaseDate(at = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const fields = Object.fromEntries(formatter.formatToParts(at).map(({type, value}) => [type, value]));
  return [fields.year, fields.month, fields.day].join('.');
}

export function releaseInfo({version, build}) {
  const match = /^(\d{4})\.(\d{2})\.(\d{2})\.([1-9]\d*)$/.exec(version);
  if (!match) throw Error('Use a release date and number such as 2026.12.20.1');
  const [, year, month, day, revision] = match;
  const date = year + '-' + month + '-' + day;
  const at = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(+at) || at.toISOString().slice(0, 10) !== date || !Number.isSafeInteger(+revision))
    throw Error('Invalid release date or revision');
  if (!Number.isInteger(build) || build < 1 || build > 2100000000) throw Error('Invalid build number');
  // Apple marketing versions and npm use three numeric parts.
  const packageVersion = [+year, +(month + day), +revision].join('.');
  return {version, build, packageVersion, date:version.slice(0, 10), revision:+revision};
}

export function nextRelease(current, date = localReleaseDate()) {
  const previous = releaseInfo(current);
  if (date < previous.date) throw Error('Release date must not precede the current version');
  const revision = date === previous.date ? previous.revision + 1 : 1;
  return releaseInfo({version:date + '.' + revision, build:previous.build + 1});
}

export function projectRelease() {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const release = releaseInfo(pkg.jabbityRelease);
  const {packageVersion, version} = release;
  if (pkg.version !== packageVersion || lock.version !== packageVersion || lock.packages[''].version !== packageVersion ||
      read('app/base.js').match(constant)?.[0] !== "const APP_VER = '" + version + "';") {
    throw Error('Release metadata differs. Run node tools/release.mjs sync and npm run build.');
  }
  return release;
}

function update(advance) {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const source = read('app/base.js');
  if (!constant.test(source)) throw Error('Expected APP_VER in app/base.js');
  const {version, build, packageVersion} = advance ? nextRelease(pkg.jabbityRelease) : releaseInfo(pkg.jabbityRelease);
  pkg.jabbityRelease = {version, build};
  pkg.version = lock.version = lock.packages[''].version = packageVersion;
  writeJSON('package.json', pkg);
  writeJSON('package-lock.json', lock);
  writeFileSync('app/base.js', source.replace(constant, "const APP_VER = '" + version + "';"));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = process.argv[2] || 'show';
  if (command === 'next' || command === 'sync') update(command === 'next');
  else if (command !== 'show') throw Error('Use show, sync or next');
  console.log('v' + projectRelease().version);
}
