/* An occurrence keeps its snooze count independently of every other time.
   Delays are minutes. Null at a lower level means inherit the live rule. */
'use strict';
const defaultSnoozeRule = {steps:[10],end:'repeat'};
function snoozeRuleFor(g) {
  return g.schedule?.snooze || groupById(g.gid)?.snooze || state.settings.snooze || defaultSnoozeRule;
}
function reminderDuration(n) {
  return n%1440===0 ? n/1440+'d' : n%60===0 ? n/60+'h' : n+' min';
}
function describeSnooze(rule) {
  const end={ask:'then ask',restart:'then restart',repeat:'repeat last'};
  return rule.steps.map(reminderDuration).join(' → ')+(rule.steps.length===1 && rule.end==='repeat'?' each time':' · '+end[rule.end]);
}
function nextSnooze(g,at) {
  const rule=snoozeRuleFor(g);
  const count=state.responses.filter(r=>r.at===at && r.kind==='snoozed' && sameReminderSource(g,r)).length;
  const n=rule.steps.length;
  if (count<n) return rule.steps[count];
  return rule.end==='ask' ? null : rule.steps[rule.end==='restart' ? count%n : n-1];
}
function reminderEl(tag,cls,text) {
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  if (text) node.textContent=text;
  return node;
}
function reminderButton(text,fn,cls='') {
  const b=reminderEl('button','btn '+cls,text);
  b.type='button'; b.onclick=fn;
  return b;
}
function reminderChoices(id,pairs,value) {
  const select=reminderEl('select');
  select.id=id;
  for (const [key,text] of pairs) select.add(new Option(text,key));
  select.value=value;
  return select;
}
function reminderField(name,control) {
  const label=reminderEl('label');
  label.append(name,control);
  return label;
}
function snoozeFields(current,inherited,parent='medication') {
  const box=reminderEl('section','agenda-section snooze-fields');
  const presets={simple:[10],gradual:[10,30,60],extended:[30,60,120]};
  const pairs=[['simple','Simple · 10 min'],['gradual','Gradual · 10, 30, 60 min'],
    ['extended','Longer · 30, 60, 120 min'],['custom','Custom sequence']];
  if (inherited) pairs.unshift(['inherit','Use '+parent+' default']);
  const rule=current || inherited || defaultSnoozeRule;
  let steps=rule.steps.slice();
  const preset=Object.keys(presets).find(k=>JSON.stringify(presets[k])===JSON.stringify(steps));
  const picker=reminderChoices('snooze-preset',pairs,!current && inherited?'inherit':rule.end==='repeat' && preset || 'custom');
  const end=reminderChoices('snooze-end',[['repeat','Repeat last delay'],['restart','Restart sequence'],['ask','Ask each time']],rule.end);
  const rows=reminderEl('div','snooze-rows'), options=reminderEl('div','snooze-edit');
  const preview=reminderEl('p','agenda-note');
  const change=(i,offset)=>{
    const j=i+offset;
    [steps[i],steps[j]]=[steps[j],steps[i]];
    render();
    rows.children[j].querySelector('input').focus();
  };
  function value() { return picker.value==='inherit'?null:{steps:steps.slice(),end:end.value}; }
  function show() {
    const active=value()||inherited;
    preview.textContent=active.steps.every(n=>Number.isInteger(n) && n>0 && n<=525600)
      ? describeSnooze(active) : 'Choose whole minutes from 1 to 525600.';
  }
  function render() {
    options.hidden=picker.value!=='custom';
    rows.replaceChildren();
    if (!options.hidden) steps.forEach((step,i)=>{
      const row=reminderEl('div','snooze-row');
      const input=document.createElement('input');
      input.type='number';input.inputMode='numeric';input.min='1';input.max='525600';input.required=true;
      input.value=step;
      input.setAttribute('aria-label','Snooze '+(i+1)+' minutes');
      input.oninput=()=>{steps[i]=input.valueAsNumber;show();};
      row.append(input,reminderEl('span','','min'));
      const up=reminderButton('↑',()=>change(i,-1));
      const down=reminderButton('↓',()=>change(i,1));
      const remove=reminderButton('×',()=>{steps.splice(i,1); render();});
      up.disabled=i===0;down.disabled=i===steps.length-1;remove.disabled=steps.length===1;
      ['Move up','Move down','Remove'].forEach((label,k)=>[up,down,remove][k].setAttribute('aria-label',label+' delay '+(i+1)));
      row.append(up,down,remove);rows.append(row);
    });
    show();
  }
  picker.onchange=()=>{
    if (presets[picker.value]) { steps=presets[picker.value].slice();end.value='repeat'; }
    if (picker.value==='inherit') {steps=inherited.steps.slice();end.value=inherited.end;}
    render();
  };
  end.onchange=show;
  const add=reminderButton('+ Add delay',()=>{ steps.push(steps[steps.length-1]||10);render();rows.lastChild.querySelector('input').focus(); });
  options.append(rows,add,reminderField('After the last delay',end));
  box.append(reminderField('Snooze rule',picker),preview,options);
  render();
  return {box,value};
}
function preferenceEditor(gid,close) {
  const g=gid && groupById(gid), target=g || state.settings;
  const form=reminderEl('form','agenda-editor');
  const head=reminderEl('div','agenda-head');
  head.append(reminderEl('h3','',g?g.name+' · Defaults':'Reminder defaults'),reminderButton('Cancel',()=>close()));
  const snooze=snoozeFields(target.snooze,g?state.settings.snooze:null,'app');
  const section=reminderEl('section','agenda-section');
  section.append(reminderEl('h4','','Show skips in For review'),
    reminderEl('p','agenda-note','Skipped times always stay in History. This setting applies to future skips.'));
  const switches={};
  let pick;
  if (g) {
    pick=reminderChoices('review-setting',[['inherit','Use app default · '+(state.settings.reviewSkips[g.type]?'On':'Off')],['yes','On'],['no','Off']],
      g.reviewSkips==null?'inherit':g.reviewSkips?'yes':'no');
    section.append(reminderField('Skipped reminders',pick));
  } else {
    for (const type of ['series','circuit','countdown','tally']) {
      switches[type]=statusButton(type[0].toUpperCase()+type.slice(1),!!target.reviewSkips[type],{id:'review-'+type});
      section.append(switches[type]);
    }
  }
  const footer=reminderEl('div','agenda-footer');
  const saveBtn=reminderEl('button','btn primary','Save defaults');
  saveBtn.type='submit';
  footer.append(saveBtn);
  const inherited=g ? reminderSources().filter(s=>s.gid===gid && !s.schedule.snooze).length : state.groups.filter(x=>!x.snooze).length;
  form.append(head,reminderEl('p','agenda-note',g?inherited+' schedules use this medication’s snooze rule.':inherited+' medications use the app snooze rule. Medication overrides stay in place.'),snooze.box,section,footer);
  form.onsubmit=async e=>{
    e.preventDefault();
    const settings=g ? (pick.value==='inherit'?null:pick.value==='yes') : Object.fromEntries(Object.entries(switches).map(([k,b])=>[k,b.checked]));
    if (!await confirmBox('Apply these defaults to '+(g?g.name:'medications without overrides')+'? Existing alert times and review items stay unchanged.','Save defaults')) return;
    if (target!==(g?groupById(gid):state.settings)) return toast('Reopen these settings to apply changes.');
    const before=target.reviewSkips;
    target.reviewSkips=settings;
    if (commitReminder(target,'snooze',snooze.value(),'Defaults saved')) close();
    else target.reviewSkips=before;
  };
  return form;
}
