// One-time local setup. Never generate or expose a production key in CI logs.
import {mkdirSync, writeFileSync, readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const bin=process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',process.platform==='win32'?'keytool.exe':'keytool'):'keytool';
execFileSync(bin,['-version'],{stdio:'ignore'});
const dir=join(homedir(),'Jabbity-signing');
mkdirSync(dir,{mode:0o700}); // Refuse to replace a key.
const password=randomBytes(32).toString('hex');
const key=join(dir,'jabbity.p12');
execFileSync(bin,['-genkeypair','-storetype','PKCS12','-keystore',key,'-alias','jabbity',
  '-storepass:env','STORE_PASSWORD','-keypass:env','STORE_PASSWORD','-keyalg','RSA',
  '-keysize','3072','-validity','12000','-dname','CN=Jabbity Android'],{env:{...process.env,STORE_PASSWORD:password},stdio:'inherit'});
for (const [name,data] of Object.entries({JABBITY_KEYSTORE_BASE64:readFileSync(key).toString('base64'),JABBITY_KEYSTORE_PASSWORD:password})) {
  writeFileSync(join(dir,name+'.txt'),data,{flag:'wx',mode:0o600});
}
console.log('Keep this folder private and back it up securely. It contains the key and both GitHub secret values.\n'+dir);
