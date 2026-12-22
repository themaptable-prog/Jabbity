'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {execFileSync}=require('node:child_process');
const xcode=require('xcode');
(async()=>{
  const root=process.cwd(), temp=fs.mkdtempSync(path.join(os.tmpdir(),'jabbity-widget-project-'));
  const {installIOSWidgets}=await import('../tools/ios-widgets.mjs');
  try{
    fs.mkdirSync(path.join(temp,'ios'),{recursive:true});
    fs.mkdirSync(path.join(temp,'mobile/widgets'),{recursive:true});
    fs.cpSync(path.join(root,'mobile/widgets/ios'),path.join(temp,'mobile/widgets/ios'),{recursive:true});
    fs.copyFileSync(path.join(root,'mobile/PrivacyInfo.xcprivacy'),path.join(temp,'mobile/PrivacyInfo.xcprivacy'));
    execFileSync('tar',['-xzf',path.join(root,'node_modules/@capacitor/cli/assets/ios-spm-template.tar.gz'),'-C',path.join(temp,'ios')]);
    process.chdir(temp);
    installIOSWidgets('2026.1223.1',8);
    const project='ios/App/App.xcodeproj/project.pbxproj';
    const contents=fs.readFileSync(project,'utf8');
    installIOSWidgets('2026.1223.1',8);
    assert.equal(fs.readFileSync(project,'utf8'),contents,'Idempotent target generation');
    const p=xcode.project(project);p.parseSync();
    const objects=p.hash.project.objects;
    const values=section=>Object.values(objects[section]).filter(x=>typeof x==='object');
    const ref=x=>typeof x==='string'?x:x.value;
    const app=values('PBXNativeTarget').find(t=>t.name==='App'), widget=values('PBXNativeTarget').find(t=>t.name==='JabbityWidgets');
    assert.ok(app && widget && widget.productType.includes('app-extension'));
    const dependency=objects.PBXTargetDependency[ref(app.dependencies[0])];
    assert.equal(objects.PBXNativeTarget[dependency.target].name,'JabbityWidgets');
    const copy=values('PBXCopyFilesBuildPhase').find(p=>p.name.includes('Embed App Extensions'));
    assert.equal(Number(copy.dstSubfolderSpec),13);
    assert.equal(objects.PBXBuildFile[ref(copy.files[0])].fileRef,widget.productReference);
    assert.ok(app.buildPhases.some(p=>objects.PBXCopyFilesBuildPhase[ref(p)]===copy));
    for(const key of widget.buildPhases.map(ref)){
      const phase=objects.PBXSourcesBuildPhase[key]||objects.PBXResourcesBuildPhase[key];
      if(phase)for(const f of phase.files) {
        const file=objects.PBXFileReference[objects.PBXBuildFile[ref(f)].fileRef];
        assert.ok(fs.existsSync(path.join('ios/App/JabbityWidgets',file.path)));
      }
    }
    assert.match(fs.readFileSync('ios/App/App/SceneDelegate.swift','utf8'),/JabbityBridgeViewController/);
    assert.match(fs.readFileSync('ios/App/App/Info.plist','utf8'),/jabbity-widget/);
    const ent='WidgetGroups.entitlements';
    assert.equal(fs.readFileSync('ios/App/App/'+ent,'utf8'),fs.readFileSync('ios/App/JabbityWidgets/'+ent,'utf8'));
    assert.match(contents,/IPHONEOS_DEPLOYMENT_TARGET = 17.0/);
    console.log('PASS iPhone widget target, embed phase, source/resource paths, deep link, App Group and repeat generation');
  } finally {process.chdir(root);fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
