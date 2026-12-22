import {readFileSync as read,writeFileSync as write,copyFileSync,mkdirSync} from 'node:fs';
const source='mobile/widgets/ios/', root='ios/App/', app=root+'App/', ext=root+'JabbityWidgets/';
const ids=n=>'4A420000000000000000'+String(n).padStart(4,'0');
export function installIOSWidgets(version,build) {
  mkdirSync(ext,{recursive:true});
  for(const f of ['WidgetStorage.swift','JabbityWidgetsPlugin.swift','WidgetGroups.entitlements']) copyFileSync(source+f,app+f);
  for(const f of ['WidgetStorage.swift','JabbityWidgetBundle.swift','WidgetInfo.plist','WidgetGroups.entitlements']) copyFileSync(source+f,ext+f);
  copyFileSync('mobile/PrivacyInfo.xcprivacy',ext+'PrivacyInfo.xcprivacy');
  const scene=app+'SceneDelegate.swift';
  write(scene,read(scene,'utf8').replace('= CAPBridgeViewController()','= JabbityBridgeViewController()'));
  const storyboard=app+'Base.lproj/Main.storyboard';
  write(storyboard,read(storyboard,'utf8').replace('customClass="CAPBridgeViewController" customModule="Capacitor"','customClass="JabbityBridgeViewController" customModule="App" customModuleProvider="target"'));
  const plist=app+'Info.plist';let info=read(plist,'utf8');
  if(!info.includes('jabbity-widget')) write(plist,info.replace('<dict>','<dict>\n<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLName</key><string>com.themaptable.jabbity.widget</string><key>CFBundleURLSchemes</key><array><string>jabbity-widget</string></array></dict></array>'));
  const project=root+'App.xcodeproj/project.pbxproj';let x=read(project,'utf8');
  if(x.includes(ids(1)))return; // native version fields are already refreshed by mobile.mjs
  function replace(old,next) {if(!x.includes(old))throw Error('Widget project template changed: '+old);x=x.replace(old,next);}
  const file=(id,typ,path,tree='"<group>"')=>`${ids(id)} = {isa = PBXFileReference; lastKnownFileType = ${typ}; path = ${path}; sourceTree = ${tree}; };`;
  const buildfile=(id,ref,extra='')=>`${ids(id)} = {isa = PBXBuildFile; fileRef = ${ids(ref)}; ${extra}};`;
  const group=(id,path,children)=>`${ids(id)} = {isa = PBXGroup; children = (${children.map(ids).join(', ')}, ); path = ${path}; sourceTree = "<group>"; };`;
  const addSection=(section,objects)=>replace('/* End '+section+' section */',objects.join('\n')+'\n/* End '+section+' section */');
  addSection('PBXFileReference',[file(2,'sourcecode.swift','WidgetStorage.swift'),file(3,'sourcecode.swift','JabbityWidgetsPlugin.swift'),file(4,'text.plist.entitlements','WidgetGroups.entitlements'),file(5,'sourcecode.swift','WidgetStorage.swift'),file(6,'sourcecode.swift','JabbityWidgetBundle.swift'),file(7,'text.plist.xml','WidgetInfo.plist'),file(8,'text.plist.entitlements','WidgetGroups.entitlements'),file(25,'text.xml','PrivacyInfo.xcprivacy'),
    `${ids(9)} = {isa = PBXFileReference; explicitFileType = "wrapper.app-extension"; includeInIndex = 0; path = JabbityWidgets.appex; sourceTree = BUILT_PRODUCTS_DIR; };`]);
  addSection('PBXBuildFile',[buildfile(10,2),buildfile(11,3),buildfile(12,5),buildfile(13,6),buildfile(14,9,'settings = {ATTRIBUTES = (RemoveHeadersOnCopy, ); };'),buildfile(26,25)]);
  addSection('PBXGroup',[group(15,'JabbityWidgets',[5,6,7,8,25])]);
  // App group, Products group and project root group.
  replace('504EC3071FED79650016851F /* AppDelegate.swift */,',`504EC3071FED79650016851F /* AppDelegate.swift */,\n${ids(2)}, ${ids(3)}, ${ids(4)},`);
  replace('504EC3041FED79650016851F /* App.app */,',`504EC3041FED79650016851F /* App.app */,\n${ids(9)},`);
  replace('504EC3061FED79650016851F /* App */,',`504EC3061FED79650016851F /* App */,\n${ids(15)},`);
  replace('504EC3081FED79650016851F /* AppDelegate.swift in Sources */,',`504EC3081FED79650016851F /* AppDelegate.swift in Sources */,\n${ids(10)}, ${ids(11)},`);
  addSection('PBXSourcesBuildPhase',[`${ids(16)} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${ids(12)}, ${ids(13)}, ); runOnlyForDeploymentPostprocessing = 0; };`]);
  addSection('PBXFrameworksBuildPhase',[`${ids(17)} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };`]);
  addSection('PBXResourcesBuildPhase',[`${ids(18)} = {isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = (${ids(26)}, ); runOnlyForDeploymentPostprocessing = 0; };`]);
  addSection('PBXNativeTarget',[`${ids(1)} = {isa = PBXNativeTarget; buildConfigurationList = ${ids(19)}; buildPhases = (${ids(16)}, ${ids(17)}, ${ids(18)}, ); buildRules = (); dependencies = (); name = JabbityWidgets; productName = JabbityWidgets; productReference = ${ids(9)}; productType = "com.apple.product-type.app-extension"; };`]);
  replace('504EC3021FED79650016851F /* Resources */,',`504EC3021FED79650016851F /* Resources */,\n${ids(20)},`);
  replace('dependencies = (\n\t\t\t);',`dependencies = (${ids(21)}, );`);
  replace('targets = (\n\t\t\t\t504EC3031FED79650016851F /* App */,',`targets = (\n\t\t\t\t504EC3031FED79650016851F /* App */,\n${ids(1)},`);
  replace('/* Begin PBXBuildFile section */',`/* Begin PBXCopyFilesBuildPhase section */\n${ids(20)} = {isa = PBXCopyFilesBuildPhase; buildActionMask = 2147483647; dstPath = ""; dstSubfolderSpec = 13; files = (${ids(14)}, ); name = "Embed App Extensions"; runOnlyForDeploymentPostprocessing = 0; };\n/* End PBXCopyFilesBuildPhase section */\n/* Begin PBXTargetDependency section */\n${ids(21)} = {isa = PBXTargetDependency; target = ${ids(1)}; targetProxy = ${ids(22)}; };\n/* End PBXTargetDependency section */\n/* Begin PBXContainerItemProxy section */\n${ids(22)} = {isa = PBXContainerItemProxy; containerPortal = 504EC2FC1FED79650016851F; proxyType = 1; remoteGlobalIDString = ${ids(1)}; remoteInfo = JabbityWidgets; };\n/* End PBXContainerItemProxy section */\n/* Begin PBXBuildFile section */`);
  const config=(id,name)=>`${ids(id)} = {isa = XCBuildConfiguration; buildSettings = {
    APPLICATION_EXTENSION_API_ONLY = YES; CODE_SIGN_STYLE = Automatic; CODE_SIGN_ENTITLEMENTS = JabbityWidgets/WidgetGroups.entitlements;
    CURRENT_PROJECT_VERSION = ${build}; MARKETING_VERSION = ${version};
    INFOPLIST_FILE = JabbityWidgets/WidgetInfo.plist; GENERATE_INFOPLIST_FILE = NO;
    IPHONEOS_DEPLOYMENT_TARGET = 17.0; SDKROOT = iphoneos; SWIFT_VERSION = 5.0; TARGETED_DEVICE_FAMILY = "1,2";
    PRODUCT_BUNDLE_IDENTIFIER = com.themaptable.jabbity.widgets; PRODUCT_NAME = "$(TARGET_NAME)";
    SKIP_INSTALL = YES; LD_RUNPATH_SEARCH_PATHS = ("$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks", );
    }; name = ${name}; };`;
  addSection('XCBuildConfiguration',[config(23,'Debug'),config(24,'Release')]);
  addSection('XCConfigurationList',[`${ids(19)} = {isa = XCConfigurationList; buildConfigurations = (${ids(23)}, ${ids(24)}, ); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };`]);
  x=x.replaceAll('INFOPLIST_FILE = App/Info.plist;','INFOPLIST_FILE = App/Info.plist;\nCODE_SIGN_ENTITLEMENTS = App/WidgetGroups.entitlements;');
  write(project,x);
}
