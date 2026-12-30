/* Device-local, opt-in, read-only widget projection. No log or notes exported.
   Native hosts receive the same compact agenda and both body views. */
'use strict';
(() => {
  const api=window.JabbityNative?.widgets;
  const key='jabbity.widgets.enabled';
  const mount=$('widgets-setting');
  if (!api || !mount) return;
  mount.hidden=false;
  let enabled=Vault.storage.getItem(key)==='1', ready=false, generation=0, timer, route=null;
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
  function clear() {camera=null;try{Vault.storage.removeItem(cameraKey);}catch{}clearTimeout(timer);lastContent='';return enqueue({schema:1,enabled:false},++generation);}
  // All text and marker symbols are painted as text nodes, never interpreted HTML.
  function bodySvg(which,rows,ix,{base=true,dark=false,shared=false,now=new Date().toISOString()}={}) {
    const svg=svgEl('svg',{xmlns:SVG_NS,viewBox:'0 0 200 476'});
    if (base) {
      svg.append(svgEl('rect',{width:200,height:476,fill:dark?'#111827':'#f4f6f9'}));
      const shape=$('stage').querySelector('#person path').cloneNode(true);
      shape.removeAttribute('class');
      shape.setAttribute('fill',dark?'#344154':'#d4dbe5');
      shape.setAttribute('stroke',dark?'#8292aa':'#9ba7b7');
      shape.setAttribute('stroke-width','1');
      svg.append(shape);
      if (which==='front') {
        for (const [x,y,show] of [[79,143,state.settings.refNipples],[121,143,state.settings.refNipples],[100,208,state.settings.refNavel]])
          if(show) svg.append(svgEl('circle',{cx:x,cy:y,r:2,fill:dark?'#a6b3c6':'#94a3b8'}));
      }
    }
    for (const {e,rung} of rows.filter(r=>r.e.side===which).reverse()) {
      const f=faceFor(e,rung,undefined,undefined,ix), r=radiusFor(sizeOf(e,f));
      const g=svgEl('g',{transform:'translate('+e.x/100*FIG_W+' '+e.y/100*FIG_H+')',opacity:1-(f.fade||0)/100});
      const owner=groupOf(e), circuit=isCircuit(owner), next=circuit && nextInSet(owner)?.id===e.id;
      if (next || (!circuit && rung===1)) g.append(svgEl('circle',{r:r+(next?4:2.5),class:next?'due-ring':'active-ring',fill:'none',stroke:next?'#22a35a':'#8394ae','stroke-width':2}));
      if (circuit && !next && (owner.showLast==='on'||(owner.showLast!=='off'&&state.settings.circuitShowLast)) && owner.rotation?.lastId===e.id)
        g.append(svgEl('circle',{r:r+4,class:'last-ring',fill:'none',stroke:'#d99c36','stroke-width':2,'stroke-dasharray':'3 2'}));
      if (f.form==='picture') {
        const t=svgEl('text',{x:0,y:0,dy:'.36em','font-size':r*1.7,'text-anchor':'middle'});t.textContent=f.glyph||'';g.append(t);
      } else appendMarkerBody(g,f,r);
      // Preserve configured next-time annotations, but show absolute times
      // in a cached widget image, never a countdown that will go stale.
      const widgetFace=['relative','both'].includes(f.anno?.next) ? {...f,anno:{...f.anno,next:'dateTime'}} : f;
      const lines=markerTextLines(widgetFace,e,state.settings,{now},ix);
      appendMarkerText(g,f,e,r,lines);
      for (const t of g.querySelectorAll('text')) {
        t.setAttribute('text-anchor','middle');t.setAttribute('font-family','system-ui,sans-serif');
        if (t.classList.contains('marker-text') || (shared && f.form==='picture')) {
          // Transparent Android overlays work on both themes: light lettering
          // and a dark halo remain legible on either silhouette.
          t.style.fill=shared?'#f8fafc':'#172033';
          t.style.stroke=shared?'#172033':'#f4f6f9';
          t.style.strokeWidth=shared?'2px':'1.8px';t.style.paintOrder='stroke';
        } else if (t.style.fill.includes('var(')) t.style.fill=shared?'#f8fafc':'#172033';
      }
      for(const rect of g.querySelectorAll('rect')) if(rect.style.fill.includes('var(')) rect.style.fill=shared?'#172033':'#f4f6f9';
      svg.append(g);
    }
    return svg;
  }
  function raster(svg,width=480,compact=false) {
    const height=Math.max(1,Math.round(width*Number(svg.dataset.aspect||476/200)));
    svg.setAttribute('width',String(width));svg.setAttribute('height',String(height));
    const xml=new XMLSerializer().serializeToString(svg);
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
      const image=new Image();
      image.onload=()=>{
        try {
          const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
          canvas.getContext('2d').drawImage(image,0,0,width,height);
          resolve(canvas.toDataURL(compact?'image/webp':'image/png',.9).split(',')[1]);
        } catch(err){reject(err);} finally{URL.revokeObjectURL(url);}
      };
      image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Body preview unavailable'));};
      image.src=url;
    });
  }
  // A shared backdrop for each theme and side, plus sparse transparent marker
  // layers. Every group is selectable offline without duplicating the body
  // background or exposing the record log. Old iPhone snapshots stay unchanged.
  async function androidMaps(ix,agenda,current,now) {
    const cap=mapCapDropped, allRows=mapEntries(ix,{allGroups:true,uncapped:true});mapCapDropped=cap;
    const limit=Jab.limits.MAP_SHOWN, groups=state.groups.map(g=>({gid:g.gid,name:g.name,front:'',back:''}));
    const byGroup=new Map(groups.map(g=>[g.gid,[]]));
    for(const row of allRows) byGroup.get(row.e.gid)?.push(row);
    const maps={light:{},dark:{},all:{clipped:Math.max(0,allRows.length-limit)}};
    // Keep the entire native projection comfortably below its 3 MB bridge
    // limit. Resize only busy layers as needed, never drop group choices.
    let budget=2650000-JSON.stringify({agenda,groups}).length;
    async function bounded(svg,allowance) {
      for(const width of [480,360,270,200,144,100,72,48,32,24]) {
        if(!current()) throw Error('Snapshot replaced');
        const image=await raster(svg,width,true);
        if(image.length<=allowance) {budget-=image.length;return image;}
      }
      throw Error('Widget image too large');
    }
    for(const theme of ['light','dark']) for(const side of ['front','back'])
      maps[theme][side]=await bounded(bodySvg(side,[],ix,{dark:theme==='dark'}),100000);
    const jobs=[];
    const add=(target,rows)=>{
      for(const side of ['front','back']) {
        const visible=rows.filter(r=>r.e.side===side);
        if(visible.length) jobs.push({target,side,visible});
        else target[side]='';
      }
    };
    add(maps.all,allRows.slice(0,limit));
    for(const g of groups) {
      const rows=byGroup.get(g.gid);
      g.clipped=Math.max(0,rows.length-limit);
      add(g,rows.slice(0,limit));
    }
    for(let i=0;i<jobs.length;i++) {
      const {target,side,visible}=jobs[i];
      target[side]=await bounded(bodySvg(side,visible,ix,{base:false,shared:true,now}),
        Math.floor(budget/(jobs.length-i)));
    }
    return {maps,groups};
  }
  function widgetAgenda(now) {
    const rows=[],turns=new Map();
    for (const source of reminderSources()) {
      // One actionable occurrence per schedule, including a due item or a
      // pending ordered turn. No later blocked site is predicted.
      if (orderedReminder(source) && !turns.has(source.gid)) turns.set(source.gid,activeReminderStep(source,now));
      const slot=reminderTiming(source,now,turns.get(source.gid)).actionable;
      if (!slot || slot.blocked) continue;
      const missed=source.schedule?.anchor!=='rolling'&&collectReminderTimes(source,now,0,32).due.some(t=>!t.blocked&&t.expiry<Date.parse(now));
      const owner=reminderOwner(source);
      const marker=markerReminderTarget(source,slot);
      rows.push({when:Date.parse(slot.when),title:(Vault.db?.people.length>1?Vault.who.name+' · ':'')+owner.name,gid:owner.gid,
        label:[missed?'Missed · Review in app':'',source.rid && source.name!==owner.name?source.name:'',marker?markerName(marker):reminderProblems(source)?'Review schedule':''].filter(Boolean).join(' · '),
        route:JSON.stringify([phoneOccurrenceKey(source,slot),slot.when])});
    }
    rows.sort((a,b)=>a.when-b.when || a.title.localeCompare(b.title));
    if(window.JabbityNative.platform!=='android') return rows.slice(0,20);
    // A global cap would starve groups whose reminders occur later. Keep
    // enough candidates for every widget filter, including an empty group.
    const counts=new Map();
    return rows.filter(row=>{
      const count=counts.get(row.gid)||0;
      counts.set(row.gid,count+1);
      return count<10;
    });
  }
  // Keep camera geometry in the profile. Render only marker information, never
  // the surrounding screen, dialogs, private notifications or navigation.
  const cameraKey='widget.camera.1';
  let camera;
  try {camera=JSON.parse(Vault.storage.getItem(cameraKey));}catch{}
  function captureView(){
    if(!ready||!enabled||appLocked||views.body.hidden)return;
    const {x,y,width,height}=stage.viewBox.baseVal;
    if(!width||!height)return;
    camera={side,box:[x,y,width,height],transform:scene.getAttribute('transform'),hidden:[...bodyHidden]};
    try{Vault.storage.setItem(cameraKey,JSON.stringify(camera));}catch{}
  }
  new MutationObserver(()=>{
    if(!enabled||views.body.hidden)return;
    request();
  }).observe(scene,{attributes:true,attributeFilter:['transform']});
  window.addEventListener('jabbity:view',e=>{
    if(e.detail.from==='body')captureView();
    if(e.detail.to==='body'||e.detail.from==='body')request();
  });
  async function lastView(ix,now) {
    captureView();
    const cam=camera||{side:'front',box:[0,0,200,476],transform:'',hidden:[]};
    const cap=mapCapDropped,rows=mapEntries(ix,{allGroups:true,uncapped:true}).filter(r=>!cam.hidden.includes(r.e.gid)).slice(0,Jab.limits.MAP_SHOWN);
    mapCapDropped=cap;
    const dark=getComputedStyle(document.documentElement).colorScheme==='dark';
    const svg=bodySvg(cam.side,rows,ix,{now,dark});
    const layer=svgEl('g',{transform:cam.transform||''});
    layer.append(...svg.childNodes);svg.append(layer);
    svg.setAttribute('viewBox',cam.box.join(' '));
    const ratio=cam.box[3]/cam.box[2];svg.dataset.aspect=String(ratio);
    const width=Math.max(1,Math.round(Math.min(560,900/ratio)));
    return {viewSide:cam.side,capture:await raster(svg,width)};
  }
  async function publish() {
    if (!ready || !enabled) return;
    const version=++generation;
    if (storeRefused() || storageWarned) {await enqueue({schema:1,enabled:false},version);return;}
    try {
      const ix=eventIndex();
      const now=new Date().toISOString();
      const agenda=widgetAgenda(now);
      let data={schema:1,enabled:true,agenda,...await lastView(ix,now)};
      if(window.JabbityNative.platform==='android'){
        if(classicLayout)Object.assign(data,await androidMaps(ix,agenda,()=>version===generation && enabled,now));
        else data.groups=state.groups.map(({gid,name})=>({gid,name}));
      }
      if (version!==generation || !enabled) return;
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
      Vault.storage.setItem(key,'1');paint();request();
    } else {Vault.storage.removeItem(key);paint();clear();}
  });
  function openRoute() {
    if (!ready || !route || appLocked || window.reminderEditing?.() || recordTiming.open() || window.quantityPromptOpen?.() ||
        window.bodyGroupPickerOpen?.() || !$('confirm-overlay').hidden || !$('modal-overlay').hidden || !$('wt-overlay').hidden) return;
    const next=route;route=null;
    if (next==='body'||next==='body:back') {if(camera)bodyHidden=new Set(camera.hidden);showView('body');setSide(next==='body:back'?'back':'front');return;}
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
  window.addEventListener('jabbity:cleared',()=>{enabled=false;Vault.storage.removeItem(key);paint();clear();});
  for(const id of ['confirm-overlay','modal-overlay','wt-overlay']) new MutationObserver(openRoute).observe($(id),{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)request();});
})();
