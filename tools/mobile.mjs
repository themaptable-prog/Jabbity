import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, cpSync } from 'node:fs';
import sharp from 'sharp';
import {projectRelease} from './release.mjs';
import {installIOSWidgets} from './ios-widgets.mjs';
const platform = process.argv[2];
if (!['android','ios'].includes(platform)) throw Error('Choose android or ios');
const read = path => readFileSync(path,'utf8');
const {version, packageVersion, build} = projectRelease();
const code = Number(process.env.BUILD_NUMBER || build);
if (!Number.isInteger(code) || code < 1 || code > 2100000000) throw Error('Invalid build number');
execFileSync(process.execPath,['node_modules/@capacitor/cli/bin/capacitor',existsSync(platform)?'sync':'add',platform],{stdio:'inherit'});
const blue = '#4f7cff';
const icon = size => sharp('assets/icon.svg',{density:1600}).resize(size);
const square = size => icon(size).flatten({background:blue}).removeAlpha().png();
const centred = async (size, width, background) => sharp({create:{width:size,height:size,channels:3,background}})
  .composite([{input:await icon(width).png().toBuffer()}]).removeAlpha().png().toBuffer();
if (platform === 'android') {
  const dir = 'android/app/src/main/', res = dir+'res/';
  const manifest = dir+'AndroidManifest.xml';
  const java = dir+'java/com/themaptable/jabbity/';
  mkdirSync(java,{recursive:true});
  for (const name of ['MainActivity','JabbityUpdate','UpdatePolicy'])
    copyFileSync('mobile/updater/'+name+'.java',java+name+'.java');
  for (const f of readdirSync('mobile/widgets/android').filter(f=>f.endsWith('.java')))
    copyFileSync('mobile/widgets/android/'+f,java+f);
  cpSync('mobile/widgets/android/res',res,{recursive:true});
  for(const f of readdirSync('mobile/session').filter(f=>f.endsWith('.java')))
    copyFileSync('mobile/session/'+f,java+f);
  let xml=read(manifest).replace('android:allowBackup="true"','android:allowBackup="false"');
  for (const permission of ['INTERNET','SCHEDULE_EXACT_ALARM','REQUEST_INSTALL_PACKAGES','RECEIVE_BOOT_COMPLETED','CAMERA']) {
    const name='android.permission.'+permission;
    if (!xml.includes('"'+name+'"')) xml=xml.replace('</manifest>','    <uses-permission android:name="'+name+'" />\n</manifest>');
  }
  if (!xml.includes('.JabbityAgendaWidget')) {
    const widget=(name,kind,label)=>'<receiver android:name=".'+name+'" android:exported="false" android:label="'+label+'"><intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter><meta-data android:name="android.appwidget.provider" android:resource="@xml/jabbity_widget_'+kind+'_info" /></receiver>';
    xml=xml.replace('</application>',widget('JabbityAgendaWidget','agenda','Jabbity reminders')+widget('JabbityBodyWidget','body','Jabbity body')+'</application>');
  }
  if (!xml.includes('<queries>')) xml=xml.replace('</manifest>','    <queries><package android:name="com.themaptable.jabbity" /></queries>\n</manifest>');
  if (!xml.includes('android:usesCleartextTraffic')) xml=xml.replace('<application','<application android:usesCleartextTraffic="false"');
  if(!xml.includes('.JabbityJob')) xml=xml.replace('</application>','<service android:name=".JabbityJob" android:exported="false" android:permission="android.permission.BIND_JOB_SERVICE" /></application>').replace('</manifest>','<uses-feature android:name="android.hardware.camera" android:required="false" /></manifest>');
  writeFileSync(manifest,xml);
  // Compatibility data travels inside the signed APK. Read it before updating.
  const base=read('app/base.js');
  const schema=Number(base.match(/const SCHEMA = (\d+);/)?.[1]);
  const supported=base.match(/const acceptsStoreVersion = .*?;/)?.[0];
  if (!schema || !supported) throw Error('Review the Android upgrade contract');
  const oldestSchema=Math.min(schema,...Array.from(supported.matchAll(/=== (\d+)/g),m=>Number(m[1])));
  writeFileSync(dir+'assets/jabbity-update.json', JSON.stringify({version,schema,oldestSchema}));
  // Explicitly exclude app-private data from Android 12+ cloud and transfer backups.
  const rules = ['root','file','database','sharedpref','external','device_root','device_file','device_database','device_sharedpref']
    .map(domain=>'<exclude domain="'+domain+'" path="."/>').join('\n');
  writeFileSync(res+'xml/data_extraction_rules.xml','<data-extraction-rules><cloud-backup>'+rules+'</cloud-backup><device-transfer>'+rules+'</device-transfer></data-extraction-rules>');
  if (!read(manifest).includes('android:dataExtractionRules')) writeFileSync(manifest,read(manifest)
    .replace('android:allowBackup="false"','android:allowBackup="false" android:dataExtractionRules="@xml/data_extraction_rules"'));
  writeFileSync(res+'xml/file_paths.xml','<paths xmlns:android="http://schemas.android.com/apk/res/android"><cache-path name="exports" path="exports/"/><cache-path name="updates" path="updates/"/></paths>');
  const vars = 'android/variables.gradle';
  if (!read(vars).includes('kotlin_version')) writeFileSync(vars,read(vars).replace('ext {',"ext {\n    kotlin_version = '2.2.20'"));
  const gradle = 'android/app/build.gradle';
  let config = read(gradle).replace(/versionCode \d+/,'versionCode '+code).replace(/versionName "[^"]+"/,'versionName "'+version+'"');
  config = config.replace(/applicationIdSuffix "\.preview[0-9]*"/,'applicationIdSuffix ".preview4"');
  if (!config.includes('applicationIdSuffix')) config = config.replace('buildTypes {','buildTypes {\n        debug { applicationIdSuffix ".preview4" }');
  if (!config.includes('applicationIdSuffix ".preview4"')) throw Error('Missing debug namespace');
  writeFileSync(gradle,config);
  const debug = 'android/app/src/debug/res/values';
  mkdirSync(debug,{recursive:true});
  writeFileSync(debug+'/strings.xml','<resources><string name="app_name">Jabbity Preview 4</string><string name="title_activity_main">Jabbity Preview 4</string></resources>');
  copyFileSync('mobile/ic_reminder.xml',res+'drawable/ic_reminder.xml');
  const bg = res+'values/ic_launcher_background.xml';
  writeFileSync(bg,read(bg).replace('#FFFFFF',blue));
  for (const [suffix,px] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})) {
    const base = res+'mipmap-'+suffix+'/ic_launcher';
    for (const postfix of ['','_round']) await icon(px).png().toFile(base+postfix+'.png');
    writeFileSync(base+'_foreground.png',await centred(px*2.25,Math.round(px*1.8),blue));
  }
  const splash = await centred(640,116,'#f4f5f7');
  for (const f of readdirSync(res)) if (f.startsWith('drawable') && existsSync(res+f+'/splash.png')) writeFileSync(res+f+'/splash.png',splash);
} else {
  const dir = 'ios/App/App/', assets = dir+'Assets.xcassets/';
  await square(1024).toFile(assets+'AppIcon.appiconset/AppIcon-512@2x.png');
  const splash = await centred(2732,270,'#f4f5f7');
  for (const f of readdirSync(assets+'Splash.imageset')) if (f.endsWith('.png')) writeFileSync(assets+'Splash.imageset/'+f,splash);
  copyFileSync('mobile/PrivacyInfo.xcprivacy',dir+'PrivacyInfo.xcprivacy');
  const project = 'ios/App/App.xcodeproj/project.pbxproj';
  let x = read(project).replace(/MARKETING_VERSION = [^;]+;/g,'MARKETING_VERSION = '+packageVersion+';')
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g,'CURRENT_PROJECT_VERSION = '+code+';');
  // Place the manifest next to the asset catalogue in the app target, once.
  if (!x.includes('PrivacyInfo.xcprivacy')) x = x.replace(/^.*Assets\.xcassets.*$/gm,line => line+'\n'+line
    .replaceAll('504EC30E1FED79650016851F','484A00000000000000000001').replaceAll('504EC30F1FED79650016851F','484A00000000000000000002')
    .replaceAll('Assets.xcassets','PrivacyInfo.xcprivacy').replace('folder.assetcatalog','text.xml'));
  if ((x.match(/484A00000000000000000001/g)||[]).length !== 3 || (x.match(/484A00000000000000000002/g)||[]).length !== 2) throw Error('Check privacy manifest project entries');
  writeFileSync(project,x);
  installIOSWidgets(packageVersion,code);
}
