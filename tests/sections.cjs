'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium', args:['--no-sandbox']
  });
  try {
    const page = await browser.newPage({
      timezoneId:'Australia/Sydney', viewport:{width:375,height:812}, isMobile:true, hasTouch:true
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    const spot = await page.evaluate(() => {
      closeWalkthrough();
      const m = addEntry(20,30);
      let oldest;
      for (let i=1;i<=5;i++) oldest = addEvent(m, {at:new Date(Date.now()-i*3600000).toISOString()});
      openModal(m.id);
      return {mid:m.id,gid:m.gid,eid:oldest.eid};
    });

    // The editor has one scrolling surface. An older record remains directly
    // addressable without making the full history visible on every open.
    const rows = page.locator('#f-events .ev-row');
    assert.equal(await rows.count(),3);
    assert.deepEqual(await page.evaluate(() => {
      const original = window.save, n = state.events.length;
      try {
        window.save = () => false;
        return [addRecordFromModal(),state.events.length===n];
      } finally { window.save = original; $('toast').hidden = true; }
    }),[false,true]);
    assert.equal(await page.locator('#marker-sections > section > h3').count(),5);
    await page.locator('#f-all-records').tap();
    assert.equal(await rows.count(),6);
    await page.locator('#f-all-records').tap();
    assert.equal(await rows.count(),3);
    await page.locator('#f-cancel').tap();
    assert.equal(await page.evaluate(ref=>visitReminderSource(ref),spot),true);
    assert.equal(await page.locator('#f-events .reminder-source').getAttribute('data-eid'),spot.eid);
    assert.equal(await page.evaluate(() => document.activeElement.closest('.ev-row')?.dataset.eid),spot.eid);
    await page.locator('#f-save').tap();

    // A follow-up click from a pointerup over the map must never choose a row.
    await page.evaluate(() => {
      showView('body');
      openChooser('Tap a choice',[{gid:'a',label:'One'}],()=>{});
      for (const el of $('chooser-overlay').querySelectorAll('button')) {
        el.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
      }
    });
    assert.equal(await page.locator('#chooser-overlay').isVisible(),true);
    await page.locator('#chooser-overlay .chooser-list button').tap();
    assert.equal(await page.locator('#chooser-overlay').count(),0);

    // Skipped circuit turns can be reached from both directions.
    const response = await page.evaluate(() => {
      const startAt = new Date(Date.now()-300000).toISOString();
      const g = newGroup('circuit','Ring',{sid:'ring',startAt,repeats:[{every:1,unit:'minutes'}]});
      const [a] = [12,24].map(x=>addEntry(x,22,{gid:g.gid,noEvent:true}));
      answerReminder(g,startAt,'ignored');
      openModal(a.id);
      return state.responses.at(-1).id;
    });
    await page.locator('.marker-skip button').tap();
    const skip = page.locator('#agenda .review-item[data-response="'+response+'"]');
    await skip.locator('.visit-source').tap();
    assert.equal(await page.locator('.marker-skip.reminder-source').getAttribute('data-skip-id'),response);
    await page.locator('#f-cancel').tap();

    const course = await page.evaluate(() => {
      showView('settings'); showSetPage('Groups');
      const g = newGroup('countdown','Steps');
      g.courseProgress=3; g.start=5;
      openGroupDetail(g.gid);
      return g.gid;
    });
    const total = page.locator('.course-total');
    assert.equal(await page.locator('.course-progress').innerText(),'3 completed · 2 remaining');
    await total.fill('2');
    await total.blur();
    assert.equal(await total.inputValue(),'5');
    await total.fill('8');
    await total.blur();
    assert.equal(await page.locator('.course-progress').innerText(),'3 completed · 5 remaining');
    await total.fill('3');
    await total.blur();
    await page.locator('#confirm-no').tap();
    assert.equal(await total.inputValue(),'8');
    await page.evaluate(() => { $('toast').hidden=true; });
    await page.locator('#grp-detail .sch-device').tap();
    await page.evaluate(gid=>visitReminderSource({gid}),course);
    assert.ok(await page.locator('#grp-detail .sch-device').evaluate(el=>el===document.activeElement));

    // Ended dates never consume outstanding steps. Pausing requires confirmation.
    const ended = await page.evaluate(() => {
      const startAt = new Date(Date.now()-3600000).toISOString();
      const g = newGroup('countdown','Last date',{sid:'last',startAt,anchor:'grid',
        repeats:[{every:1,unit:'minutes'}],endsAfter:1});
      g.start=3;
      answerReminder(g,startAt,'ignored');
      openGroupDetail(g.gid);
      $('toast').hidden=true;
      return g.gid;
    });
    await page.locator('.sch-finish').tap();
    await page.locator('#confirm-no').tap();
    assert.equal(await page.evaluate(gid=>!!groupById(gid).schedule.pausedAt,ended),false);
    await page.locator('.sch-finish').tap();
    await page.locator('#confirm-yes').tap();
    assert.deepEqual(await page.evaluate(gid=>{
      const g = groupById(gid);
      return [!!g.schedule.pausedAt,g.start-courseProgress(g)];
    },ended),[true,3]);

    const tally = await page.evaluate(() => {
      const g = newGroup('tally','Cup');
      g.tally.unit='ml'; openGroupDetail(g.gid);
      return g.gid;
    });
    const unit = page.locator('#grp-detail').getByLabel('Unit',{exact:true});
    await unit.fill('cups'); await unit.blur();
    await page.locator('#confirm-no').tap();
    assert.equal(await unit.inputValue(),'ml');
    await unit.fill('cups'); await unit.blur();
    await page.locator('#confirm-yes').tap();
    assert.equal(await page.evaluate(gid=>tallyUnit(groupById(gid)),tally),'cups');

    // Returning from a linked rule restores focus and the style's scroll.
    await page.evaluate(()=>{showSetPage('Styles'); openStyleDetail('s-trail');});
    const rule = page.locator('#sty-detail-body [data-rule-index]').last();
    await rule.evaluate(el=>el.scrollIntoView({block:'center'}));
    const top = await page.evaluate(()=>$('app-main').scrollTop);
    await rule.tap();
    await page.locator('#rl-back').tap();
    assert.ok(await rule.evaluate(el=>el===document.activeElement));
    assert.ok(Math.abs(await page.evaluate(()=>$('app-main').scrollTop)-top)<2);

    for (const [width,height,scale,theme,hand] of [
      [375,812,100,'light','two'],[390,844,125,'dark','right'],[320,568,150,'terminal','left'],
      [420,900,150,'ocean','right'],[812,375,150,'bubblegum','two']
    ]) {
      await page.setViewportSize({width,height});
      const failures = await page.evaluate(({scale,theme,hand,spot})=>{
        Object.assign(state.settings,{uiScale:scale,theme,handMode:hand});
        applyTheme(); applyUiScale(); applyHandMode();
        const failures=[];
        const fit=id=>{
          const el=$(id);
          if (el.scrollWidth>el.clientWidth+1) failures.push(id+' overflow');
        };
        const hit=id=>{
          const el=$(id), b=el.getBoundingClientRect();
          if (!el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))
            failures.push(id+' unreachable');
        };
        showView('settings'); showSetPage('Groups');
        for (const g of state.groups) {openGroupDetail(g.gid); fit('grp-detail');}
        showView('body'); openMenu(spot.mid,14,32); fit('menu');
        if (!$('menu').querySelector('.menu-section-label')) failures.push('menu grouping');
        closeMenu(); openModal(spot.mid);
        $('f-all-records').click();
        const scroll=$('marker-sections');
        if (scroll.scrollHeight<=scroll.clientHeight || $('f-events').scrollHeight>$('f-events').clientHeight+1)
          failures.push('nested record scroll');
        fit('marker-sections');
        scroll.scrollTop=scroll.scrollHeight;
        for (const id of ['f-cancel','f-save','marker-card-pin']) hit(id);
        closeModal();
        return failures;
      }, {scale,theme,hand,spot});
      assert.deepEqual(failures,[],theme+' '+scale+'% '+failures.join(', '));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS editor sections, older record links, skipped turn navigation, confirmations and phone layouts');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
