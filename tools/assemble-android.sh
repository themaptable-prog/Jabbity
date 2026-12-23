#!/usr/bin/env bash
# Assemble, but never sign or publish, the Android release. Retry only dependency
# service failures. A compiler/test failure always stops the release.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
node tools/ci-gradle.mjs configure
cd android
chmod +x gradlew
log="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/jabbity-gradle.log"
mirror='https://maven-central.storage-download.googleapis.com/maven2/'
central='https://repo.maven.apache.org/maven2/'

for attempt in 1 2 3; do
  # Google's documented Central mirror is a shared dependency cache. Fall back
  # to canonical Central for a mirror outage or a dependency not yet mirrored.
  export JABBITY_MAVEN_CENTRAL="$mirror"
  if (( attempt == 2 )); then export JABBITY_MAVEN_CENTRAL="$central"; fi
  echo "Android build attempt $attempt/3; Maven Central: $JABBITY_MAVEN_CENTRAL"
  if ./gradlew --no-daemon --max-workers=2 :app:assembleRelease 2>&1 | tee "$log"; then
    exit 0
  fi
  if (( attempt == 3 )); then exit 1; fi
  if ! grep -Eiq 'Received status code (429|502|503|504)|HTTP (429|502|503|504)|Too Many Requests|Connection reset|Read timed out|connect timed out|Temporary failure in name resolution' "$log"; then
    # Mirror lag can show up as a missing dependency. Retry that case against
    # canonical Central, but don't retry ordinary build or compilation failures.
    if (( attempt != 1 )) || ! grep -Fq "$mirror" "$log" || ! grep -Eiq 'Could not find [^ ]+:[^ ]+' "$log"; then exit 1; fi
  fi
  delay=$((attempt * 60))
  echo "::warning::Transient dependency-download failure; retrying in ${delay}s with alternate Central repository."
  sleep "$delay"
done
