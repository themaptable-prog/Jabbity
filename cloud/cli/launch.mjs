// Keep startup independent of APIs added in Node 24.
const version=Number(process.versions.node.split('.')[0]);
console.log('Node '+process.versions.node+' detected.');
if(version<24){
  console.error('Install Node.js LTS version 24 or newer from https://nodejs.org/en/download and reopen PowerShell.');
  process.exitCode=2;
}else{
  console.log('Checking release files and identifying the current build...');
  import('./main.mjs').catch(()=>{
    console.error('Could not load the manager. Check the complete ZIP was extracted with the cloud, tools and tests folders.');
    process.exitCode=1;
  });
}
