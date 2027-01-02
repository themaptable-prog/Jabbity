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
    h.tabIndex=-1;h.focus({preventScroll:true});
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
    const s=section('One-use invitation',note('Scan or paste the one-use invitation. This connects you to Jabbity. Records stay private until someone chooses to share them.'));
    const field=input(s,'Invitation code','password');
    PairCodes.attach(s,field,'J2',btn,message);
    const display=input(s,'Your display name'),info=note('Invitation expires ten minutes after issue.');
    field.oninput=()=>{info.textContent='Service · '+(/^J2\.production\./.test(field.value)?'Production':/^J2\.stage\./.test(field.value)?'Staging':'Check invitation');};
    s.append(info,btn('Prepare private key',()=>{
      const name=required(display),text=required(field);
      if(!/^J2\.(stage|production)\.[a-zA-Z0-9_-]{43}$/.test(text))throw Error('Use the full invitation code, including the first part.');
      handKey('Join '+text.split('.')[1],async k=>{
        const d=V.fresh(name);
        try{Object.assign(d,await Continuity.redeem(text));}catch{throw Error('Invitation expired, already used or unavailable. Ask for a fresh invitation.');}
        V.create(k,d);await V.enter(k);
      },join);
    },'primary'));
  }
  function invitations(){
    start('Invite a device',invitations);
    const s=section('New connection',note('This code lets someone set up Jabbity on another device. It does not share your records.'));
    const label=input(s,'Name for this device');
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
    start(online?'Connect to Jabbity':'Protect records on this device',again);
    let settings;
    if(online){
      const cloud=section('Cloudflare connection',note('Use the service owner key for this service. Never enter your Cloudflare password or administrator token. This checks access with a random inbox. Only shared changes sync while unlocked. Backups are separate.'));
      settings=environment(cloud);
      cloud.append(btn('Keep on this device',()=>createAccount(false)));
    }
    const s=section('Your details',note('You can open every profile you manage here. To share only some records, connect the other person’s device separately.'));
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
          if(!Array.isArray(reply?.packets))throw Error('Jabbity could not confirm the connection. No account was created.');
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
    section('Review before using',note('Reconnect your phones and check alerts. Unsent updates and sharing permissions don’t carry over.'),
      note(db.people.map(p=>p.name+(p.child?' · managed child':'')).join(' / ')),
      note(db.online?'Connected. Add your other devices again.':'Reconnect before opening managed profiles.'),
      btn('Review family and access',()=>db.online?people():enrol('family')),btn('Check phone alerts',()=>{panel.close();openReminders({alerts:true});}),
      btn('Finish review',()=>{if(!db.online&&db.people.some(p=>p.child))return enrol('family');commit(d=>delete d.recovered);overview();}));
  }
  function overview(){
    if(who?.child)return childPage();
    start('People and sharing',overview,null);
    if(!db){
      const profile=section('My profile');
      const name=input(profile,'Name (optional)','text',V.storage.getItem('care.name')||'');
      profile.append(btn('Save name',()=>{V.storage.setItem('care.name',name.value.trim());panel.close();window.refreshCare?.();}));
      section('Family',btn('Add a child',()=>enrol('child')),btn('Create a family',()=>enrol('family'),'primary'),btn('Join a family',()=>enrol('join')));
      section('Backups',btn('Save or restore a file',filePage),btn('Keep an online copy',()=>enrol('backup')));
      const unlock=section('Returning to Jabbity');
      if(V.failed)unlock.append(note('Your saved details could not be opened. Use your key or restore a file.','caution'));
      unlock.append(btn('Unlock with a saved key',unlockPage),btn('Advanced setup',advanced));
      return;
    }
    section('Viewing '+who.name,btn('Choose person',choose),btn('People and families',()=>people()),btn('Add a child',()=>enrol('child')));
    const sharing=section('Sharing');
    if(db.online){
      sharing.append(btn('Share with a device',devices,'primary'),btn('Join a family',joinFamily),btn('Shared with me',shared),btn('Activity and review',activity));
      if(!db.pilot?.startsWith('JD1.'))sharing.append(btn('Create a setup invitation',invitations));
    }else sharing.append(btn('Set up sharing',()=>enrol('family')));
    section('This device',...(db.online?[btn('Sync and delivery',syncPage)]:[]),btn('Backups and recovery',filePage),
      ...(window.JabbityNative?.session?[btn('Remember this device',sessionPage)]:[]),
      btn('Connection settings',connection),btn('Lock and return to original records',V.lock));
  }
  function choose(){
    if(!db)return overview();
    start('Choose person',choose);
    const s=section('Profiles',help('Do alerts change?', 'Switching people keeps the other person’s alerts on. Save your edits before switching.'));
    for(const p of db.people){
      const b=btn(p.name+(p.child?' · Managed child':'')+(Profiles.alerts(p)?' · Alerts on':''),()=>V.switchTo(p.id),p.id===who.id?'primary':'');
      b.disabled=p.id===who.id;s.append(b);
    }
    s.append(btn('Manage people',()=>people()),btn('People and sharing',overview));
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
  // The full comparison value stays intact. Only the label and spacing change.
  function help(label,text){
    const item=node('details',null,'people-help'),summary=node('summary',label);
    item.append(summary,note(text));return item;
  }
  const deviceText=p=>['J1',p.sign,p.pub,p.address].join('.');
  const safetyCode=value=>node('code',V.fingerprint(value).match(/.{1,4}/g).join(' '),'check-code');
  function inspectCode(raw){
    const value=raw.trim(),[type,sign,pub,address,...extra]=value.split('.');
    if(type==='J2')throw Error('This is an invitation. Ask for the code under Show my code.');
    try{
      if(type!=='J1'||extra.length)throw Error();
      for(const part of [sign,pub,address])V.un(part,32);
    }catch{throw Error('Scan the other phone’s QR code or paste the full connection code.');}
    if(sign===X.me)throw Error('That is your own code. Ask the other person to open Show my code.');
    const saved=X.peer(sign);
    if(saved&&deviceText(saved)!==value)throw Error('The saved device details differ. Check with the other person before continuing.');
    return {value,sign,saved};
  }
  function showCode(card,back){
    start('My device code',null,back);
    const s=section('Let them scan this code',PairCodes.paint(card),
      note('On the other device, choose Add a device. Each of you needs to do this once.'));
    const plain=node('details',null,'people-help');
    plain.append(node('summary','Show text to copy'));
    const text=code(plain,'My connection code',card);
    plain.append(btn('Copy code',async()=>{
      try{await navigator.clipboard.writeText(card);message('Connection code copied. Send it privately.');}
      catch{text.focus();text.select();message('Select Copy on this device.');}
    }));
    s.append(plain);
    section('My safety code',safetyCode(card),note('They should see this exact code when checking your device. Compare every character.'),
      btn('Done',back,'primary'));
  }
  function verifyDevice(value,name,back,joinName=''){
    const {sign,saved}=inspectCode(value);
    if(!joinName&&saved?.verified)throw Error('You already added this device as '+saved.label+'.');
    if(!saved&&db.peers.some(p=>p.label.toLowerCase()===name.toLowerCase()))throw Error('Give this device a different name so you can tell the two apart.');
    if(joinName&&db.families.some(f=>f.name.toLowerCase()===joinName.toLowerCase()&&f.organiser!==sign))throw Error('That family name is already in use. Choose another name for this phone.');
    if(joinName&&db.families.some(f=>f.organiser===sign))throw Error('You already joined a family with this organiser.');
    start('Check their device',null,back);
    section('Compare with '+(saved?.label||name),note('Ask them to open Show my code. Does their safety code match this one exactly?'),
      safetyCode(value),note('Compare in person or on a call you trust. If anything differs, stop.'),
      help('Why check this?', 'This checks that you have the right device. Each phone has its own code. Check theirs against the one shown here, then swap roles.'));
    const finish=section(joinName?'Join '+joinName:'Connect this device',note('No records will be shared yet.'));
    finish.append(btn(joinName?'Codes match · Join family':'Codes match · Connect',async()=>{
      const current=inspectCode(value);
      if(current.saved!==saved||joinName&&db.families.some(f=>f.organiser===sign))throw Error('The device list changed. Start again.');
      X.confirmDevice(saved?.label||name,value,joinName);
      window.refreshCare?.();await devices();
      message('Device checked. Ask them to add this device too. Choose what to share when you’re ready.');
    },'primary'),btn('Codes differ · Cancel',devices));
  }
  async function addDevice(family=false,old={}){
    if(!db?.online)return family?enrol('join'):connection();
    start(family?'Join a family':'Add a device',null,family?home:devices);
    const s=section(family?'Family organiser':'Other device');
    const familyName=family&&input(s,'Family name (optional)','text',old.family||'');
    const name=input(s,family?'Organiser’s name (optional)':'Name for this device','text',old.name||'');
    const fallback=uniqueLabel(family?'Organiser':'Device',db.peers.map(p=>p.label),family?0:1);
    name.placeholder=fallback+' if left blank';
    const a=section('Get their code',note('Ask them to open People and sharing → Share with a device → Show my code.'));
    const c=input(a,'Paste their connection code','area',old.code||'');
    c.rows=2;c.className='device-entry';c.autocapitalize='none';
    PairCodes.attach(a,c,'J1',btn,message);
    const dest=a.querySelector('label');a.insertBefore(a.querySelector('.pair-actions'),dest);
    a.append(btn('Check their code',()=>{
      const draft={family:familyName.value||'',name:name.value.trim(),code:c.value.trim()};
      if(!draft.code){c.focus();throw Error('Scan or paste the other person’s code first.');}
      verifyDevice(draft.code,draft.name||fallback,()=>addDevice(family,draft),family?(draft.family.trim()||familyDefault()):'');
    },'primary'),help('What can I share safely?','Only exchange the connection code shown by Jabbity. Never send your recovery key or email verification code.'));
    const card=await X.card();
    if(s.isConnected&&panel.open)s.append(btn('Show my code',()=>showCode(card,()=>addDevice(family,{family:familyName.value,name:name.value,code:c.value}))));
  }
  function joinFamily(){return addDevice(true);}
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
    if(db?.online)return goal==='backup'?backups():goal==='join'?joinFamily():goal==='child'?childForm():people();
    if(db?.pilot)return connection(goal);
    const again=()=>enrol(goal);
    start(goal==='backup'?'Keep an online copy':goal==='join'?'Join a family':goal==='child'?'Add a child':'Create a family',again);
    const a=section('Check your email · 1 of 2',note(goal==='child'?'Use your own email to manage the child. They won’t need an address.':'Request a code and paste it below. Email cannot restore your records.'),help('How is my email used?','The email service uses your address to send a code. Jabbity does not keep a list of email addresses.'));
    const email=input(a,'Email address','email');
    emailControl(a,email);
    const verify=input(a,'Code from email','password');
    const name=!db&&input(a,'Name (optional)','text',V.storage.getItem('care.name')||'');
    const remember=!db&&window.JabbityNative?.session&&toggle(a,'Remember on this phone');
    if(remember)a.append(note('Anyone who unlocks this phone can access the saved profiles. With this off, restarting opens the original records until you unlock your records again.'));
    if(!db)a.append(note('We’ll copy your records into a protected profile. Changes there won’t update the original copy. Save your new key so you can open the profile again.','caution'));
    a.append(btn('Continue',async()=>{
      const text=required(verify);
      if(!/^J2\.production\.[A-Za-z0-9_-]{43}$/.test(text))throw Error('Paste the complete code from your email.');
      if(db){
        if(db.pilot)return connection(goal);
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
  window.carePeople=(which,sign)=>who?.child?childPage():({unlock:unlockPage,recovery:recoveryPage,shared:()=>shared(sign),backup:filePage,family:()=>db?.online?people(sign||''):enrol('family'),switch:choose}[which]||overview)();
  if(db?.online){
    const next=sessionStorage.getItem('care.setup');sessionStorage.removeItem('care.setup');
    if(next&&!who.child)setTimeout(()=>{if(!appLocked)enrol(next);},0);
  }
  function home(){
    if(who?.child)return childPage();
    if(!classicLayout)return overview();
    start(db?who.name:'People & sharing',home,null);
    if(!db){
      if(!offlinePreview)section('Share with another device',note('Share selected records with another device. Your original records and reminders stay here.'),btn('Connect to Jabbity',()=>createAccount(true),'primary'),btn('Join with invitation',join));
      const a=section('On this device',note(offlinePreview?'This local preview has no connection to Cloudflare. Save an encrypted copy before changing browsers.':'Use this device only. Connect later in Connection settings.'),btn('Protect records on this device',()=>createAccount(false),offlinePreview?'primary':''));

      if(V.failed)a.append(note('We couldn’t unlock your saved records. Your original records are still here.','caution'));
      const s=section('Unlock saved records');
      s.append(note('Unlocking replaces the active phone reminders and widget. Restarting opens the original records unless you choose to remember this phone. Keep a separate reminder method while testing.','caution'));
      const key=input(s,'Private key','password');
      s.append(btn('Unlock',()=>V.enter(required(key))),btn('Restore encrypted copy',restore));
      return;
    }
    const context=section('Viewing '+title(who),note('Signed in as '+person(db.owner)+'. The map, reports and widgets show the selected person. Other profiles may still receive alerts.'),
      btn('People & families',people),btn('Lock and return to original records',V.lock));
    context.classList.add('people-context');
    context.append(note((db.online?db.environment+' · '+(V.background()?'Background sync requested':'Sync while open'):'This device only')+' · '+db.people.length+' profiles'));
    if(db.people.length>1){
      const profiles=select(context,'Viewing person',db.people.map(p=>[p.id,title(p)]));profiles.value=who.id;
      profiles.onchange=()=>{const id=profiles.value;profiles.value=who.id;if(id!==who.id)confirmStep('Switch person','Open '+person(id)+'? Local alerts and widgets will follow this person.',()=>V.switchTo(id),home);};
    }
    const n=db.review.filter(r=>r.person===who.id&&['Possible multiple doses','Still uncertain'].includes(r.status)).length;
    const sharing=section('Shared activity',
      btn('Shared with me',shared,'primary'),btn('Activity & review'+(n?' · '+n:''),activity),
      btn('Share with a device',()=>db.online?devices():connection()),btn('Sync & delivery status',syncPage),btn('Connection settings',connection));
    sharing.classList.add('people-grid');
    if(db.online&&!db.pilot?.startsWith('JD1.'))sharing.append(btn('Invite a device',invitations));
    const security=section('Device and recovery',btn('Encrypted backups',backups));
    if(window.JabbityNative?.session)security.append(btn('This phone · '+(V.remembered()?'Remembered':'Ask on restart'),sessionPage));
    if(db.backupFailure)security.append(note('Last automatic backup failed. Check storage and connection.','caution'));
  }
  function sessionPage(){
    start('This phone',sessionPage);
    const s=section('Remember this phone',note('Remembering lets anyone who can open this phone return to this account. Lock and return to original records removes the saved key from this phone.'));
    if(db.lastJob)s.append(note('Last closed-app check · '+fmt(db.lastJob.time)+' · '+(db.lastJob.success?'Relay checked':'Incomplete. Open Sync & delivery status.')));
    const remember=toggle(s,'Remember on this phone',V.remembered());
    const bg=toggle(s,'Background sync',V.background());
    const refresh=()=>{s.querySelectorAll('[aria-pressed]')[1].disabled=!db.online||!remember();};
    s.querySelector('[aria-pressed]').addEventListener('click',refresh);refresh();
    s.append(help('When do updates arrive?', 'Remember this phone and stay signed in. Android decides when to check. Open Jabbity to check now.'),
      btn('Save phone settings',async()=>{await V.trust(remember(),bg()&&remember());home();},'primary'));
  }
  function uniqueLabel(base,used,number=0){
    const taken=new Set(used.map(x=>x.toLowerCase()));
    if(!number&&!taken.has(base.toLowerCase()))return base;
    let n=number||2;
    while(taken.has((base+' '+n).toLowerCase()))n++;
    return base+' '+n;
  }
  const familyDefault=()=>uniqueLabel('My family',db.families.map(f=>f.name));
  const managed=f=>!f.organiser&&f.roles[who.id]==='Admin';
  function changed(text,edit){
    const n=node('section',null,'setup-saved');n.setAttribute('role','status');
    n.append(note(text));if(edit){
      panel.querySelector('.edit-names')?.remove();
      n.append(btn('Edit names',edit));
    }
    error.after(n);panel.scrollTop=0;window.refreshCare?.();
  }
  function rename(family='',pid=who.id){
    const back=()=>people(family);
    start('Edit names',null,back);
    const a=section('Names on this device'),f=db.families.find(x=>x.id===family&&(managed(x)||x.organiser&&x.roles[who.id]));
    const label=f&&input(a,'Family name','text',f.name);
    const edits=db.people.filter(p=>p.id===who.id||p.id===pid||f?.roles[p.id]||(!family&&who.id===db.owner)).map(p=>
      [p,input(a,p.id===who.id?'Your name':p.name,'text',p.name)]);
    a.append(btn('Save names',()=>{
      const name=label&&required(label);
      if(f&&db.families.some(x=>x.id!==f.id&&x.name.toLowerCase()===name.toLowerCase()))throw Error('That family name is already in use.');
      const names=edits.map(([,n])=>required(n));
      commit(d=>{
        if(f)d.families.find(x=>x.id===f.id).name=name;
        edits.forEach(([p],i)=>d.people.find(x=>x.id===p.id).name=names[i]);
      });
      $('active-profile').textContent='Viewing '+who.name+' · People & sharing';
      back();changed('Names saved.');
    },'primary'));
  }
  function childForm(family=''){
    if(!db?.online)return enrol('child');
    if(who.child)return childPage();
    start('Add a child',null,()=>people(family));
    personFields(family,true);
  }
  function personFields(family,childOnly=false){
    const a=section(childOnly?'Child’s profile':'Add a person');
    const name=input(a,'Display name');
    const child=childOnly?()=>true:db.online?toggle(a,'Managed child'):()=>false;
    const homes=db.families.filter(managed),selected=homes.find(f=>f.id===family);
    const auto=selected||(!family&&homes.length===1?homes[0]:null);
    const pick=select(a,'Add to family',[['','Choose a family'],...homes.map(f=>[f.id,f.name]),['new','Create a new family']]);
    const hint=note('', 'setup-hint'),protection=note('A child can export their records but cannot remove their profile. Nothing is shared with another phone.','caution');
    const fallback=()=>uniqueLabel(child()?'Child':'Person',db.people.map(p=>p.name),child()?1:db.people.length+1);
    function preview(){
      const needsChoice=child()&&!auto&&homes.length>0;
      pick.parentNode.hidden=!needsChoice;protection.hidden=!child();
      const target=child()?auto||homes.find(f=>f.id===pick.value):selected;
      hint.textContent=target?'Adding to '+target.name:child()&&(!needsChoice||pick.value==='new')?'We’ll create “'+familyDefault()+'”. You can rename it later.':'';
      hint.hidden=!hint.textContent;
      name.placeholder=fallback()+' if left blank';
    }
    if(!childOnly&&db.online)a.querySelector('[aria-pressed]').addEventListener('click',preview);
    pick.onchange=preview;preview();
    a.append(hint,protection,help('Who can manage a child?', 'Adults who manage the family can make changes here. Use your recovery key to return from a child’s profile. Connecting another phone is a separate step.'));
    a.append(btn(childOnly?'Save child':'Add person',()=>{
      const isChild=child(),choose=isChild&&!auto&&homes.length>0;
      const target=isChild?auto||homes.find(f=>f.id===pick.value):selected;
      if(choose&&!target&&pick.value!=='new'){pick.focus();throw Error('Which family should this child belong to?');}
      const label=name.value.trim()||fallback();
      const saved=commit(d=>{
        const p=V.person(label,isChild);
        let home=target&&d.families.find(x=>x.id===target.id&&managed(x));
        if(target&&!home)throw Error('This family changed. Open it again before adding someone.');
        if(isChild){
          if(!d.online||who.child)throw Error('Sign in as an adult to add a child.');
          if(!home){
            home={id:V.random(18),name:familyDefault(),roles:{[who.id]:'Admin'}};
            d.families.push(home);
          }
        }
        d.people.push(p);if(home)home.roles[p.id]='Member';
        return {id:home?.id||'',pid:p.id,text:(home&&!target?'Created “'+home.name+'”. ':'')+'Added '+label+(home?' to '+home.name:'')+'.'};
      });
      people(saved.id);changed(saved.text,()=>rename(saved.id,saved.pid));
    },'primary'));
    if(!db.online)a.append(btn('Add a child',()=>enrol('child')));
  }
  function people(family=''){
    if(who?.child)return childPage();
    start('People & families',people);
    const s=section('Choose a person');
    if(db.families.length){
      const f=select(s,'Family',[['','All people'],...db.families.map(x=>[x.id,x.name])]);f.value=family;f.onchange=()=>people(f.value);
    }
    for(const p of db.people){
      const role=db.families.find(x=>x.id===family)?.roles[p.id];
      if(family&&!role)continue;
      const active=p.id===who.id;
      if(active){s.append(note('Viewing '+p.name,'setup-hint'));continue;}
      s.append(btn(p.name+(p.child?' · Managed child':''),()=>V.switchTo(p.id)));
    }
    s.append(btn('Edit names',()=>rename(family),'edit-names'),help('What changes when I switch?', 'You’ll see that person’s medications and history. Save any edits first. Other phones keep their own alerts.'));
    personFields(family);
    if(!db.online){section('Family',btn('Create a family',()=>enrol('family')));return;}
    const b=section('New family');
    const label=input(b,'New family name');label.placeholder=familyDefault()+' if left blank';
    b.append(btn('Create family',()=>{
      const name=label.value.trim()||familyDefault(),id=V.random(18);
      if(db.families.some(f=>f.name.toLowerCase()===name.toLowerCase()))throw Error('That family name is already in use.');
      commit(d=>d.families.push({id,name,roles:{[who.id]:'Admin'}}));people(id);
      changed('Created “'+name+'”. No records were shared.',()=>rename(id));
    }));
    section('Other phones',btn('Share with a device',devices),btn('Check delivery',syncPage),...(!classicLayout?[btn('Join a family',joinFamily)]:[]));
    for(const family of db.families){
      if(family.organiser){
        section(family.name,note('Connected to '+(X.peer(family.organiser)?.label||'organiser')),btn('Edit '+family.name,()=>rename(family.id)),btn('Shared records',()=>shared(family.organiser)));
        continue;
      }
      if(!managed(family))continue;
      const c=section(family.name,btn('Edit '+family.name,()=>rename(family.id)),help('Who can make changes?', 'An admin can add people and change this list. Choosing a role here never sends someone your records. To share, connect their phone and choose what they can see.')),controls=[];
      const controlsBox=classicLayout?c:node('details',null,'people-help');
      if(!classicLayout){controlsBox.append(node('summary','Manage members'));c.append(controlsBox);}
      for(const p of db.people){
        const choices=p.child?['Member']:['Admin','Member','Viewer'];if(!p.child||!family.roles[p.id])choices.push('Outside family');
        const control=select(controlsBox,p.name,choices.map(x=>[x,x]));control.value=family.roles[p.id]||'Outside family';controls.push([p.id,control]);
      }
      controlsBox.append(btn('Save roles',()=>{
        const roles=Object.fromEntries(controls.map(([id,n])=>[id,n.value]).filter(([,v])=>v!=='Outside family'));
        if(!Object.keys(roles).some(id=>roles[id]==='Admin'&&!db.people.find(x=>x.id===id)?.child))throw Error('Choose at least one adult to manage this family.');
        commit(d=>{d.families.find(x=>x.id===family.id).roles=roles;});people();changed('Family members updated.');
      }));
    }
  }
  function environment(s){
    const env=select(s,'Service',[['stage','Staging'],['production','Production']]);
    if(db)env.value=db.environment;
    const token=input(s,db?.pilot?.startsWith('JD1.')?'Replacement access key (optional)':'Pilot access key','password');
    return ()=>({environment:env.value,pilot:token.value.trim()||db?.pilot});
  }
  function connection(goal=''){
    start('Connection settings',connection);
    const s=section('Sharing and updates',note('Your phone handles reminders. Jabbity checks for shared changes while open and during enabled background checks.'),
      help('What goes online?', 'Your selected shared data is encrypted. The service can see device addresses, transfer sizes and timing. Your email cannot restore your records.'));
    const tech=node('details');tech.append(node('summary','Advanced service settings'));s.append(tech);
    const cfg=environment(tech);
    if(db.pilot)tech.append(note('Leave blank to keep current access.'));
    const alerts=toggle(s,'In-app sync notices',db.alerts);
    const phone=toggle(s,'Phone alerts for shared reminders',db.sharedAlerts!==false);
    const notify=toggle(s,'Notify me of shared changes',db.changeNotice);
    s.append(help('Where do I see updates?', 'Turn on phone alerts to receive shared reminders. Other updates appear while Jabbity is open.'));
    s.append(btn('Save and check connection',async()=>{
      const next=cfg();
      if(!next.pilot||next.pilot.length<32||next.pilot.length>160)throw Error('Open Advanced service settings and enter the access key for this service.');
      if(next.environment!==db.environment&&(db.peers.length||db.pilot))throw Error('Use a separate account for a different environment.');
      await X.call('pull',{secret:db.read},next);
      commit(d=>Object.assign(d,next,{alerts:alerts(),sharedAlerts:phone(),changeNotice:notify(),online:true}));if(goal)enrol(goal);else syncPage();await X.sync(true);
    },'primary'),btn('Disconnect service',async()=>{if(db.people.some(p=>p.child))throw Error('Managed child profiles require a connection.');if(V.background())await V.trust(true,false);commit(d=>{d.online=false;});home();}));
  }
  const fieldsText={time:'Time',amount:'Amount and unit',site:'Site name'};
  const whatFields=keys=>keys.map(key=>fieldsText[key]||key).join(' · ');
  async function devices(){
    start('Share with a device',devices);
    const s=section('Connect two devices',note('Show your code on one device and scan it on the other. Then swap.'));
    const card=await X.card();
    if(!s.isConnected||!panel.open)return;
    s.append(btn('Show my code',()=>showCode(card,devices),'primary'),btn('Add a device',()=>addDevice()),
      help('What does connecting do?','You can choose a medication to share once you check the other device. No one gets access automatically. Add each phone or tablet separately.'));
    for(const p of db.peers){
      const group=section(p.label);
      const edit=node('details',null,'people-help');edit.append(node('summary','Rename this device'));
      const label=input(edit,'Device name','text',p.label);
      edit.append(btn('Save device name',()=>{
        const name=required(label);
        if(db.peers.some(x=>x!==p&&x.label.toLowerCase()===name.toLowerCase()))throw Error('That name is already in use.');
        commit(d=>{d.peers.find(x=>x.sign===p.sign).label=name;});return devices();
      }));group.append(edit);
      if(!p.verified)group.append(note('Waiting for you to check this device.'),btn('Check their code',()=>verifyDevice(deviceText(p),p.label,devices)));
      else {
        group.append(note('Device checked · '+(p.last?'Last heard from them '+fmt(p.last):'No updates received yet')),
          btn('Share from '+who.name,()=>share(p),'primary'));
        const check=node('details',null,'people-help');
        check.append(node('summary','Check their safety code'),safetyCode(deviceText(p)));
        group.append(check);
      }
      for(const g of db.grants.filter(g=>g.to===p.sign&&!g.revoked)){
        group.append(note(person(g.person)+' / '+g.alias+' · '+whatFields(g.fields)+(g.respond?' · can reply':' · view only')+
          (g.event?' · selected record':'')+' · '+(g.start?fmt(g.start):'all history')+' – '+(g.end?fmt(g.end):'ongoing'),'logrow'),
          btn('Stop sharing '+g.alias,()=>confirmStep('Stop sharing','Stop sending '+g.alias+' to '+p.label+'? They may still have copies of previous records.',async()=>{X.revoke(g);X.sync();return devices();},devices)));
      }
      group.append(btn('Disconnect device',()=>confirmStep('Disconnect device','Disconnect '+p.label+'? You will lose shared views from this device. Stop sharing and check delivery first.',()=>{
        if(db.grants.some(g=>g.to===p.sign&&!g.revoked)||db.out.some(o=>o.to===p.sign&&o.text&&o.kind==='view'))throw Error('Stop all sharing with this device and wait for delivery first.');
        commit(d=>{d.peers=d.peers.filter(q=>q!==p);d.inbox=d.inbox.filter(i=>i.from!==p.sign);d.out=d.out.filter(i=>i.to!==p.sign);});return devices();
      },devices)));
    }
  }
  function share(p,draft={}){
    if(!p.verified||X.peer(p.sign)!==p||who.child)return devices();
    start('Share with '+p.label,null,devices);
    const a=section('From '+who.name);
    const available=state.groups.filter(g=>g.name!=='Site'||g.use||g.schedule||g.notes||g.quantity||g.followUps.length||state.events.some(v=>v.gid===g.gid)||state.entries.some(v=>v.gid===g.gid));
    if(!available.length){
      a.append(note('Choose what to share after you save your first medication.'));
      if(window.addBeforeSharing)a.append(btn('Add a medication',()=>{
        if(window.careDirty?.())throw Error('Save the open medication before adding another.');
        panel.close();window.addBeforeSharing(m=>share(p,{gid:m.gid}));
      },'primary'));
      a.append(btn('Done',devices));return;
    }
    const group=select(a,'Medication',[['','Choose a medication'],...available.map(g=>[g.gid,g.name])]);
    const event=select(a,'Records',[]);
    const label=input(a,'Name they will see','text',draft.alias||'');
    const neutral=uniqueLabel('Medication',db.grants.filter(g=>g.to===p.sign).map(g=>g.alias),1);
    label.placeholder=neutral+' if left blank';
    a.append(help('Which name is shared?','They see the name you enter here. You can use a description instead of the medication name. A site name or amount may also identify the medication.'));
    const range=node('details',null,'people-help');range.append(node('summary','Limit by date'));
    const date=t=>t?toLocalInput(t).slice(0,10):'';
    const from=input(range,'Start on (optional)','date',date(draft.start)),until=input(range,'Stop before (optional)','date',date(draft.end));
    range.open=!!(draft.start||draft.end);
    range.append(note('The first date is included. Only records before the second date are included. Dates use your local time. To end access, choose Stop sharing.'));
    a.append(range);
    const fields=section('What can they see?',note('Notes and exact body positions stay private.'));
    const keys=Object.keys(fieldsText);
    const choices=keys.map(k=>statusButton(fieldsText[k],!!draft.fields?.includes(k)));
    fields.append(...choices);
    const actions=section('Can they reply?');
    const reply=statusButton('Allow reminder replies',!!draft.respond),explain=note('');
    actions.append(reply,explain,help('What can a reply do?','They can report a completion, skip or snooze. They cannot edit the schedule. You may need to review conflicting reports.'));
    const review=btn('Review before sharing',()=>{
      if(!groupById(group.value)){group.focus();throw Error('Which medication do you want to share?');}
      const cfg={to:p.sign,alias:label.value.trim()||neutral,gid:group.value,event:event.value,start:from.value?new Date(from.value+'T00:00').toISOString():'',
        end:until.value?new Date(until.value+'T00:00').toISOString():'',fields:keys.filter((k,i)=>choices[i].checked),respond:reply.checked};
      if(cfg.start&&cfg.end&&cfg.start>=cfg.end)throw Error('The stop date must be after the start date.');
      if(!cfg.fields.length){choices[0].focus();throw Error('Choose at least one detail to share.');}
      const view=X.project({...cfg,id:'preview'});
      if(cfg.event&&!view.records.length)throw Error('The selected record is outside these dates. Change the dates or record.');
      const back=()=>share(p,cfg),owner=who.id,med=groupById(cfg.gid).name;
      start('Review sharing',null,back);
      section(who.name+' → '+p.label,note('Your medication · '+med),note('Shown to them as “'+cfg.alias+'”'+(!label.value.trim()?' · Suggested name':'')),
        note(whatFields(cfg.fields)),note(cfg.event?'One record selected · '+fmt(state.events.find(v=>v.eid===cfg.event)?.at):
          view.records.length+(view.records.length===1?' record now':' records now')+' · Includes future records within these dates'),
        note((cfg.start?'From '+fmt(cfg.start):'All past dates')+(cfg.end?' · Before '+fmt(cfg.end):' · No end date')));
      const confirm=section(cfg.respond?'They can reply':'View only',
        note(cfg.respond?'They will also see open and upcoming reminders, expected amounts and review results. They can report completion, snooze or skip.':'They can see the selected details only.'),
        note('Stopping later cannot take back copies they already have.'));
      confirm.append(btn('Share with '+p.label,async()=>{
        if(who.id!==owner||X.peer(p.sign)!==p||!p.verified||groupById(cfg.gid)?.name!==med||!storeCurrent()||
            JSON.stringify(X.project({...cfg,id:'preview'}))!==JSON.stringify(view))throw Error('Records changed. Go back and check the details again.');
        X.grant(cfg);X.sync();await devices();
        message('Sharing saved. Check Sync and delivery to see when it arrives.');
      },'primary'),btn('Change details',back),btn('Cancel',devices));
    },'primary');
    actions.append(review);
    function update(){
      const valid=!!groupById(group.value);
      reply.disabled=!valid||!!event.value;
      if(reply.disabled)reply.checked=false;
      if(reply.checked)choices[0].checked=choices[1].checked=true;
      choices[0].disabled=choices[1].disabled=reply.checked;
      explain.textContent=reply.checked?'Replies also share reminder times, amounts and review results. Time and amount are required.':
        event.value?'Replies are available only when sharing a whole medication.':valid?'View only. They cannot change reminders.':'Choose a medication to see reply options.';
      event.disabled=!valid;
    }
    function redraw(){
      event.replaceChildren(new Option('Past and future',''));
      const records=state.events.filter(e=>e.gid===group.value).sort((a,b)=>b.at.localeCompare(a.at));
      const totals=new Map(),seen=new Map();
      for(const e of records)totals.set(fmt(e.at),(totals.get(fmt(e.at))||0)+1);
      for(const e of records){
        const at=fmt(e.at),amount=e.quantity?' · '+quantityText(e.quantity):'';
        seen.set(at,(seen.get(at)||0)+1);
        event.add(new Option(at+amount+(totals.get(at)>1?' · '+seen.get(at)+' of '+totals.get(at):''),e.eid));
      }
    }
    group.value=draft.gid||(available.length===1?available[0].gid:'');redraw();
    if(draft.event){event.value=draft.event;if(!event.value){group.value='';redraw();label.value='';}}
    group.onchange=()=>{redraw();label.value='';reply.checked=false;choices.forEach(b=>b.checked=false);update();};
    event.onchange=reply.onchange=update;update();
  }
  function shared(onlyPeer='',focus=null){
    start('Shared with me',shared);lastView=JSON.stringify(db.inbox);
    const s=section('Shared records',note('Shared records stay separate from your history. Receiving an update does not confirm that a dose was taken.'));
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
        a.append(note(v.records.length+' records · '+whatFields(v.fields)));
        const details=node('details');details.append(node('summary','View records'));
        for(const row of v.records.slice().reverse())details.append(note(v.fields.map(k=>(fieldsText[k]||k)+' · '+(k==='time'&&row.time?fmt(row.time):row[k]??'Not recorded')).join(' / '),'logrow'));
        a.append(details);
      }
      if(!s.nextSibling)s.after(note('No current shares.','caution'));
    };
    peers.onchange=()=>{focus=null;paint();};paint();
  }
  function activity(){
    start('Activity & review',activity);
    section('Review for '+who.name,note('Check who actually took or gave the dose. Two people may be reporting the same event.'));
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
      s.append(note((groupById(a.gid)?.name||'Medication')+' · '+fmt(a.at)+' · on this device · '+({actioned:'Completed',snoozed:'Snoozed',ignored:'Skipped',moved:'Moved',deleted:'Removed'}[a.kind]||'Updated')+' · '+fmt(a.changedAt),'logrow'));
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
      if(replies.length)section(profile.name,note(replies.length+' replies waiting for review'),btn('Review replies',async()=>{if(profile.id!==who.id)return V.switchTo(profile.id);await X.sync(true);activity();}));
    }
    const info=X.info(),s=section(db.online?(V.background()?'Checks for updates in the background':'Checks for updates while open'):'Offline',note('Last checked · '+fmt(info.lastSync)+'. Received means the other device saved the update. The person may still need to review it.'));
    if(info.lastError)s.append(note(info.lastError,'caution'));
    s.append(btn(db.online?'Check for updates and retry':'Configure connection',async()=>{if(!db.online)return connection();await X.sync(true);syncPage();},'primary'));
    for(const p of db.peers.filter(p=>p.verified)){
      const a=section(p.label,note('Last heard from this device · '+fmt(p.last)),btn('Ask for the latest updates',async()=>{X.request(p);await X.sync(true);syncPage();}));
      for(const o of db.out.filter(o=>o.to===p.sign&&o.kind!=='ack').reverse()){
        a.append(note(person(o.person)+' · '+({view:'Shared records',answer:'Reminder reply',request:'Update request',outcome:'Reply status',ping:'Connection check'}[o.kind]||'Update')+' · '+fmt(o.at)+' · '+(o.result||o.status)+(o.received?' '+fmt(o.received):''),'logrow'));
      }
    }
  }
  function backups(){
    start('Encrypted backups',backups);
    section('Account recovery',note('Includes the profiles, family roles and records on this device. Keep the key separately. After restoring, reconnect each device.'),help('What is left out?', 'Shared records from others, unsent updates, connection details and delivery history are excluded.'),
      btn('Save encrypted file',window.vaultDownload,'primary'),btn('Export only '+who.name,()=>handKey('Independent copy',async k=>{
        if(await download(V.archive(true,k)))backups();
      },backups)),btn('Restore to a new account',restore));
    if(!db.online){section('Online backup',btn('Keep an online copy',()=>enrol('backup')));return;}
    const settings=section('Automatic backups',help('When does this run?', 'While Jabbity is open or when Android checks for updates in the background. Keep a separate backup file too.'));
    const freq=select(settings,'Back up every',[['0','Manual only'],...Continuity.intervals.map(h=>[String(h),h<24?h+' hours':h/24+' day'+(h===24?'':'s')])]);
    const keep=select(settings,'Versions to keep',[1,2,3,4,5].map(i=>[String(i),String(i)]));
    freq.value=String(db.backupHours||0);keep.value=String(db.retention||1);
    settings.append(note('Last verified · '+fmt(db.lastBackup)),btn('Save backup settings',()=>{
      const apply=()=>{commit(d=>{d.backupHours=+freq.value;d.retention=+keep.value;});backups();message('Saved. Your new limit applies at the next backup.');Continuity.due();};
      if(+keep.value<(db.retention||1))confirmStep('Keep fewer backups','Older versions beyond this limit are deleted on the next upload.',apply,backups);else apply();
    }));
    const a=section('Online backup',note('Save your backup code and your original private key separately. You need both to recover an online copy.'),
      help('Why two codes?', 'The backup code finds your online copy. Your key unlocks it. Keep both private. You will also need access to the same service.'));
    const saved=node('details',null,'people-help');saved.append(node('summary','Show my backup code'));code(saved,'Backup code',db.backup);a.append(saved);
    a.append(btn('Upload and verify',()=>confirmStep('Save online backup','Keep the latest '+(db.retention||1)+' versions in '+db.environment+'. Older copies will be removed.',async()=>{
      const time=await Continuity.upload();backups();message('Uploaded and verified · '+fmt(time));
    },backups)),btn('Delete online backups',()=>confirmStep('Delete all versions','This will stop automatic backups and remove every online version. Keep a verified external file.',()=>confirmStep('Confirm permanent removal','This action cannot be undone.',async()=>{
      await Continuity.remove();backups();message('Online backups removed.');
    },backups),backups)));
  }
  function restore(){
    start('Restore encrypted copy',restore);
    const s=section('Restore without replacing data',note('Restoring creates a separate copy on this device. Your existing records stay in place.'));
    const key=input(s,'Key for this backup','password'),file=input(s,'Encrypted file','file');
    function read(body){
      const {data,logs,date}=V.restore(required(key),body);if(verified)Object.assign(data,verified);
      confirmStep('Restore copy',fmt(date)+' · '+data.people.length+' people · '+Object.values(logs).reduce((n,x)=>n+JSON.parse(x).events.length,0)+' records. This creates a new device identity. Reconnect peers, pending work and alerts separately.',()=>handKey('Save a new key',k=>{
        V.create(k,data,logs);return V.enter(k);
      },restore),restore);
    }
    s.append(btn('Validate file',async()=>{if(!file.files.length)throw Error('Choose an encrypted file.');read((await file.files[0].text()).trim());}));
    const cloud=section('Recover an online copy'),slot=input(cloud,'Backup code','password');
    const advanced=node('details');advanced.append(node('summary','Existing service credentials'));cloud.append(advanced);
    const settings=environment(advanced);let verified;
    if(!db?.online){
      const addr=input(cloud,'Email address','email'),token=input(cloud,'Verification code','password');
      emailControl(cloud,addr);
      cloud.append(
        btn('Verify code',async()=>{verified=await Continuity.redeem(required(token));message('Verified. Now download and check your backup.');}));
    }
    const cfg=()=>verified||settings();
    const versions=select(cloud,'Version',[['','Latest verified upload']]);
    slot.oninput=()=>versions.replaceChildren(new Option('Latest upload',''));
    cloud.append(btn('List versions',async()=>{
      const r=await X.call('backup/list',{secret:required(slot)},cfg());
      versions.replaceChildren(new Option('Latest upload',''),...r.versions.map(t=>new Option(fmt(t),String(t))));
      message(r.versions.length+' versions available');
    }),btn('Download and check',async()=>read((await X.call('backup/get',{secret:required(slot),...(versions.value?{written:+versions.value}:{})},cfg())).body)));
  }
  panel.addEventListener('close',()=>window.refreshCare?.());
  $('people-open').onclick=home;
  $('people-data').onclick=home;
  if(db){
    try{localStorage.setItem('jabbity.has-protected','yes');}catch{}
    const current=btn('Viewing '+who.name+' · People & sharing',home);
    current.id='active-profile';$('app-header').after(current);
    $('btn-export').textContent='Encrypted backup';$('btn-import').classList.add('plain-only');
    $('btn-export').parentElement.nextElementSibling.textContent='Open People and sharing to restore a backup or export one person’s records.';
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
