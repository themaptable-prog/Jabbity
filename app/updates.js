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
  let phase='idle', candidate=null, busy=false, exported=false, checked=null, generation=0, backupIssue='';
  window.updateDialogOpen=()=>busy;
  const summary=copy=>copy.groups+' medications · '+copy.markers+' markers · '+copy.records+' records · '+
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
    button('install').disabled=busy;
    button('install').textContent=phase==='permission'?'Retry installation':phase==='installer'?'Reopen Android installer':
      backupIssue?'Continue without backup':candidate?.preview?'Install separate release':'Continue to Android';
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
    phase='idle';candidate=null;checked=null;exported=false;backupIssue='';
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
    const dated=v=>typeof v==='string'&&/^\d{4}\.\d{2}\.\d{2}\.[1-9]\d{0,8}$/.test(v);
    if (result.status==='installed') return say('A separate signed Jabbity app is already installed. Open it and check for updates there.');
    if (result.status==='current'||result.status==='empty') {
      const lines=['Installed on this phone · v'+(dated(result.installedVersion)?result.installedVersion:APP_VER)];
      if (result.status==='empty') lines.push('No public release was found on GitHub.');
      else if(dated(result.publishedVersion)) lines.push('Latest GitHub release · v'+result.publishedVersion);
      if (dated(result.sourceVersion)) {
        lines.push('The source on main is v'+result.sourceVersion+'. GitHub hasn’t offered that version as the latest Android release.');
        lines.push('The publisher needs to finish the Jabbity Android release workflow. Check again after publication.');
      } else if(result.status==='current') lines.push('No newer Android release is available.');
      else lines.push('A signed Android release must be published before this phone can update.');
      return say(lines.join('\n'));
    }
    if (result.status!=='available' || !/^\d{4}\.\d\d\.\d\d\.[1-9]\d*$/.test(result.version) ||
        !Number.isSafeInteger(result.bytes) || result.bytes<=0 || typeof result.preview!=='boolean')
      throw Error('Unexpected release details. Check again later.');
    phase='available';candidate=result;
    const amount=(result.bytes/1048576).toFixed(1)+' MB';
    say('Installed · v'+APP_VER+'\nAvailable · v'+result.version+' · '+amount+'\n'+(result.preview?
      'This preview uses a separate app ID. The signed release installs beside it. Save your backup and restore it in the release before switching alerts.':
      'This updates the installed app. Jabbity checks the APK, signing key and supported data formats. A backup is recommended, not required.'));
  });
  const parameters=()=>({version:candidate.version,schema:SCHEMA});
  function prepare() {
    checked=null;exported=false;backupIssue='';
    try {
      const copy=window.prepareUpdateData();
      if (copy.status!=='prepared') throw Error('Data verification failed. Check Settings under Data.');
      checked=snapshot();
      if (!validCopy()) throw Error('The saved log changed during verification.');
      return true;
    } catch (err) {
      checked=null;
      backupIssue=err?.message || 'Could not verify a local recovery copy.';
      return false;
    }
  }
  function validCopy() {
    try {
      return checked!==null && window.updateDataStatus()?.status==='prepared' && storeCurrent() &&
        !storeRefused() && !storageWarned && snapshot()===checked;
    } catch (_) { return false; }
  }
  action('download',async active=>{
    say('Downloading and checking the APK from GitHub…');
    const result=await api.download(parameters());
    if (!active()) return;
    if (result.status!=='verified' || result.version!==candidate.version || result.preview!==candidate.preview)
      throw Error('The download could not be verified.');
    phase='ready';
    const prepared=prepare();
    say('APK verified: v'+candidate.version+'. '+(prepared?
      (candidate.preview?'Save a private backup outside the preview. The new release starts with an empty log.':
        'Your local safety copy is ready. We recommend saving a separate backup before continuing.'):
      'A local backup could not be verified. '+backupIssue+' You can still continue to Android after acknowledging the risk.'+
      (candidate.preview?' The separate release starts with an empty log.':'') ),!prepared);
  });
  action('save',async active=>{
    if (!validCopy()) prepare();
    const verified=validCopy();
    // If preparing a local safety copy failed, still offer the ordinary
    // portable file export rather than requiring a second local copy.
    const success=await (verified?window.exportUpdateBackup():exportBackup());
    if (!active()) return;
    exported=!!success && verified && validCopy();
    say(success?(exported?'Check that you can find the JSON file before continuing.':
      'File export requested. Check that you can find the JSON file. A local recovery copy is not verified; you can still continue.'):
      'Backup not confirmed. You can retry saving or continue without a verified backup.',!exported);
  });
  action('install',async active=>{
    const preview=candidate.preview;
    const prepared=validCopy() || prepare();
    const backupReady=prepared && (!preview || exported);
    const warning=preview?
      'Android will install the signed release separately. Your existing log stays in the preview and will not transfer automatically. Keep the preview until you have transferred your records.':
      'Android will update this installation. Your existing data should stay in place, but without a verified recovery copy you may have no backup if something goes wrong.';
    const question=backupReady?(preview?
      'Have you saved and located the JSON backup? Android will install Jabbity v'+candidate.version+' separately. Restore the file there. Keep this preview until you verify your records.':
      'Open Android to update Jabbity to v'+candidate.version+'? Your records has been validated and a local safety copy is ready. After installation Jabbity checks your data again.'):
      'Continue to Jabbity v'+candidate.version+' without a verified backup? '+warning;
    if (!await confirmBox(question,backupReady?(preview?'I have the backup':'Continue'):'Continue without backup') || !active()) return;
    // An alert, edit, or storage failure can invalidate the local copy while
    // the confirmation is open. Ask about the new risk rather than refusing
    // to launch the verified APK.
    if (backupReady && (!validCopy() || (preview && !exported))) {
      if (!await confirmBox('Your records changed while you were confirming. Continue without a verified backup? '+warning,
        'Continue without backup') || !active()) return;
    }
    if (!validCopy()) {
      // Keep any earlier copy, but do not intentionally leave it marked as
      // a current preparation for the next version.
      try { retireUpdatePreparation(); } catch (_) {}
    }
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
    reset();say('The update has been closed.'+(window.updateDataStatus?.()?.savedAt?
      ' Any retained recovery copy stays available under Data.':''));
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
