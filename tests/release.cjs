'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, copyFileSync, rmSync, readFileSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

(async()=>{
  const {releaseInfo, projectRelease, localReleaseDate, nextRelease} = await import('../tools/release.mjs');
  const first = {version:'2026.12.20.1',build:3};
  assert.equal(releaseInfo(first).packageVersion,'2026.1220.1');
  assert.equal(releaseInfo({version:'2028.02.29.1',build:12}).packageVersion,'2028.229.1');
  assert.equal(localReleaseDate(new Date('2026-12-19T13:00:00Z')),'2026.12.20');
  assert.equal(localReleaseDate(new Date('2026-06-19T13:59:59Z')),'2026.06.19');
  assert.equal(nextRelease(first,'2026.12.20').version,'2026.12.20.2');
  assert.equal(nextRelease(first,'2026.12.20').build,4);
  assert.equal(nextRelease(first,'2027.01.01').version,'2027.01.01.1');
  assert.equal(nextRelease({version:'2026.12.20.9',build:20},'2026.12.20').version,'2026.12.20.10');
  assert.throws(()=>nextRelease(first,'2026.12.19'));
  for (const version of ['2026.02.29.1','2026.12.20.0','2026.12.20.02','2026.1.01.1','2026.12.20']) {
    assert.throws(()=>releaseInfo({version,build:1}));
  }
  const release = projectRelease();
  const folder = mkdtempSync(join(tmpdir(), 'jabbity-date-'));
  try {
    mkdirSync(join(folder,'app'));
    mkdirSync(join(folder,'tools'));
    for (const file of ['app/base.js','tools/release.mjs','package.json','package-lock.json']) {
      copyFileSync(file, join(folder,file));
    }
    const run = command => execFileSync(process.execPath,['tools/release.mjs',command],{cwd:folder,encoding:'utf8'}).trim();
    assert.equal(run('show'),'v'+release.version);
    const path = join(folder,'package.json');
    const pkg = JSON.parse(readFileSync(path));
    pkg.jabbityRelease = { version:localReleaseDate()+'.4', build:35 };
    writeFileSync(path,JSON.stringify(pkg));
    const expected = 'v'+localReleaseDate()+'.5';
    assert.equal(run('next'),expected);
    assert.equal(run('show'),expected);
    assert.equal(JSON.parse(readFileSync(path)).jabbityRelease.build,36);
    assert.ok(readFileSync(join(folder,'app/base.js'),'utf8').includes("const APP_VER = '"+expected.slice(1)+"';"));
  } finally { rmSync(folder,{recursive:true,force:true}); }
  console.log('PASS Sydney release date, numbering, metadata and repeat builds');
})().catch(error=>{ console.error(error); process.exitCode=1; });
