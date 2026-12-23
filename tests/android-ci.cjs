'use strict';
const assert = require('node:assert/strict');
const {mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync} = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {spawnSync} = require('node:child_process');

(async()=>{
  const {dependencyLock, configureCentral} = await import('../tools/ci-gradle.mjs');
  const lock = JSON.parse(readFileSync('package-lock.json'));
  const next = structuredClone(lock);
  next.version = next.packages[''].version = '2026.1223.999';
  assert.equal(dependencyLock(lock), dependencyLock(next), 'app-only releases reuse Gradle cache');
  next.packages['node_modules/@capacitor/android'].version = '99.0.0';
  assert.notEqual(dependencyLock(lock), dependencyLock(next), 'dependency changes invalidate the key');
  assert.equal(lock.version, JSON.parse(readFileSync('package-lock.json')).version, 'lock file not changed');
  const source = 'repositories {\n    google()\n    mavenCentral()\n    flatDir { dirs "libs" }\n    mavenCentral() // keep comment\n}\n';
  const patched = configureCentral(source);
  assert.equal((patched.match(/JABBITY_MAVEN_CENTRAL/g)||[]).length, 2);
  assert.ok(patched.includes('google()') && patched.includes('flatDir { dirs "libs" }') && patched.includes('// keep comment'));
  assert.equal(configureCentral(patched), patched, 'repeat preparation is idempotent');

  if(process.platform !== 'win32') {
    const folder = mkdtempSync(join(tmpdir(),'jabbity-android-ci-'));
    try {
      for(const dir of ['tools','android','node_modules/@capacitor/test/android','bin']) mkdirSync(join(folder,dir),{recursive:true});
      for(const file of ['ci-gradle.mjs','assemble-android.sh']) copyFileSync('tools/'+file, join(folder,'tools',file));
      for(const file of ['android/build.gradle','node_modules/@capacitor/test/android/build.gradle']) writeFileSync(join(folder,file),source);
      writeFileSync(join(folder,'bin/sleep'),'#!/bin/sh\nexit 0\n',{mode:0o755});
      writeFileSync(join(folder,'android/gradlew'),`#!/usr/bin/env bash
set -eu
printf '%s\\n' "$JABBITY_MAVEN_CENTRAL" >> "$RUNNER_TEMP/attempts"
case "$TEST_MODE" in
  success) exit 0;;
  rate-limit) [[ "$JABBITY_MAVEN_CENTRAL" == *repo.maven.apache.org* ]] && exit 0; echo 'Received status code 429 from server: Too Many Requests'; exit 1;;
  missing) [[ "$JABBITY_MAVEN_CENTRAL" == *repo.maven.apache.org* ]] && exit 0; echo "Could not find a:b:1.0. Searched in $JABBITY_MAVEN_CENTRAL"; exit 1;;
  permanent) echo 'Compilation failed: cannot find symbol'; exit 1;;
  outage) echo 'Received status code 503 from server'; exit 1;;
esac
`,{mode:0o755});
      const mirror = 'https://maven-central.storage-download.googleapis.com/maven2/';
      const canonical = 'https://repo.maven.apache.org/maven2/';
      for (const [mode, status, attempts] of [
        ['success',0,[mirror]], ['rate-limit',0,[mirror,canonical]], ['missing',0,[mirror,canonical]],
        ['permanent',1,[mirror]], ['outage',1,[mirror,canonical,mirror]]
      ]) {
        writeFileSync(join(folder,'attempts'),'');
        const result = spawnSync('bash',['tools/assemble-android.sh'],{cwd:folder,encoding:'utf8',env:{...process.env,RUNNER_TEMP:folder,PATH:join(folder,'bin')+':'+process.env.PATH,TEST_MODE:mode}});
        assert.equal(result.status,status,result.stdout+'\n'+result.stderr);
        assert.deepEqual(readFileSync(join(folder,'attempts'),'utf8').trim().split('\n'),attempts,mode);
      }
    } finally {rmSync(folder,{recursive:true,force:true});}
  }
  console.log('PASS Android dependency cache, generated repository configuration, bounded retries and permanent failure handling');
})().catch(error=>{ console.error(error); process.exitCode=1; });
