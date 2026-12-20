/* Only Android registers this private native plugin. All network requests are
   click-driven. Only the version and schema number cross the update bridge. */
'use strict';
(() => {
  const native=window.JabbityNative;
  if (native?.platform!=='android' || !native.updates) return;
  const api=native.updates;
  const panel=$('android-updates'), output=$('update-result'), info=$('update-history');
  const button=id=>$('update-'+id);
  const controls=[...panel.querySelectorAll('button')];
  let phase='idle', candidate=null, busy=false, exported=false, checked=null, generation=0;
  window.updateDialogOpen=()=>busy;
  const summary=copy=>copy.groups+' groups · '+copy.markers+' markers · '+copy.records+' records · '+
    copy.pending+' awaiting placement · '+copy.reminders+' schedules · '+copy.responses+' responses';
  const snapshot=()=>JSON.stringify([state.groups,state.entries,state.events,state.occurrences,state.responses,state.styles,state.rules]);
  function paint() {
    panel.setAttribute('aria-busy',String(busy));
    const staged=['ready','permission','installer'].includes(phase);
    for (const b of controls) b.disabled=busy;
    button('check').hidden=phase!=='idle';
    button('download').hidden=phase!=='available';
    button('save').hidden=!staged;
    button('save').textContent=exported?'Save another backup':'Save backup to a file';
    button('permission').hidden=phase!=='permission';
    button('install').hidden=!staged;
    button('install').disabled=busy || (candidate?.preview && !exported);
    button('install').textContent=phase==='permission'?'Retry installation':phase==='installer'?'Reopen Android installer':
      candidate?.preview?'Install separate release':'Continue to Android';
    button('discard').hidden=phase==='idle';
    button('discard').textContent=phase==='installer'?'Close':'Cancel update';
    const copy=window.updateDataStatus?.();
    info.hidden=!copy;
    if (copy) info.textContent=copy.message+(Number.isInteger(copy.records)?' '+summary(copy):'');
  }
  function say(text,error=false) {
    output.textContent=text;
    output.dataset.error=error?'yes':'no';
  }
  function reset() {
    phase='idle';candidate=null;checked=null;exported=false;
  }
  function action(id,fn) {
    button(id).onclick=async()=>{
      if (appLocked || busy || button(id).hidden || button(id).disabled) return;
      const ticket=generation;
      const active=()=>ticket===generation && !appLocked;
      busy=true;
      paint();
      try { await fn(active); }
      catch (err) {
        if (active()) say(err?.message || 'Could not update. Keep the installed app and try again.',true);
      } finally {
        busy=false;
        paint();
        if (ticket===generation && !panel.closest('[hidden]') && button(id).hidden)
          controls.find(b=>!b.hidden && !b.disabled)?.focus({preventScroll:true});
        window.dispatchEvent(new Event('jabbity:editor-closed'));
      }
    };
  }
  action('check',async active=>{
    say('Checking the latest public release on GitHub…');
    const result=await api.check();
    if (!active()) return;
    const messages={
      current:'No newer compatible release is available.',
      empty:'No public release is available yet. Android builds in GitHub Actions become updates only after a signed release is published.',
      installed:'A separate signed Jabbity app is already installed. Open it and check for updates there.'
    };
    if (Object.hasOwn(messages,result.status)) return say(messages[result.status]);
    if (result.status!=='available' || !/^\d{4}\.\d\d\.\d\d\.[1-9]\d*$/.test(result.version) ||
        !Number.isSafeInteger(result.bytes) || result.bytes<=0 || typeof result.preview!=='boolean')
      throw Error('Unexpected release details. Check again later.');
    phase='available';candidate=result;
    const amount=(result.bytes/1048576).toFixed(1)+' MB';
    say('Jabbity v'+result.version+' · '+amount+'\n'+(result.preview?
      'This preview uses a separate app ID. The signed release installs beside it. Save your backup and restore it in the release before switching alerts.':
      'This updates the installed app. Jabbity checks the APK, signing key and data compatibility before asking Android to install.'));
  });
  const parameters=()=>({version:candidate.version,schema:SCHEMA});
  function prepare() {
    checked=null;exported=false;
    const copy=window.prepareUpdateData();
    if (copy.status!=='prepared') throw Error('Data verification failed. Check Settings under Data.');
    checked=snapshot();
  }
  function validCopy() {
    return checked!==null && window.updateDataStatus()?.status==='prepared' && storeCurrent() &&
      !storeRefused() && !storageWarned && snapshot()===checked;
  }
  action('download',async active=>{
    say('Downloading and checking the APK from GitHub…');
    const result=await api.download(parameters());
    if (!active()) return;
    if (result.status!=='verified' || result.version!==candidate.version || result.preview!==candidate.preview)
      throw Error('The download could not be verified.');
    prepare();
    phase='ready';
    say('Verified v'+candidate.version+'. '+(candidate.preview?
      'Save a private backup outside the preview. The new release starts with an empty log.':
      'Your local safety copy is ready. We recommend saving a separate backup before continuing.'));
  });
  action('save',async active=>{
    if (!validCopy()) prepare();
    const success=await window.exportUpdateBackup();
    if (!active()) return;
    exported=success && validCopy();
    say(exported?'Check that you can find the JSON file before continuing.':'Backup not confirmed. Save your backup again.',!exported);
  });
  action('install',async active=>{
    if (!validCopy()) {
      phase='ready';
      prepare();
      return say('Your log changed. A new copy has been checked. Save this latest backup and review it before continuing.');
    }
    const preview=candidate.preview;
    const question=preview?
      'Have you saved and located the JSON backup? Android will install Jabbity v'+candidate.version+' separately. Restore the file there. Keep this preview until you verify your records.':
      'Open Android to update Jabbity to v'+candidate.version+'? Your log has been validated and a local safety copy is ready. After installation Jabbity checks your data again.';
    if (!await confirmBox(question,preview?'I have the backup':'Continue') || !active()) return;
    if (!validCopy() || (preview && !exported)) throw Error('Your log changed. Verify the backup again.');
    const result=await api.install(parameters());
    if (!active()) return;
    if (result.status==='permission') {
      phase='permission';
      return say('Android needs permission for Jabbity to request installation. Allow this source in Android settings, return and retry. You can turn it off afterwards.');
    }
    if (result.status!=='installer') throw Error('Android could not open the installer. Try again.');
    phase='installer';
    say('Finish in the Android installer. '+(preview?
      'Open the signed app, restore your JSON, verify the counts, then transfer phone alerts.':
      'Reopen Jabbity afterwards and check the version and validation status here.'));
  });
  action('permission',async active=>{
    await api.allowInstalls(parameters());
    if (active()) say('Return here after allowing installation. Tap Retry installation to continue.');
  });
  action('discard',async()=>{
    reset();say('The update has been closed. Your local backup stays available under Data.');
    await api.discard();
  });
  window.addEventListener('jabbity:cleared',()=>{
    generation++;reset();say('');paint();api.discard().catch(()=>{});
  });
  window.addEventListener('jabbity:view',()=>{if (!busy) paint();});
  window.addEventListener('jabbity:unlocked',()=>{ if (!busy) paint(); });
  $('update-version').textContent='v'+APP_VER;
  panel.hidden=false;
  paint();
})();
