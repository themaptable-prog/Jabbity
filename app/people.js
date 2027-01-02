/* Contacts are private address-book entries. Family membership is never a
   wildcard permission. Remote access is always a verified, named grant. */
'use strict';
(()=>{
  const V=Vault,X=Exchange,{db,who,commit}=V;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const panel=node('dialog');panel.id='people-panel';panel.setAttribute('aria-labelledby','people-title');
  document.body.append(panel);
  const error=node('p');error.setAttribute('role','alert');
  function message(text){error.textContent=text;panel.scrollTop=0;}
  function btn(label,run,cls=''){
    const b=node('button',label,'btn '+cls);b.type='button';
    b.onclick=async()=>{
      b.disabled=true;error.textContent='';
      try{await run();}catch(e){message(e.name==='QuotaExceededError'?'Storage full. Save an encrypted copy before making further changes.':e.message||'Could not save.');}
      finally{b.disabled=false;}
    };
    return b;
  }
  const note=(text,cls)=>node('p',text,cls);
  const fmt=s=>s?new Date(s).toLocaleString():'No confirmation yet';
  const title=p=>p.name+(p.child?' · protected':'')+(p.id===db.owner?' · owner':'');
  const person=id=>db.people.find(p=>p.id===id)?.name||'Unknown';
  let screen=null,lastView='';
  function start(name,page,back=home){
    if(appLocked)return;
    PairCodes.stop();screen=page;const head=node('header'),h=node('h2',name);h.id='people-title';
    if(back)head.append(btn('Back',back));head.append(h,btn('Close',()=>panel.close()));
    error.textContent='';panel.replaceChildren(head,error);panel.scrollTop=0;
    if(!panel.open)panel.showModal();
  }
  function section(name,...children){
    const s=node('section');s.append(node('h3',name),...children);panel.append(s);return s;
  }
  function input(root,label,type='text',value=''){
    const l=node('label',label),n=node(type==='area'?'textarea':'input');
    n.autocomplete='off';n.spellcheck=false;
    if(type!=='area')n.type=type;
    n.value=value;if(type==='text')n.maxLength=70;
    l.append(n);root.append(l);return n;
  }
  function select(root,label,items){
    const l=node('label',label),n=node('select');
    for(const [k,v] of items)n.add(new Option(v,k));
    l.append(n);root.append(l);return n;
  }
  const required=n=>{const v=n.value.trim();if(!v)throw Error('Complete the required fields.');return v;};
  function code(root,label,value){
    const n=input(root,label,'area',value);n.readOnly=true;
    n.onclick=()=>n.select();
    return n;
  }
  function toggle(root,label,on=false){
    const paint=()=>{b.textContent=label+' · '+(on?'On':'Off');b.setAttribute('aria-pressed',String(on));};
    const b=btn('',()=>{on=!on;paint();});paint();root.append(b);return ()=>on;
  }
  function confirmStep(label,details,run,back){
    start(label,null,back);section('Check before saving',note(details),btn(label,run,'primary'),btn('Cancel',back));
  }
  function handKey(label,run,back){
    const k=V.random();
    start(label,null,back);
    const s=section('Keep this key separately',note('Save it in a password manager. Anyone with the key and the corresponding data can read them. There is no email reset.'));
    code(s,'New private key',k);
    const check=input(s,'Paste the saved key to confirm','password');
    s.append(btn('Continue',async()=>{if(required(check)!==k)throw Error('Keys do not match.');await run(k);},'primary'));
  }
  async function download(text){
    const name='Jabbity-'+new Date().toISOString().replace(/[:.]/g,'-')+'.jbc';
    const blob=new Blob([text],{type:'application/octet-stream'});
    if(window.jabbityShareFile)return window.jabbityShareFile(blob,name);
    const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);return true;
  }
  window.vaultDownload=async()=>who?.child?childPage():download(V.archive());
  const offlinePreview=location.hostname==='127.0.0.1'&&location.port==='48763';
  function join(){
    start('Join with an invitation',join);
    const s=section('One-use invitation',note('Scan or paste the invitation from the service owner. It gives access to the relay for this device. No records are shared until you pair and grant access.'));
    const field=input(s,'Invitation code','password');
    PairCodes.attach(s,field,'J2',btn,message);
    const display=input(s,'Your display name'),info=note('Invitation expires ten minutes after issue.');
    field.oninput=()=>{info.textContent='Service · '+(/^J2\.production\./.test(field.value)?'Production':/^J2\.stage\./.test(field.value)?'Staging':'Check invitation');};
    s.append(info,btn('Prepare private key',()=>{
      const name=required(display),text=required(field);
      if(!/^J2\.(stage|production)\.[a-zA-Z0-9_-]{43}$/.test(text))throw Error('Check the J2 invitation.');
      handKey('Join '+text.split('.')[1],async k=>{
        const d=V.fresh(name);
        try{Object.assign(d,await Continuity.redeem(text));}catch{throw Error('Invitation expired, already used or unavailable. Ask for a fresh invitation.');}
        V.create(k,d);await V.enter(k);
      },join);
    },'primary'));
  }
  function invitations(){
    start('Invite a device',invitations);
    const s=section('New connection',note('Create a one-use code for a separate account. Share privately. Pair public device codes separately to grant records.'));
    const label=input(s,'Private device label');
    s.append(btn('Create invitation',async()=>{
      const name=required(label);
      const r=await Continuity.issue(name);
      start('Invitation ready',null,invitations);
      const a=section(name,note('Use in Join with invitation by '+fmt(r.expires)+'. Anyone with this code can use it first. It is only shown once.'));
      a.append(PairCodes.paint(r.code));code(a,'Invitation',r.code);
      a.append(btn('Done',invitations,'primary'));
    },'primary'));
    for(const item of [...db.invitations||[]].reverse()){
      const a=section(item.label,note('Issued '+fmt(item.issued)+' · '+db.environment));
      a.append(btn('Withdraw connection',()=>confirmStep('Withdraw connection','This stops the invitation or the device using it. Existing copies remain. Withdraw individual shares first to send their closure.',async()=>{await Continuity.revoke(item);invitations();},invitations)));
    }
  }
  function createAccount(online=false){
    const again=()=>createAccount(online);
    start(online?'New connected account':'New offline account',again);
    let settings;
    if(online){
      const cloud=section('Cloudflare connection',note('Use the service owner key for this service. Never enter your Cloudflare password or administrator token. This checks access with a random inbox. Only shared changes sync while unlocked. Backups are separate.'));
      settings=environment(cloud);
      cloud.append(btn('Use offline instead',()=>createAccount(false)));
    }
    const s=section('Local owner',note('Each account has its own key. An owner can open every person in this account. Use a separate account and an explicit grant for another user.'));
    const name=input(s,'Your display name');
    const copy=toggle(s,'Copy these local records');
    s.append(note('Copy leaves the original readable records in place. Switching changes the active local alerts and widget. Return to the original records to resume its reminders. Use sample data for this pilot.','caution'),
      btn('Prepare private key',async()=>{
        const before=screen;
        const data=V.fresh(required(name)),logs={};
        if(online){
          const cfg=settings();
          if(!/^[!-~]{32,160}$/.test(cfg.pilot||''))throw Error('Enter the 32 to 160 character pilot key saved during setup.');
          message('Checking the selected Cloudflare service...');
          let reply;
          try{reply=await X.call('pull',{secret:data.read},cfg);}
          catch{if(panel.open&&screen===before)message('Could not verify pilot access. Check the service, key and connection or choose offline. No account was created.');return;}
          if(!panel.open||screen!==before)return;
          if(!Array.isArray(reply?.packets))throw Error('Unexpected relay response. No account was created.');
          Object.assign(data,cfg,{online:true});
        }
        if(copy()){
          if(storeRefused()||storageWarned||!storeCurrent())throw Error('Check the local records first.');
          const src=JSON.parse(JSON.stringify(state));
          src.settings=portableSettings(src.settings);src.settings.autoBackupOn=false;
          logs[data.owner]=JSON.stringify(src);
        }
        handKey('Create account',async k=>{V.create(k,data,logs);await V.enter(k);},again);
      },'primary'));
  }
  // The primary screens use everyday tasks. Existing key holders and the
  // operator still have their original recovery and service tools.
  function childPage(){
    start(who.name,childPage,null);
    const s=section('Managed profile',note('Only your own records are available here. Ask the adult to unlock their profile.'));
    const key=input(s,'Adult account key','password');
    s.append(btn('Unlock adult profile',async()=>{const k=required(key);key.value='';await V.returnToOwner(k);},'primary'),
      btn('Export my own records',()=>handKey('Independent copy',async k=>{if(await download(V.archive(true,k)))childPage();},childPage)));
    if(!db.online)s.append(note('Family access needs reconnecting. Ask the owner to reconnect before managing this profile.'));
  }
  function recoveryPage(){
    start('Restored copy',recoveryPage,overview);
    section('Review before using',note('You have a new device identity. Pending messages, live permissions and alert settings must be set up again.'),
      note(db.people.map(p=>p.name+(p.child?' · managed child':'')).join(' / ')),
      note(db.online?'Service connected. Pair trusted devices again.':'Reconnect before using managed profiles.'),
      btn('Review family and access',()=>db.online?people():enrol('family')),btn('Check phone alerts',()=>{panel.close();openReminders({alerts:true});}),
      btn('Finish review',()=>{if(!db.online&&db.people.some(p=>p.child))throw Error('Reconnect family access first.');commit(d=>delete d.recovered);overview();}));
  }
  function overview(){
    if(who?.child)return childPage();
    start('People and sharing',overview,null);
    if(!db){
      const profile=section('My profile');
      const name=input(profile,'Name (optional)','text',V.storage.getItem('care.name')||'');
      profile.append(btn('Save name',()=>{V.storage.setItem('care.name',name.value.trim());panel.close();window.refreshCare?.();}));
      section('Family',btn('Create a family',()=>enrol('family'),'primary'),btn('Join a family',()=>enrol('join')));
      section('Backups',btn('Save or restore a file',filePage),btn('Keep an online copy',()=>enrol('backup')));
      const unlock=section('Returning to Jabbity');
      if(V.failed)unlock.append(note('Your saved details could not be opened. Use your key or restore a file.','caution'));
      unlock.append(btn('Unlock with a saved key',unlockPage),btn('Advanced setup',advanced));
      return;
    }
    section('Viewing '+who.name,btn('Choose person',choose),btn('People and families',()=>db.online?people():enrol('family')));
    const sharing=section('Sharing');
    if(db.online){
      sharing.append(btn('Join a family',joinFamily),btn('Share with a device',devices),btn('Shared with me',shared),btn('Activity and review',activity));
      if(!db.pilot?.startsWith('JD1.'))sharing.append(btn('Invite a device',invitations));
    }else sharing.append(btn('Set up sharing',()=>enrol('family')));
    section('This device',btn('Sync and delivery',syncPage),btn('Backups and recovery',filePage),
      ...(window.JabbityNative?.session?[btn('Remember this device',sessionPage)]:[]),
      btn('Connection settings',connection),btn('Lock and return to original records',V.lock));
  }
  function choose(){
    if(!db)return overview();
    start('Choose person',choose);
    const s=section('Profiles',note('Switching views does not turn off another person’s phone alerts. Save any open edits first.'));
    for(const p of db.people){
      const b=btn(p.name+(p.child?' · Managed child':'')+(Profiles.alerts(p)?' · Alerts on':''),()=>V.switchTo(p.id),p.id===who.id?'primary':'');
      b.disabled=p.id===who.id;s.append(b);
    }
    s.append(btn('Manage people',()=>db.online?people():enrol('family')));
  }
  function advanced(){
    start('Advanced setup',advanced);
    section('Key protection',btn('Create a separate encrypted profile',()=>createAccount(false)));
    if(!offlinePreview)section('Service administrator',btn('Configure service access',()=>createAccount(true)),btn('Use a device invitation',join));
  }
  function unlockPage(){
    start('Unlock saved records',unlockPage);
    const s=section('On this device',note('Use the key you saved when you set up sharing or protected your records.'));
    const key=input(s,'Saved key','password');
    s.append(btn('Unlock',()=>V.enter(required(key)),'primary'),btn('Restore a file',restore));
  }
  function filePage(){
    if(db&&db.online)return backups();
    start('Backups and recovery',filePage);
    const a=section('Save a copy',note('Keep your file somewhere private and separate from this phone.'));
    if(!db)a.append(btn('Save backup file',()=>{panel.close();$('btn-export').click();}),btn('Import backup file',()=>{panel.close();$('btn-import').click();}));
    else a.append(btn('Save encrypted file',window.vaultDownload),btn('Export this person',backups));
    a.append(btn('Restore encrypted file',restore),btn('Keep an online copy',()=>enrol('backup'),'primary'));
  }
  async function joinFamily(){
    if(!db?.online)return enrol('join');
    start('Join a family',joinFamily);
    const s=section('Connect with the organiser',note('Ask the organiser for their public device code. Exchange codes both ways and compare fingerprints before sharing any records.'));
    const name=input(s,'Family label (optional)'),label=input(s,'Organiser label (optional)'),fieldCode=input(s,'Their public device code','area');
    PairCodes.attach(s,fieldCode,'J1',btn,message);
    code(s,'My public device code',await X.card());
    s.append(btn('Check invitation',()=>{
      const value=required(fieldCode),sign=value.split('.')[1];
      if(db.families.some(f=>f.organiser===sign))throw Error('This organiser has already been added.');
      const peer=X.peer(sign);
      if(peer&&value!==['J1',peer.sign,peer.pub,peer.address].join('.'))throw Error('Check the organiser’s code.');
      const familyName=name.value.trim()||'Family';
      confirmStep('Join '+familyName,'Compare this fingerprint with the organiser on their own device. '+V.fingerprint(value)+' · Joining does not grant access to records.',async()=>{
        if(!peer)X.add(label.value.trim()||'Organiser',value);
        commit(d=>{X.peer(sign).verified=true;d.families.push({id:V.random(18),name:familyName,organiser:sign,roles:{[who.id]:'Member'}});});
        window.refreshCare?.();await devices();
      },joinFamily);
    },'primary'));
  }
  function emailControl(s,addr){
    const hint=note('A code verifies your access. It does not send invitations or restore your records.');
    const send=btn('Email a code',async()=>{
      if(!addr.value.trim()||!addr.checkValidity())throw Error('Check your email address.');
      let wait=0;
      try{
        const res=await X.call('email/start',{email:addr.value.trim()},{environment:'production',pilot:'email'});
        if(!res.sent)throw Error('Verification was not confirmed.');
        wait=res.retryAfter||120;
        message('Check your email. The sender accepted the request. The code expires in ten minutes. Check spam if needed.');
      }catch(e){
        wait=e.retryAfter||0;
        throw Error(e.name==='AbortError'||e.name==='TimeoutError'||e instanceof TypeError?'Could not reach the verification service. Check your connection and retry.':e.message);
      }finally{
        const end=Date.now()+wait*1000;
        const tick=()=>{
          if(!send.isConnected)return;
          const left=Math.ceil((end-Date.now())/1000);
          send.disabled=left>0;
          send.textContent=left>0?'Resend in '+(left>=60?Math.ceil(left/60)+' min':left+' s'):'Resend code';
          if(left>0)setTimeout(tick,1000);
        };
        if(wait)setTimeout(tick,0);
      }
    });s.append(hint,send);
  }
  function enrol(goal){
    if(db?.online)return goal==='backup'?backups():goal==='join'?joinFamily():people();
    if(db?.pilot)return connection();
    const again=()=>enrol(goal);
    start(goal==='backup'?'Keep an online copy':goal==='join'?'Join a family':'Create a family',again);
    const a=section('Verify email · Step 1 of 2',note('Verify an email for online access. Jabbity does not keep a directory of email addresses. The mail provider processes the address. Email cannot recover encrypted records.'));
    const email=input(a,'Email address','email');
    emailControl(a,email);
    const verify=input(a,'Code from email','password');
    const name=!db&&input(a,'Name (optional)','text',V.storage.getItem('care.name')||'');
    const remember=!db&&window.JabbityNative?.session&&toggle(a,'Remember on this phone');
    if(remember)a.append(note('Anyone who unlocks this phone can access the saved profiles. With this off, restarting opens the original records until you unlock your records again.'));
    if(!db)a.append(note('Your current log will be copied into protected storage. The original remains on this device and changes separately. Save the new key. A backup also needs the file or online locator.','caution'));
    a.append(btn('Continue',async()=>{
      const text=required(verify);
      if(!/^J2\.production\.[A-Za-z0-9_-]{43}$/.test(text))throw Error('Paste the complete code from your email.');
      if(db){
        if(db.pilot)return connection();
        const cfg=await Continuity.redeem(text);
        commit(d=>Object.assign(d,cfg));return enrol(goal);
      }
      const data=V.fresh(name.value.trim()||'Me');
      handKey('Save your recovery key · Step 2 of 2',async k=>{
        if(storeRefused()||storageWarned||!storeCurrent())throw Error('Check your saved records first.');
        const log=JSON.parse(JSON.stringify(state));
        log.settings=portableSettings(log.settings);log.settings.autoBackupOn=false;
        checkUpgradeRecords(log,decodeStore(log));
        Object.assign(data,await Continuity.redeem(text));
        V.create(k,data,{[data.owner]:JSON.stringify(log)});
        V.copyAlertSettings(k,data.owner);
        if(remember&&remember())await window.JabbityNative.session.save({key:k,id:data.owner,background:false});
        sessionStorage.setItem('care.setup',goal);
        await V.enter(k);
      },again);
    },'primary'));
  }
  window.carePeople=(which,sign)=>who?.child?childPage():({unlock:unlockPage,recovery:recoveryPage,shared:()=>shared(sign),backup:filePage,family:()=>db?.online?people():enrol('family'),switch:choose}[which]||overview)();
  if(db?.online){
    const next=sessionStorage.getItem('care.setup');sessionStorage.removeItem('care.setup');
    if(next&&!who.child)setTimeout(()=>{if(!appLocked)enrol(next);},0);
  }
  function home(){
    if(who?.child)return childPage();
    if(!classicLayout)return overview();
    start(db?who.name:'People & sharing',home,null);
    if(!db){
      if(!offlinePreview)section('Connected account',note('Use the Jabbity Cloudflare service for encrypted sharing. Your original records stays here. Reminders run on this device.'),btn('Create connected account',()=>createAccount(true),'primary'),btn('Join with invitation',join));
      const a=section('Offline',note(offlinePreview?'This local preview has no connection to Cloudflare. Save an encrypted copy before changing browsers.':'Use this device only. Connect later in Connection settings.'),btn('Create offline account',()=>createAccount(false),offlinePreview?'primary':''));

      if(V.failed)a.append(note('The private account could not open. Your original records is still active.','caution'));
      const s=section('Open a private account');
      s.append(note('Unlocking replaces the active phone reminders and widget. A cold start returns to the original records unless you remember a private session on Android. Keep a separate reminder method while testing.','caution'));
      const key=input(s,'Private key','password');
      s.append(btn('Unlock',()=>V.enter(required(key))),btn('Restore encrypted copy',restore));
      return;
    }
    const context=section('Viewing '+title(who),note('Signed in as '+person(db.owner)+'. Only the current person’s local records is on Body, in reports, alerts and widgets.'),
      btn('People & families',people),btn('Lock and return to original records',V.lock));
    context.classList.add('people-context');
    context.append(note((db.online?db.environment+' · '+(V.background()?'Background sync requested':'Sync while open'):'Offline')+' · '+db.people.length+' profiles'));
    if(db.people.length>1){
      const profiles=select(context,'Viewing person',db.people.map(p=>[p.id,title(p)]));profiles.value=who.id;
      profiles.onchange=()=>{const id=profiles.value;profiles.value=who.id;if(id!==who.id)confirmStep('Switch person','Open '+person(id)+'? Local alerts and widgets will follow this person.',()=>V.switchTo(id),home);};
    }
    const n=db.review.filter(r=>r.person===who.id&&['Possible multiple doses','Still uncertain'].includes(r.status)).length;
    const sharing=section('Shared activity',
      btn('Shared with me',shared,'primary'),btn('Activity & review'+(n?' · '+n:''),activity),
      btn('Devices & access',devices),btn('Sync & delivery status',syncPage),btn('Connection settings',connection));
    sharing.classList.add('people-grid');
    if(db.online&&!db.pilot?.startsWith('JD1.'))sharing.append(btn('Invite a device',invitations));
    const security=section('Device and recovery',btn('Encrypted backups',backups));
    if(window.JabbityNative?.session)security.append(btn('This phone · '+(V.remembered()?'Remembered':'Ask on restart'),sessionPage));
    if(db.backupFailure)security.append(note('Last automatic backup failed. Check storage and connection.','caution'));
  }
  function sessionPage(){
    start('This phone',sessionPage);
    const s=section('Private session',note('Remembering lets anyone who can open this phone return to this account. Android Keystore protects the saved key. Lock and return to original records forgets it.'));
    if(db.lastJob)s.append(note('Last closed-app check · '+fmt(db.lastJob.time)+' · '+(db.lastJob.success?'Relay checked':'Incomplete. Open Sync & delivery status.')));
    const remember=toggle(s,'Remember on this phone',V.remembered());
    const bg=toggle(s,'Background sync',V.background());
    const refresh=()=>{s.querySelectorAll('[aria-pressed]')[1].disabled=!db.online||!remember();};
    s.querySelector('[aria-pressed]').addEventListener('click',refresh);refresh();
    s.append(note('Requires a connected, remembered account. Android chooses when to check, normally no more often than every 15 minutes. A locked Jabbity log pauses sync. Open the app to check immediately.'),
      btn('Save phone settings',async()=>{await V.trust(remember(),bg()&&remember());home();},'primary'));
  }
  function people(family=''){
    start('People & families',people);
    const status=section('Family setup',note('1 · Service connected   2 · '+db.families.length+' families   3 · '+db.peers.filter(x=>x.verified).length+' verified devices   4 · '+db.grants.filter(x=>!x.revoked).length+' active shares'));
    status.append(note('Roles organise profiles on this device. Each remote device needs an explicit grant.'),
      btn('Review permissions',devices),btn('Check delivery',syncPage));
    if(!classicLayout&&db.online)section('Family connections',btn('Invite with my public code',devices),btn('Join a family',joinFamily));
    const s=section('Switch the active profile',note('Changing people reloads Jabbity. Save open edits first. Managed children cannot be removed from this account.'));
    const f=select(s,'Family',[['','All people'],...db.families.map(x=>[x.id,x.name])]);f.value=family;f.onchange=()=>people(f.value);
    for(const p of db.people){
      const role=db.families.find(x=>x.id===family)?.roles[p.id];
      if(family&&!role)continue;
      const b=btn(title(p)+(role?' · '+role:'')+(p.id===who.id?' · active':''),()=>V.switchTo(p.id));
      b.disabled=p.id===who.id;s.append(b);
    }
    const a=section('Manage people',note('The account owner manages these profiles. Give a child their own separate account and a limited grant. Never share the owner key.'));
    const name=input(a,'Display name'),child=db.online?toggle(a,'Managed child'):()=>false;
    if(db.online)a.append(note('A managed child requires a family connection. Their reminders keep working when disconnected.'));

    a.append(btn('Add person',()=>{commit(d=>{
      const p=V.person(name.value.trim()||('Person '+(db.people.length+1)),child());
      if(p.child&&!family&&d.families.filter(x=>x.roles[who.id]==='Admin').length>1)throw Error('Choose which family to add this child to.');
      const home=d.families.find(x=>x.roles[who.id]==='Admin'&&(!family||x.id===family));
      if(p.child&&!home)throw Error('Create or select a family you manage first.');
      d.people.push(p);if(home)home.roles[p.id]='Member';
    });people();}),
      btn('Rename current person',()=>{const label=required(name);commit(()=>{who.name=label;});$('active-profile').textContent='Viewing '+label+' · People & sharing';people();}));
    if(!db.online){a.append(btn('Enable family management',()=>enrol('family')));return;}
    const b=section('Family roles',note('Roles organise local profiles. To share data with someone, verify their device and choose exactly what they can access.'));
    const label=input(b,'New family name');
    b.append(note('Creating a family organises profiles here. No email is sent. To include another device, exchange public codes, verify both fingerprints, then grant access.'));
    b.append(btn('Create family',()=>{
      const name=required(label),id=V.random(18);
      if(db.families.some(f=>f.name.toLowerCase()===name.toLowerCase()))throw Error('Choose a distinct family name.');
      commit(d=>d.families.push({id,name,roles:{[db.owner]:'Admin'}}));people(id);
      message('Family created. Add a profile here or pair with a device. No invitations have been sent.');
    }));
    for(const family of db.families){
      if(family.organiser){
        section(family.name,note('Connected to '+(X.peer(family.organiser)?.label||'organiser')),btn('Shared records',shared));
        continue;
      }
      if(family.roles[who.id]!=='Admin')continue;
      const c=section(family.name),controls=[];
      for(const p of db.people){
        const choices=p.child?['Member']:['Admin','Member','Viewer'];if(!p.child||!family.roles[p.id])choices.push('Outside family');
        const control=select(c,p.name,choices.map(x=>[x,x]));control.value=family.roles[p.id]||'Outside family';controls.push([p.id,control]);
      }
      c.append(btn('Save roles',()=>{
        const roles=Object.fromEntries(controls.map(([id,n])=>[id,n.value]).filter(([,v])=>v!=='Outside family'));
        if(!Object.keys(roles).some(id=>roles[id]==='Admin'&&!db.people.find(x=>x.id===id)?.child))throw Error('Keep at least one admin.');
        commit(()=>{family.roles=roles;});people();
      }));
    }
  }
  function environment(s){
    const env=select(s,'Service',[['stage','Staging'],['production','Production']]);
    if(db)env.value=db.environment;
    const token=input(s,db?.pilot?.startsWith('JD1.')?'Replacement access key (optional)':'Pilot access key','password');
    return ()=>({environment:env.value,pilot:token.value.trim()||db?.pilot});
  }
  function connection(){
    start('Connection settings',connection);
    const s=section('Optional Cloudflare relay',note('Use only with your dedicated Worker. The relay sees routing identifiers, sizes and timing. No email or password reset. The app checks while open and during optional Android background sync. Reminders stay on devices.'));
    const tech=node('details');tech.append(node('summary','Advanced service settings'));s.append(tech);
    const cfg=environment(tech);
    if(db.pilot)tech.append(note('Leave blank to keep current access.'));
    const alerts=toggle(s,'In-app sync notices',db.alerts);
    const phone=toggle(s,'Local alerts for shared turns',db.sharedAlerts!==false);
    const notify=toggle(s,'Routine sharing updates',db.changeNotice);
    s.append(note('Also enable phone alerts in Reminders. Shared alerts open the current private view while it is unlocked. Sync notices appear only while the app is open.'));
    s.append(btn('Enable foreground sync',async()=>{
      const next=cfg();
      if(!next.pilot||next.pilot.length<32||next.pilot.length>160)throw Error('Enter the Worker pilot key.');
      if(next.environment!==db.environment&&(db.peers.length||db.pilot))throw Error('Use a separate account for a different environment.');
      await X.call('pull',{secret:db.read},next);
      commit(d=>Object.assign(d,next,{alerts:alerts(),sharedAlerts:phone(),changeNotice:notify(),online:true}));syncPage();await X.sync(true);
    },'primary'),btn('Disconnect service',async()=>{if(db.people.some(p=>p.child))throw Error('Managed child profiles require a connection.');if(V.background())await V.trust(true,false);commit(d=>{d.online=false;});home();}));
  }
  async function devices(){
    start('Devices & access',devices);
    const s=section('Pair in both directions',note('Exchange public codes privately. Compare the fingerprints in person or on a trusted call before verifying either device. Never send a private key.'));
    const card=await X.card();code(s,'My public device code',card);
    s.append(note('My fingerprint · '+V.fingerprint(card)));
    const details=node('details');details.append(node('summary','Show my QR code'),PairCodes.paint(card));s.append(details);
    const a=section('Add trusted contact',note('A contact is one person on one device. Add each additional device with a different label and code.'));
    const name=input(a,'Person and device label'),c=input(a,'Their public device code','area');
    PairCodes.attach(a,c,'J1',btn,message);
    a.append(btn('Add device',()=>{X.add(required(name),required(c));return devices();}));
    for(const p of db.peers){
      const group=section(p.label,note('Fingerprint · '+V.fingerprint(['J1',p.sign,p.pub,p.address].join('.'))));
      if(!p.verified)group.append(btn('Fingerprints match · verify',()=>{commit(()=>{p.verified=true;});return devices();}));
      else group.append(note('Verified · '+fmt(p.last)),btn('Share from '+who.name,()=>share(p)));
      for(const g of db.grants.filter(g=>g.to===p.sign&&!g.revoked)){
        group.append(note(person(g.person)+' / '+g.alias+' · '+g.fields.join(', ')+(g.respond?' · can respond':' · read only')+
          (g.event?' · selected record':'')+' · '+(g.start?fmt(g.start):'all history')+' – '+(g.end?fmt(g.end):'ongoing'),'logrow'),
          btn('Revoke access',()=>confirmStep('Revoke access','Stop future sharing and queue a withdrawal. Copies already received cannot be recalled.',()=>{X.revoke(g);X.sync();return devices();},devices)));
      }
      group.append(btn('Disconnect device',()=>confirmStep('Disconnect device','This stops sending and receiving and removes local shared views. Revoke grants and confirm delivery before disconnecting.',()=>{
        if(db.grants.some(g=>g.to===p.sign&&!g.revoked)||db.out.some(o=>o.to===p.sign&&o.text&&o.kind==='view'))throw Error('Revoke all grants and wait for confirmation first.');
        commit(d=>{d.peers=d.peers.filter(q=>q!==p);d.inbox=d.inbox.filter(i=>i.from!==p.sign);d.out=d.out.filter(i=>i.to!==p.sign);});return devices();
      },devices)));
    }
  }
  function share(p){
    start('Share with '+p.label,null,devices);
    const a=section('From '+who.name,note('Only selected event fields and a name you choose will be sent. Notes and coordinates stay private.'));
    const group=select(a,'Medication',state.groups.map(g=>[g.gid,g.name]));
    const event=select(a,'Records',[]);
    const redraw=()=>{
      event.replaceChildren(new Option('All matching records, including new ones',''));
      for(const e of state.events.filter(e=>e.gid===group.value))event.add(new Option(fmt(e.at)+' · '+e.eid.slice(-6),e.eid));
    };group.onchange=redraw;redraw();
    const label=input(a,'Name to show on their device'),from=input(a,'From, inclusive (optional)','date'),until=input(a,'Until, exclusive (optional)','date');
    const fields=['time','amount','site'].map(k=>[k,toggle(a,k==='site'?'Marker label':k==='time'?'Event time':'Recorded amount and unit')]);
    const respond=toggle(a,'Allow replies to scheduled activities');
    a.append(note('Responses also share recent open times, upcoming times and expected amounts, plus review status. Use a whole medication with time and amount enabled. Dates use this device’s local midnight.'),btn('Preview access',()=>{
      const cfg={to:p.sign,alias:required(label),gid:group.value,event:event.value,start:from.value?new Date(from.value+'T00:00').toISOString():'',
        end:until.value?new Date(until.value+'T00:00').toISOString():'',fields:fields.filter(([,f])=>f()).map(([k])=>k),respond:respond()};
      const view=X.project({...cfg,id:'preview'});
      confirmStep('Grant access',p.label+' will see “'+cfg.alias+'” · '+view.records.length+' matching records · '+cfg.fields.join(', ')+(cfg.event?' · only this record':' · includes future matches')+(cfg.respond?' · may complete, skip or snooze':' · read only')+'.',()=>{X.grant(cfg);X.sync();return devices();},()=>share(p));
    },'primary'));
  }
  function shared(onlyPeer='',focus=null){
    start('Shared with me',shared);lastView=JSON.stringify(db.inbox);
    const s=section('Private views',note('These views belong to this account. They never get merged into a local person’s log. A received update does not confirm whether an activity happened.'));
    const peers=select(s,'Filter by sender',[['','All senders'],...db.peers.map(p=>[p.sign,p.label])]);
    if(onlyPeer)peers.value=onlyPeer;
    const paint=()=>{
      while(s.nextSibling)s.nextSibling.remove();
      for(const item of db.inbox.filter(i=>!i.view.closed&&(!peers.value||peers.value===i.from))){
        if(focus&&focus.item!==item)continue;
        const v=item.view,p=X.peer(item.from),a=section(v.name,note(p.label+' · received '+fmt(item.at)));
        for(const t of v.turns||[]){
          if(focus?.turn&&focus.turn!==t)continue;
          const sent=db.reports.find(r=>r.grant===item.grant&&r.stamp===t.stamp&&r.sentTo===item.from);
          a.append(note(fmt(t.when)+' · '+(t.amount??'Amount unspecified'),'logrow'));
          if(sent){a.append(note((sent.onTime?'Taken at '+fmt(sent.at)+' · Reported at '+fmt(sent.reportedAt):'Reported '+sent.action+' at '+fmt(sent.at))+'. '+(sent.result||'Check delivery status.')));continue;}
          a.append(note('Other devices may be offline. Check with the person before recording.','caution'));
          if(t.needsInput)a.append(note('The owner needs to enter the amount or site.'));
          if(!t.needsInput&&scheduleISO(t.onTime)&&Date.parse(t.onTime)<=Date.now()){
            a.append(btn('Taken on time',()=>confirmStep('Confirm taken on time',
              'Report '+v.name+' · '+(t.amount??'Amount unspecified')+' as taken at '+fmt(t.onTime)+' to '+p.label+'? Check whether someone else recorded it before confirming.',()=>{
                if(!db.inbox.includes(item)||item.view!==v)throw Error('This view changed. Reopen it.');
                X.report(item,t,'given',true);X.sync();shared();
              },shared)));
          }
          for(const [action,label] of [['given','I gave or took it'],['observed','Confirm someone else did it'],['skip','Skip'],['snooze','Snooze '+t.delay+' min']]){
            if((action==='snooze'&&!t.delay)||(t.needsInput&&['given','observed'].includes(action)))continue;
            const respond=btn(label,()=>confirmStep(label,'Report to '+p.label+' for '+v.name+' · '+(t.amount??'Amount unspecified')+' · '+fmt(t.when)+'. '+(action==='observed'?'Only confirm an action you know happened. This can complete an open reminder on the owner’s device.':action==='given'?'Confirm you took or gave it yourself. If someone else did it, cancel and choose that option instead.':'This asks the owner to '+(action==='skip'?'skip this occurrence.':'delay this occurrence by '+t.delay+' minutes.')),()=>{
              if(!db.inbox.includes(item)||item.view!==v)throw Error('This view changed. Reopen it.');
              X.report(item,t,action);X.sync();shared();
            },shared));
            a.append(respond);
            if(focus?.action===action&&Date.parse(t.when)<=Date.now())respond.click();
          }
        }
        if(Array.isArray(v.decisions))for(const d of v.decisions)a.append(note(String(d?.status),'caution'));
        a.append(note(v.records.length+' records · '+v.fields.join(', ')));
        const details=node('details');details.append(node('summary','View records'));
        for(const row of v.records.slice().reverse())details.append(note(v.fields.map(k=>k+' · '+(k==='time'&&row.time?fmt(row.time):row[k]??'Not recorded')).join(' / '),'logrow'));
        a.append(details);
      }
      if(!s.nextSibling)s.after(note('No current shares.','caution'));
    };
    peers.onchange=()=>{focus=null;paint();};paint();
  }
  function activity(){
    start('Activity & review',activity);
    section('Review for '+who.name,note('An independent report is different from confirming another person’s action. Check with everyone involved. Delivery receipts alone cannot settle this.'));
    for(const r of db.review.filter(r=>r.person===who.id)){
      const s=section(r.status,note((groupById(r.gid)?.name||'Removed medication')+' · '+fmt(r.at)+' · '+r.count+' independent reports. Only one completion was applied. Review changes the status only.','caution'));
      for(const report of db.reports.filter(x=>x.address===r.address&&x.person===who.id)){
        const target=node('span');
        target.dataset.reviewFor=sharedReportToken(report);s.prepend(target);
      }
      for(const status of ['Same event confirmed','Multiple administrations reported','Incorrect report','Still uncertain']){
        s.append(btn(status,()=>confirmStep(status,'Keep all original reports and record this review decision?',()=>{
          commit(d=>{r.status=status;r.changed=new Date().toISOString();(r.history??=[]).push({status,at:r.changed,actor:d.owner});});
          X.sync();activity();
        },activity)));
      }
    }
    const s=section('Reports for this person');
    for(const a of state.responses.filter(a=>db.grants.some(g=>g.person===who.id&&g.gid===a.gid&&g.respond)).slice(-50).reverse()){
      if(db.reports.some(r=>r.applied===a.id))continue;
      s.append(note((groupById(a.gid)?.name||'Medication')+' · '+fmt(a.at)+' · local '+a.kind+' · '+fmt(a.changedAt),'logrow'));
    }
    for(const r of (db.history||[]).filter(r=>r.person===who.id))s.append(note('Restored · '+r.action+' · '+fmt(r.at)+' · '+r.result,'logrow'));
    for(const r of db.reports.filter(r=>r.person===who.id).slice().reverse()){
      const remote=X.peer(r.sentTo||r.from)?.label||'Former device';
      const subject=db.grants.find(g=>g.id===r.grant)?.alias||db.inbox.find(g=>g.grant===r.grant&&g.from===r.sentTo)?.view.name||'Prior share';
      s.append(note((r.sentTo?'To ':'From ')+remote+' · '+subject+' · '+r.action+' · '+fmt(r.at)+(r.reportedAt?' · Reported '+fmt(r.reportedAt):'')+' · '+(r.result||r.issue|| (r.applied?'Applied':r.sentTo?'See delivery status':'Waiting for review')),'logrow'));
      s.lastElementChild.dataset.report=sharedReportToken(r);
      if(r.issue&&!r.reviewed&&r.issue!=='Already answered')s.append(btn('Mark reviewed',()=>confirmStep('Mark reviewed','Keep the report and clear the warning. This does not apply an activity.',()=>{
        commit(()=>{r.reviewed=new Date().toISOString();});window.dispatchEvent(new Event('jabbity:exchange'));activity();
      },activity)));
    }
    for(const g of db.grants.filter(g=>g.person===who.id&&!g.revoked&&g.respond)){
      const p=X.peer(g.to);
      s.append(note(g.alias+' · '+p.label+' · last device contact '+fmt(p.last)+'. Administration is unconfirmed.','caution'));
    }
  }
  function syncPage(){
    start('Delivery status',syncPage);
    for(const profile of db.people){
      const replies=db.reports.filter(o=>o.person===profile.id&&o.from!==X.me&&!o.processed);
      if(replies.length)section(profile.name,note(replies.length+' received, awaiting application'),btn('Review replies',async()=>{if(profile.id!==who.id)return V.switchTo(profile.id);await X.sync(true);activity();}));
    }
    const info=X.info(),s=section(db.online?(V.background()?'Android and foreground sync':'Foreground sync'):'Offline',note('Last relay check · '+fmt(info.lastSync)+'. Received means the other device stored the update. It may still need to apply or review it.'));
    if(info.lastError)s.append(note(info.lastError,'caution'));
    s.append(btn(db.online?'Check and retry pending sends':'Configure connection',async()=>{if(!db.online)return connection();await X.sync(true);syncPage();},'primary'));
    for(const p of db.peers.filter(p=>p.verified)){
      const a=section(p.label,note('Last signed contact · '+fmt(p.last)),btn('Request fresh data',async()=>{X.request(p);await X.sync(true);syncPage();}));
      for(const o of db.out.filter(o=>o.to===p.sign&&o.kind!=='ack').reverse()){
        a.append(note(person(o.person)+' · '+o.kind+' · '+fmt(o.at)+' · '+(o.result||o.status)+(o.received?' '+fmt(o.received):''),'logrow'));
      }
    }
  }
  function backups(){
    start('Encrypted backups',backups);
    section('Account recovery',note('Saves all local people, family roles and logs. Device credentials, shared inboxes, pending messages and delivery history are excluded. Reconnect devices after recovery. Keep the key separately.'),
      btn('Save encrypted file',window.vaultDownload,'primary'),btn('Export only '+who.name,()=>handKey('Independent copy',async k=>{
        if(await download(V.archive(true,k)))backups();
      },backups)),btn('Restore to a new account',restore));
    const settings=section('Automatic encrypted backups',note('Checked while Jabbity is open or during enabled Android sync. Keep an external file separately.'));
    const freq=select(settings,'Back up every',[['0','Manual only'],...Continuity.intervals.map(h=>[String(h),h<24?h+' hours':h/24+' day'+(h===24?'':'s')])]);
    const keep=select(settings,'Versions to keep',[1,2,3,4,5].map(i=>[String(i),String(i)]));
    freq.value=String(db.backupHours||0);keep.value=String(db.retention||1);
    settings.append(note('Last verified · '+fmt(db.lastBackup)),btn('Save backup settings',()=>{
      if(+freq.value&&!db.online)throw Error('Enable a connection first.');
      const apply=()=>{commit(d=>{d.backupHours=+freq.value;d.retention=+keep.value;});backups();message('Saved. Retention applies on the next upload.');Continuity.due();};
      if(+keep.value<(db.retention||1))confirmStep('Reduce retention','Older versions beyond this limit are deleted on the next upload.',apply,backups);else apply();
    }));
    const a=section('Cloud recovery',note('Store the locator and original private key separately. Use the same service and valid relay access for recovery.'));
    code(a,'Secret snapshot locator',db.backup);
    a.append(btn('Upload and verify',()=>confirmStep('Save cloud snapshot','Keep the latest '+(db.retention||1)+' versions in '+db.environment+'. Older copies will be removed.',async()=>{
      const time=await Continuity.upload();backups();message('Uploaded and verified · '+fmt(time));
    },backups)),btn('Delete cloud snapshot',()=>confirmStep('Delete all versions','This will stop automatic backups and remove every cloud version. Keep a verified external file.',()=>confirmStep('Confirm permanent removal','This action cannot be undone.',async()=>{
      await Continuity.remove();backups();message('Cloud versions removed.');
    },backups),backups)));
  }
  function restore(){
    start('Restore encrypted copy',restore);
    const s=section('Restore without replacing data',note('Recovery builds a new local account and a new device identity. Existing accounts are kept.'));
    const key=input(s,'Key for this backup','password'),file=input(s,'Encrypted file','file');
    function read(body){
      const {data,logs,date}=V.restore(required(key),body);if(verified)Object.assign(data,verified);
      confirmStep('Restore copy',fmt(date)+' · '+data.people.length+' people · '+Object.values(logs).reduce((n,x)=>n+JSON.parse(x).events.length,0)+' records. This creates a new device identity. Reconnect peers, pending work and alerts separately.',()=>handKey('Save a new key',k=>{
        V.create(k,data,logs);return V.enter(k);
      },restore),restore);
    }
    s.append(btn('Validate file',async()=>{if(!file.files.length)throw Error('Choose an encrypted file.');read((await file.files[0].text()).trim());}));
    const cloud=section('Recover an online copy'),slot=input(cloud,'Secret snapshot locator','password');
    const advanced=node('details');advanced.append(node('summary','Existing service credentials'));cloud.append(advanced);
    const settings=environment(advanced);let verified;
    if(!db?.online){
      const addr=input(cloud,'Email address','email'),token=input(cloud,'Verification code','password');
      emailControl(cloud,addr);
      cloud.append(
        btn('Verify code',async()=>{verified=await Continuity.redeem(required(token));message('Verified. Now fetch and validate your backup.');}));
    }
    const cfg=()=>verified||settings();
    const versions=select(cloud,'Version',[['','Latest verified upload']]);
    slot.oninput=()=>versions.replaceChildren(new Option('Latest upload',''));
    cloud.append(btn('List versions',async()=>{
      const r=await X.call('backup/list',{secret:required(slot)},cfg());
      versions.replaceChildren(new Option('Latest upload',''),...r.versions.map(t=>new Option(fmt(t),String(t))));
      message(r.versions.length+' versions available');
    }),btn('Fetch and validate',async()=>read((await X.call('backup/get',{secret:required(slot),...(versions.value?{written:+versions.value}:{})},cfg())).body)));
  }
  panel.addEventListener('close',()=>window.refreshCare?.());
  $('people-open').onclick=home;
  $('people-data').onclick=home;
  if(db){
    try{localStorage.setItem('jabbity.has-protected','yes');}catch{}
    const current=btn('Viewing '+who.name+' · People & sharing',home);
    current.id='active-profile';$('app-header').after(current);
    $('btn-export').textContent='Encrypted backup';$('btn-import').classList.add('plain-only');
    $('btn-export').parentElement.nextElementSibling.textContent='Private account. Open People & sharing for encrypted recovery and independent copies.';
    for(let n=$('ph-autobackup');n;n=n.nextElementSibling){n.classList.add('plain-only');if(n.id==='btn-erase')break;}
    $('device-copy').textContent='Encrypted local account. Keep a separate backup and key.';
    const warn=btn('',who.child?childPage:activity);warn.id='people-warn';warn.hidden=true;$('app-header').after(warn);
    const update=()=>{
      const reviews=db.review.filter(r=>r.person===who.id&&['Possible multiple doses','Still uncertain'].includes(r.status));
      const issue=db.reports.some(r=>r.person===who.id&&r.issue&&!r.applied&&!r.reviewed&&r.issue!=='Already answered');
      const missing=db.grants.filter(g=>!g.revoked&&g.respond&&g.person===who.id).some(g=>{
        const p=X.peer(g.to);return !db.online||!p?.last||Date.now()-Date.parse(p.last)>180000;
      });
      warn.hidden=appLocked||(!reviews.length&&!missing&&!issue);
      warn.textContent=reviews.length?'Possible multiple doses · Review reports':issue?'Shared action needs review':'Device status unknown · Check before recording';
      if(panel.open&&screen===syncPage){const pos=panel.scrollTop;syncPage();panel.scrollTop=pos;}
      if(panel.open&&screen===shared&&JSON.stringify(db.inbox)!==lastView)message('Shared data changed. Reopen this view to see the latest update.');
    };
    addEventListener('jabbity:exchange',update);addEventListener('jabbity:unlocked',update);
    setInterval(update,60000);update();
  }
  window.showSharing=(token,action)=>{
    if(appLocked||!db)return;
    if(who.child)return childPage();
    if(typeof token!=='string')return shared();
    if(token.startsWith('report-')){
      const report=db.reports.find(r=>r.person===who.id&&sharedReportToken(r)===token);
      activity();
      if(report){
        const target=panel.querySelector('[data-review-for="'+token+'"]')?.parentElement||panel.querySelector('[data-report="'+token+'"]');
        target?.scrollIntoView({block:'center'});
      }
      return;
    }
    for(const item of db.inbox){
      if(sharedViewToken(item)===token)return item.view.closed?syncPage():shared(item.from,{item});
      if(item.view.closed)continue;
      const turn=item.view.turns?.find(t=>sharedTurnToken(item,t)===token);
      if(turn)return shared(item.from,{item,turn,action:({complete:'given',snooze:'snooze',skip:'skip'})[action]});
    }
    shared();message('This shared reminder has changed or ended. No reply was sent.');
  };
  panel.addEventListener('close',()=>{if(panel.open)return;PairCodes.stop();panel.replaceChildren();screen=null;});
})();
