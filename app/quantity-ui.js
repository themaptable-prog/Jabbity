/* Optional quantities. Group and marker defaults only seed future recordings.
   Editing a saved amount always targets one record, even after its marker has
   been removed or its group has stopped tracking units. */
'use strict';

(() => {
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function button(label, fn, cls='') {
    const b=node('button','btn '+cls,label);
    b.type='button'; b.onclick=fn;
    return b;
  }
  function field(title,control) {
    const label=node('label','field');
    label.append(node('span','',title),control);
    return label;
  }
  function choices(options,value) {
    const select=node('select');
    for (const [key,name] of options) select.add(new Option(name,key));
    select.value=value;
    return select;
  }

  let active=null;
  window.quantityPromptOpen=()=>!!active;
  window.cancelQuantityPrompt=()=>{
    if (!active) return false;
    active.close();
    return true;
  };
  window.addEventListener('jabbity:cleared',window.cancelQuantityPrompt);
  // Escape belongs to the topmost editor. A marker underneath must stay open.
  document.addEventListener('keydown',evt=>{
    if (!active || appLocked || !$('confirm-overlay').hidden) return;
    if (evt.key==='Escape') {
      evt.stopImmediatePropagation();
      evt.preventDefault();
      window.cancelQuantityPrompt();
    }
  },true);

  function editor({title,context,accept,submit,omit,initial,unit,editingUnit,groupMode,help}) {
    if (appLocked || active) return false;
    const anchor=document.activeElement;
    const overlay=node('div','overlay');
    overlay.id='quantity-overlay';
    const panel=node('form','card');
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    panel.setAttribute('aria-labelledby','quantity-heading');
    panel.setAttribute('aria-describedby','quantity-context');
    panel.noValidate=true;
    const heading=node('h2','',title);
    heading.id='quantity-heading';
    const source=node('p','quantity-context',context);
    source.id='quantity-context';
    panel.append(heading,source);

    const unitInput=node('input');
    unitInput.type='text'; unitInput.id='quantity-unit';
    unitInput.maxLength=Jab.limits.UNIT_MAX;
    unitInput.value=unit || '';
    unitInput.placeholder='Optional, e.g. mL';
    unitInput.autocapitalize='off'; unitInput.autocomplete='off';
    if (editingUnit) panel.append(field('Unit',unitInput));

    const amount=node('input');
    amount.id='quantity-value'; amount.type='text'; amount.inputMode='decimal';
    amount.autocomplete='off'; amount.maxLength=20;
    amount.value=initial?.value != null ? String(initial.value) : '';
    amount.placeholder=groupMode?'Optional':'Enter amount';
    panel.append(field(groupMode?'Usual amount':editingUnit||!unit?'Amount':'Amount in '+unit,amount));

    const mode=groupMode && choices([['ask','Ask each time'],['default','Use default']],groupMode);
    if (mode) {
      mode.id='quantity-mode';
      panel.append(field('When recording',mode));
      // Without a default, the only safe option is to ask.
      const sync=()=>{
        mode.options[1].disabled=!amount.value.trim();
        if (mode.options[1].disabled) mode.value='ask';
      };
      amount.addEventListener('input',sync);
      sync();
    }
    if (help) panel.append(node('p','hint',help));

    const error=node('p','quantity-error');
    error.setAttribute('role','alert');
    let reviewedUnit='';
    panel.addEventListener('input',()=>{
      reviewedUnit='';
      error.textContent='';
      save.textContent=accept;
    });
    const invalid=(message,control)=>{
      error.textContent=message;
      control?.focus();
    };
    const close=()=>{
      if (active?.overlay!==overlay) return;
      active=null;
      overlay.remove();
      if (anchor?.isConnected && !appLocked) anchor.focus({preventScroll:true});
      queueMicrotask(()=>window.dispatchEvent(new Event('jabbity:editor-closed')));
    };
    const send=data=>{
      if (appLocked || active?.overlay!==overlay) return;
      // Saving an edit can fail. Keep the draft visible on failure.
      const failure=submit(data,close);
      if (typeof failure==='string') invalid(failure);
      else close();
    };
    panel.onsubmit=evt=>{
      evt.preventDefault();
      const name=unitInput.value.trim()||null;
      if (name?.length>Jab.limits.UNIT_MAX || /[\u0000-\u001f\u007f]/.test(name)) return invalid('Enter a unit of up to '+Jab.limits.UNIT_MAX+' characters.',unitInput);
      const input=amount.value.trim(), result={unit:name};
      if (input || !mode || mode.value==='default') {
        const n=quantityValue(input);
        if (n===null) return invalid('Enter a number from 0 to 1,000,000 with up to four decimal places.',amount);
        result.value=n;
      }
      // A change of units can leave a prefilled number looking like a
      // conversion. Ask before retaining the exact same amount.
      if (editingUnit && initial?.value!=null && initial.value===result.value &&
          initial.unit!==name && reviewedUnit!==name) {
        reviewedUnit=name;
        save.textContent='Confirm change';
        return invalid('This changes '+quantityText(initial)+' to '+quantityText(result)+
          ' without converting the amount. Check the number before confirming.',save);
      }
      if (mode) result.mode=mode.value;
      send(result);
    };
    const actions=node('div','section-actions');
    const cancel=button('Cancel',close);
    cancel.id='quantity-cancel';
    const save=node('button','btn primary',accept);
    save.type='submit'; save.id='quantity-accept';
    actions.append(cancel,save);
    if (omit) {
      const clear=button(omit,()=>send(null));
      clear.id='quantity-omit';
      panel.append(clear);
    }
    panel.append(error,actions);
    overlay.append(panel);

    // A map gesture can open the panel on pointerup. Discard its following
    // click, even if that click lands on Save or the backdrop.
    let pressed=null;
    const target=evt=>evt.target.closest('button') || evt.target;
    overlay.addEventListener('pointerdown',evt=>{pressed=target(evt);},true);
    overlay.addEventListener('pointercancel',()=>{pressed=null;},true);
    overlay.addEventListener('click',evt=>{
      const started=target(evt)===pressed;
      pressed=null;
      if (evt.detail && !started) {
        evt.preventDefault(); evt.stopImmediatePropagation();
      } else if (evt.target===overlay) close();
    },true);
    panel.addEventListener('keydown',evt=>{
      if (evt.key!=='Tab') return;
      const fields=[...panel.querySelectorAll('input,select,button')].filter(el=>!el.disabled);
      const i=fields.indexOf(document.activeElement);
      if ((i===0 && evt.shiftKey) || (i===fields.length-1 && !evt.shiftKey)) {
        evt.preventDefault();
        fields[evt.shiftKey?fields.length-1:0].focus();
      }
    });
    document.body.appendChild(overlay);
    active={overlay,close};
    const first=amount;
    first.focus({preventScroll:true});
    first.select();
    return true;
  }

  // New map or reminder action. Never run a callback on cancellation. Leave
  // the original target checks and atomic save to the action that opened it.
  window.promptQuantity=(g,marker,callback,initial=undefined)=>{
    if (!g?.quantity || g.type==='tally' || groupById(g.gid)!==g) return false;
    const current=g.quantity;
    const expected=initial===undefined?quantityOf(g,marker):initial;
    const markerQuantity=marker?.quantity;
    return editor({
      title:'Record amount',context:[g.name,marker && markerName(marker)].filter(Boolean).join(' · '),
      initial:expected,unit:current.unit,accept:'Record',omit:'Record without amount',
      help:'This amount applies to one record. Choose zero only for a measured zero.',
      submit:(q,close)=>{
        if (groupById(g.gid)!==g || g.quantity!==current || (marker &&
            (byId(marker.id)!==marker || marker.gid!==g.gid || marker.quantity!==markerQuantity)))
          return 'The medication or marker changed. Cancel and open it again.';
        close();
        callback(q);
      }
    });
  };

  function replaceQuantity(row,old,q,message) {
    if (row.quantity!==old) return 'This value changed. Cancel and check the latest value.';
    const changes=state.settings.changesSince;
    if (q) row.quantity=q;
    else delete row.quantity;
    if (!save({transactional:true})) {
      if (old) row.quantity=old;
      else delete row.quantity;
      state.settings.changesSince=changes;
      return 'Could not save the amount. Check storage and try again.';
    }
    renderAll();
    if (modalId) renderModalEvents(modalId);
    window.refreshReminders?.();
    toastU(message);
  }

  window.editRecordQuantity=ev=>{
    const g=ev && groupById(ev.gid);
    if (!g || g.type==='tally' || !state.events.includes(ev)) return false;
    const old=ev.quantity, current=recordedQuantity(ev,g);
    // An older record moved out of a Tally can still contain a labelled
    // amount. Removing a correction restores that original observation.
    const original=ev.unit && Number.isFinite(ev.amount)?{value:ev.amount,unit:ev.unit}:null;
    const marker=ev.mid!==NO_MARKER_ID && byId(ev.mid);
    return editor({
      title:current?'Edit record amount':'Add record amount',
      context:[g.name,marker && markerName(marker),fmtShort(ev.at)].filter(Boolean).join(' · '),
      initial:current,unit:current ? current.unit : g.quantity?.unit,editingUnit:true,
      accept:'Save amount',omit:old?(original?'Restore original · '+quantityText(original):'Clear recorded amount'):'',
      help:'Only this record changes. A blank amount is different from a recorded zero. Changing a unit does not convert the value.',
      submit:q=>{
        if (groupById(ev.gid)!==g || !state.events.includes(ev)) return 'This record changed. Open it again.';
        return replaceQuantity(ev,old,q,q?'Record amount saved':original?'Original amount restored':'Amount cleared');
      }
    });
  };

  function editMarkerQuantity(m,g) {
    const old=m.quantity, config=g.quantity;
    const current=quantityOf(g,m);
    editor({
      title:'Marker default',context:g.name+' · '+markerName(m),
      initial:config ? current : old,
      unit:config ? config.unit : old?.unit,editingUnit:!config,
      accept:'Save default',omit:old?'Clear marker default':'',
      help:config?'Only new records at this marker use this default. Earlier records keep their amounts.':
        'Enable matching units in the medication to use this marker default on new records.',
      submit:q=>{
        if (groupOf(m)!==g || g.quantity!==config || byId(m.id)!==m) return 'This marker changed. Open it again.';
        return replaceQuantity(m,old,q,q?'Marker default saved':'Marker default cleared');
      }
    });
  }

  window.markerQuantityControls=(m,g)=>{
    const host=node('div','marker-quantity');
    host.id='marker-quantity';
    const current=quantityOf(g,m);
    const inactive=m.quantity && (!g.quantity || m.quantity.unit!==g.quantity.unit);
    const summary=inactive?'Saved marker default · '+quantityText(m.quantity)+' · Inactive for this medication':
      current ? (m.quantity?'Marker default · ':'Medication default · ')+quantityText(current) :
      g.quantity ? 'Ask for '+(g.quantity.unit||'amount')+' each time' : 'No units set for this medication';
    host.append(node('p','hint',summary),
      button(m.quantity?'Edit marker default':'Set marker default',()=>editMarkerQuantity(m,g),'small marker-quantity-edit'));
    if (inactive) host.append(node('p','hint',current?'New records use '+quantityText(current)+'.':'No matching default is active.'));
    return host;
  };

  function groupEditor(g,type,onCreate) {
    const old=g?.quantity;
    const title=g?g.name:'New '+type+' medication';
    return editor({
      title:'Record units',context:title,initial:old,unit:old?.unit,editingUnit:true,
      groupMode:old?.mode || 'ask',accept:g?'Save units':'Create medication',
      omit:old?'Turn off units':'',
      help:'Ask each time lets you accept or change the usual amount. Use default records it straight away. Changes apply to future records. Earlier amounts and marker defaults keep their original units.',
      submit:(q,close)=>{
        if (q) q.missing=old?.missing || 'exclude';
        if (!g) { close(); onCreate(q); return; }
        if (groupById(g.gid)!==g) return 'This medication changed. Open it again.';
        return replaceQuantity(g,old,q,q?'Medication units saved':'Units off · Earlier amounts kept');
      }
    });
  }
  window.setupNewQuantity=(type,onCreate)=>groupEditor(null,type,onCreate);

  window.drawGroupQuantities=(g,defaults)=>{
    if (g.type==='tally') return;
    const q=g.quantity;
    const summary=q?[q.value==null?(q.unit?'Unit · '+q.unit:'Amount without a unit'):'Usual amount · '+quantityText(q),
      q.mode==='default'?'Use default':'Ask each time'].join(' · '):'Optional units are off. You can still add an amount to a single record.';
    defaults.querySelector('h3').after(node('p','grp-status quantity-summary',summary),
      button(q?'Edit units and amount':'Set up units and amount',()=>groupEditor(g),'small group-quantity-edit'));
    if (!q) return;
    const reports=groupSection('Report settings');
    reports.classList.add('quantity-reports');
    const select=choices([['exclude','Exclude missing amounts'],['zero','Count missing as zero']],q.missing);
    select.className='quantity-missing';
    select.onchange=()=>{
      const setting=select.value;
      select.value=q.missing;
      if (groupById(g.gid)!==g) return;
      const error=replaceQuantity(g,q,{...q,missing:setting},'Report settings saved');
      if (error) toast(error);
    };
    reports.append(field('Missing amounts'+(q.unit?' in '+q.unit:''),select),node('p','hint',
      'Recorded zeros always count. '+(q.missing==='zero'?'Missing amounts count as zero in averages.':'Averages include only recorded amounts.')+
      ' Reports keep different units separate. This setting leaves the records unchanged.'));
    defaults.after(reports);
  };
})();
