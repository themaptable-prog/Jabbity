// CI only: keep Gradle dependency caches across app-only releases, and make the
// Maven Central endpoint selectable in the generated Capacitor project.
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export function dependencyLock(lock) {
  const copy = structuredClone(lock);
  delete copy.version;
  if (copy.packages?.['']) delete copy.packages[''].version;
  return JSON.stringify(copy, null, 2) + '\n';
}

const central = 'maven { url = uri(System.getenv("JABBITY_MAVEN_CENTRAL") ?: "https://repo.maven.apache.org/maven2/") }';
export function configureCentral(source) {
  // All pinned Capacitor Android templates use a standalone mavenCentral() call.
  // Do not rewrite Google Maven, other repository declarations or dependency versions.
  return source.replace(/^([\t ]*)mavenCentral\(\)[\t ]*(\/\/.*)?$/gm,
    (_, indent, comment) => indent + central + (comment ? ' ' + comment : ''));
}

function* gradleFiles(dir) {
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && !['.gradle', '.git', 'build', 'node_modules'].includes(entry.name)) yield* gradleFiles(path);
    else if (entry.isFile() && entry.name.endsWith('.gradle')) yield path;
  }
}

function configure() {
  let changed = 0, configured = 0;
  for (const dir of ['android', 'node_modules/@capacitor']) {
    for (const file of gradleFiles(dir)) {
      const source = readFileSync(file, 'utf8');
      const next = configureCentral(source);
      if (next.includes(central)) configured++;
      if (next !== source) { writeFileSync(file, next); changed++; }
    }
  }
  // Fail loudly if a future Capacitor update changes its repository syntax.
  if (!readFileSync('android/build.gradle','utf8').includes(central) || !configured)
    throw Error('Android Gradle repository format has changed; review CI Central configuration');
  console.log(`Configured Maven Central in ${configured} Gradle files (${changed} changed).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  switch (process.argv[2]) {
    case 'cache-key':
      writeFileSync('.jabbity-gradle-dependencies.json', dependencyLock(JSON.parse(readFileSync('package-lock.json','utf8'))));
      break;
    case 'configure': configure(); break;
    default: throw Error('Use cache-key or configure');
  }
}
