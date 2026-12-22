/* Device-local, opt-in, read-only widget projection. No log or notes exported.
   Native hosts receive the same compact agenda and both body views. */
'use strict';
(() => {
  const api=window.JabbityNative?.widgets;
  const key='jabbity.widgets.enabled';
  const mount=$('widgets-setting');
  if (!api || !mount) return;
  mount.hidden=false;
  let enabled=localStorage.getItem(key)==='1', ready=false, generation=0, timer, route=null;
  let writing=Promise.resolve(), lastContent='';
  const toggle=$('widgets-enable'), status=$('widgets-status');
  const paint=()=>{
    toggle.checked=enabled;
    status.textContent=enabled?'Widgets enabled on this device. Open Jabbity to refresh them.':'Widgets are private until you enable them here.';
  };
  function enqueue(data,version) {
    writing=writing.catch(()=>{}).then(async()=>{
      if (version!==generation) return;
      await api.publish({snapshot:JSON.stringify(data)});
      status.textContent=enabled?'Widget snapshot updated.':'Widgets are private until you enable them here.';
    }).catch(()=>{lastContent='';status.textContent='Widget snapshot unavailable. Open Jabbity to try again.';});
    return writing;
  }
  function clear() {clearTimeout(timer);lastContent='';return enqueue({schema:1,enabled:false},++generation);}
  // All text and marker symbols are painted as text nodes, never interpreted HTML.
  function bodyImage(which,rows,ix) {
    const svg=svgEl('svg',{xmlns:SVG_NS,viewBox:'0 0 200 476',width:480,height:1142});
    const root=svgEl('rect',{width:200,height:476,fill:'#f4f6f9',rx:0});
    svg.append(root);
    const shape=$('stage').querySelector('#person path').cloneNode(true);
    shape.removeAttribute('class');
    shape.setAttribute('fill','#d4dbe5');shape.setAttribute('stroke','#9ba7b7');shape.setAttribute('stroke-width','1');
    svg.append(shape);
    if (which==='front') {
      for (const [x,y,show] of [[79,143,state.settings.refNipples],[121,143,state.settings.refNipples],[100,208,state.settings.refNavel]])
        if(show) svg.append(svgEl('circle',{cx:x,cy:y,r:2,fill:'#94a3b8'}));
    }
    for (const {e,rung} of rows.filter(r=>r.e.side===which).reverse()) {
      const f=faceFor(e,rung,undefined,undefined,ix), r=radiusFor(sizeOf(e,f));
      const g=svgEl('g',{transform:'translate('+e.x/100*FIG_W+' '+e.y/100*FIG_H+')',opacity:1-(f.fade||0)/100});
      const owner=groupOf(e), circuit=isCircuit(owner), next=circuit && nextInSet(owner)?.id===e.id;
      if (next || (!circuit && rung===1)) g.append(svgEl('circle',{r:r+(next?4:2.5),fill:'none',stroke:next?'#16803c':'#64748b','stroke-width':2}));
      if (circuit && !next && (owner.showLast==='on'||(owner.showLast!=='off'&&state.settings.circuitShowLast)) && owner.rotation?.lastId===e.id)
        g.append(svgEl('circle',{r:r+4,fill:'none',stroke:'#c07916','stroke-width':2,'stroke-dasharray':'3 2'}));
      if (f.form==='picture') {
        const t=svgEl('text',{x:0,y:0,dy:'.36em','font-size':r*1.7,'text-anchor':'middle'});t.textContent=f.glyph||'';g.append(t);
      } else appendMarkerBody(g,f,r);
      // Preserve configured next-time annotations, but show absolute times
      // in a cached widget image, never a countdown that will go stale.
      const widgetFace=f.anno?.next && f.anno.next!=='none' ? {...f,anno:{...f.anno,next:'dateTime'}} : f;
      const lines=markerTextLines(widgetFace,e,state.settings,{},ix);
      appendMarkerText(g,f,e,r,lines);
      for (const t of g.querySelectorAll('text')) {
        t.setAttribute('text-anchor','middle');t.setAttribute('font-family','system-ui,sans-serif');
        if (t.classList.contains('marker-text')) {
          t.style.fill='#172033';t.style.stroke='#f4f6f9';t.style.strokeWidth='1.8px';
        } else if (t.style.fill.includes('var(')) t.style.fill='#172033';
      }
      for(const rect of g.querySelectorAll('rect')) if(rect.style.fill.includes('var(')) rect.style.fill='#f4f6f9';
      svg.append(g);
    }
    const xml=new XMLSerializer().serializeToString(svg);
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
      const image=new Image();
      image.onload=()=>{
        try {
          const canvas=document.createElement('canvas');canvas.width=480;canvas.height=1142;
          canvas.getContext('2d').drawImage(image,0,0,480,1142);
          resolve(canvas.toDataURL('image/png').split(',')[1]);
        } catch(err){reject(err);} finally{URL.revokeObjectURL(url);}
      };
      image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Body preview unavailable'));};
      image.src=url;
    });
  }
  function widgetAgenda(now) {
    const rows=[];
    for (const source of reminderSources()) {
      // Exactly one actionable upcoming occurrence per schedule. Where there
      // is an unresolved ordered turn, expose that turn instead of a projection.
      const slot=orderedReminder(source)?agendaSummary(source,now):collectReminderTimes(source,now,1,0).upcoming[0];
      if (!slot || slot.blocked) continue;
      const owner=reminderOwner(source);
      const marker=markerReminderTarget(source,slot);
      rows.push({when:Date.parse(slot.when),title:owner.name,
        label:[source.rid && source.name!==owner.name?source.name:'',marker?markerName(marker):reminderProblems(source)?'Review schedule':''].filter(Boolean).join(' · '),
        route:JSON.stringify([phoneOccurrenceKey(source,slot),slot.when])});
    }
    return rows.sort((a,b)=>a.when-b.when || a.title.localeCompare(b.title)).slice(0,20);
  }
  async function publish() {
    if (!ready || !enabled) return;
    const version=++generation;
    if (storeRefused() || storageWarned) {await enqueue({schema:1,enabled:false},version);return;}
    try {
      const ix=eventIndex(), cap=mapCapDropped, rows=mapEntries(ix);mapCapDropped=cap;
      const agenda=widgetAgenda(new Date().toISOString());
      const [front,back]=await Promise.all(['front','back'].map(side=>bodyImage(side,rows,ix)));
      if (version!==generation || !enabled) return;
      const data={schema:1,enabled:true,agenda,front,back};
      const content=JSON.stringify(data);
      if (lastContent===content) return;
      lastContent=content;
      await enqueue({...data,updated:Date.now()},version);
    } catch(err){if(version===generation) {lastContent='';await enqueue({schema:1,enabled:false},version);status.textContent='Could not render widget data. Open Jabbity to retry.';}}
  }
  function request() {
    if (!ready || !enabled) return;
    clearTimeout(timer);timer=setTimeout(publish,300);
  }
  window.requestWidgetSnapshot=request;
  toggle.addEventListener('change',async()=>{
    enabled=toggle.checked;
    if (enabled) {
      if (!await confirmBox('Show your reminder names, times and body marker map on the home screen? Widgets are visible outside Jabbity, including while its passcode screen is locked.','Enable widgets')) {
        enabled=false;paint();return;
      }
      localStorage.setItem(key,'1');paint();request();
    } else {localStorage.removeItem(key);paint();clear();}
  });
  function openRoute() {
    if (!ready || !route || appLocked || window.reminderEditing?.() || window.quantityPromptOpen?.() ||
        window.bodyGroupPickerOpen?.() || !$('confirm-overlay').hidden || !$('modal-overlay').hidden || !$('wt-overlay').hidden) return;
    const next=route;route=null;
    if (next==='body'||next==='body:back') {showView('body');setSide(next==='body:back'?'back':'front');return;}
    if (next!=='agenda') {
      try {
        const [key,when]=JSON.parse(next), address=phoneOccurrenceSource(key);
        const row=address && phoneOccurrenceRow(address.g,address.at,when);
        if (row) {manageAgendaSlot(address.g,row);return;}
      } catch (_) {}
    }
    openReminders({mode:'upcoming'});
  }
  function receive(value) {
    if (typeof value!=='string'||value.length>4000) return;
    route=value;openRoute();
  }
  function fromURL(url) {
    try {const u=new URL(url);if(u.protocol==='jabbity-widget:'&&u.hostname==='open') receive(u.searchParams.get('route')||'agenda');}catch(_){}
  }
  window.addEventListener('jabbity:ready',()=>{
    ready=true;paint();if(enabled) request();else clear();
    if(api.consumeRoute) api.consumeRoute().then(r=>receive(r.route)).catch(()=>{});
    window.JabbityNative.app?.getLaunchUrl?.().then(r=>fromURL(r?.url)).catch(()=>{});
  },{once:true});
  api.addListener?.('widgetOpened',r=>receive(r.route))?.catch(()=>{});
  window.JabbityNative.app?.addListener('appUrlOpen',r=>fromURL(r.url))?.catch(()=>{});
  window.JabbityNative.app?.addListener('appStateChange',r=>{if(r.isActive) {request();if(api.consumeRoute)api.consumeRoute().then(x=>receive(x.route)).catch(()=>{});}else if(enabled && ready){clearTimeout(timer);publish();}})?.catch(()=>{});
  window.addEventListener('jabbity:saved',request);
  window.addEventListener('jabbity:unlocked',()=>{openRoute();request();});
  window.addEventListener('jabbity:editor-closed',openRoute);
  window.addEventListener('jabbity:cleared',()=>{enabled=false;localStorage.removeItem(key);paint();clear();});
  for(const id of ['confirm-overlay','modal-overlay','wt-overlay']) new MutationObserver(openRoute).observe($(id),{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)request();});
})();
