'use strict';
const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');

(async () => {
  const browser = process.env.TEST_WEBKIT === '1' ? await webkit.launch()
    : await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
  try {
    const page = await browser.newPage({
      viewport: {width: 375, height: 812}, isMobile: true, hasTouch: true, serviceWorkers: 'block'
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(4500);
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    await page.evaluate(() => { closeWalkthrough(); showView('settings'); showSetPage('Groups'); });
    const noLegacy = async () => assert.equal(await page.locator('input[type=checkbox], [role=checkbox]').count(), 0);
    const pressed = async (selector, value) => {
      const button = page.locator(selector).first();
      assert.equal(await button.getAttribute('aria-pressed'), String(value), selector);
      assert.equal(await button.evaluate(b => b.checked), value, selector);
      assert.equal(await button.locator('.status-state').textContent(), value ? 'On' : 'Off', selector);
    };
    await noLegacy();
    assert.ok(await page.locator('button[data-status]').count() >= 20);
    assert.equal(await page.locator('button[data-status]:not([type=button]),button button[data-status],button[data-status] button').count(), 0);
    await pressed('#rep-csv-events', true);
    await pressed('#grp-new-sched', false);
    await page.locator('#grp-new-sched .status-label').tap();
    await pressed('#grp-new-sched', true);
    await page.locator('#grp-new-sched').press('Space');
    await pressed('#grp-new-sched', false);
    await page.locator('#grp-new-sched').press('Enter');
    await pressed('#grp-new-sched', true);

    // Real group cards rebuild their DOM on every edit. Use a fresh locator
    // and verify the stored values and focus on the rebuilt controls.
    await page.evaluate(() => openGroupDetail(state.groups[0].gid));
    await noLegacy();
    const startup = '#grp-detail .grp-startup';
    const before = await page.evaluate(() => !!state.groups[0].defaultActive);
    await page.locator(startup).press('Space');
    await pressed(startup, !before);
    assert.equal(await page.evaluate(() => !!state.groups[0].defaultActive), !before);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('grp-startup')), true);
    await page.locator('#grp-detail .grp-suppress').first().tap();
    assert.equal(await page.evaluate(() => state.groups[0].suppress.caption), true);
    await pressed('#grp-detail .grp-suppress', true);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => [!!state.groups[0].defaultActive,state.groups[0].suppress.caption]), [!before,true]);

    await page.evaluate(() => { showView('settings'); showSetPage('Tapping'); });
    const quick = await page.evaluate(() => !!state.settings.quickTimes[0].on);
    await page.locator('#qt-list button[data-status]').first().tap();
    await pressed('#qt-list button[data-status]', !quick);
    assert.equal(await page.evaluate(() => state.settings.quickTimes[0].on), !quick);

    await page.evaluate(() => {
      showView('body');
      const e = addEntry(45,56);
      openModal(e.id);
    });
    await noLegacy();
    await page.locator('#f-pin-num').tap();
    await pressed('#f-pin', true);
    await page.locator('#f-size-own').tap();
    await pressed('#f-size-own', true);
    await page.locator('#f-cancel').click();
    await page.evaluate(() => showView('history'));
    await page.locator('#history-list .lad-pick').first().press('Enter');
    await pressed('#history-list .lad-pick', true);
    assert.equal(await page.evaluate(() => selection.size), 1);
    assert.equal(await page.locator('#marker-card').isVisible(), false);
    await page.locator('#history-list .lad-pick').first().tap();
    await pressed('#history-list .lad-pick', false);
    assert.equal(await page.evaluate(() => selection.size), 0);

    await page.evaluate(() => {
      showView('body');
      openChooser('Choose', [{label:'First',gid:'one'}], (id, on) => {window.picked = [id,on];},
        {check:{label:'Include this option',checked:true}});
    });
    await noLegacy();
    await pressed('#chooser-overlay button[data-status]', true);
    await page.locator('#chooser-overlay button[data-status]').tap();
    await page.locator('#chooser-overlay .chooser-list button').tap();
    assert.deepEqual(await page.evaluate(() => window.picked), ['one',false]);

    // Selecting an empty group must not strand Replay with inaccessible filters.
    await page.evaluate(() => {
      newGroup('series','Empty group');
      replayOpen();
    });
    await page.locator('#replay-groups').press('Enter');
    const emptyGroup = page.locator('#replay-gpop').getByRole('button', {name:'Empty group',exact:true});
    await emptyGroup.press('Space');
    assert.equal(await emptyGroup.getAttribute('aria-pressed'),'true');
    assert.equal(await emptyGroup.evaluate(b => document.activeElement === b),true);
    assert.equal(await page.locator('#replay-play').isDisabled(),true);
    await emptyGroup.press('Escape');
    assert.equal(await page.locator('#replay-groups').getAttribute('aria-expanded'),'false');
    await page.locator('#replay-close').tap();
    await page.evaluate(() => replayOpen());
    await page.locator('#replay-groups').tap();
    await emptyGroup.tap();
    assert.equal(await page.locator('#replay-play').isEnabled(),true);
    await page.locator('#replay-groups').tap();
    await page.locator('#replay-arch').tap();
    await pressed('#replay-arch',true);
    await page.locator('#replay-close').tap();
    await noLegacy();

    // A standalone fixture also exercises a label's native activation and
    // the difference between programmatic painting and a user change.
    await page.evaluate(() => {
      const form = document.createElement('form');
      form.id = 'probe';
      form.style.cssText = 'position:fixed;top:5px;left:5px;z-index:5000;display:flex;gap:10px;align-items:center;background:var(--bg2);padding:10px';
      const t = statusButton('Sample', false, {id:'sample-toggle'});
      const label = document.createElement('label');
      label.htmlFor = t.id;
      label.textContent = 'External label';
      form.append(t,label);
      window.changes = [];
      for (const type of ['input','change','submit']) form.addEventListener(type, e => {
        window.changes.push(type);
        if (type === 'submit') e.preventDefault();
      });
      document.body.append(form);
      t.checked = true;
      t.indeterminate = true;
    });
    assert.equal(await page.locator('#sample-toggle').getAttribute('aria-pressed'), 'mixed');
    await page.locator('#probe label').tap();
    await pressed('#sample-toggle', true);
    assert.deepEqual(await page.evaluate(() => window.changes), ['input','change']);
    await page.evaluate(() => {
      const b = $('sample-toggle');
      b.disabled = true;
      b.click();
      b.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    });
    await pressed('#sample-toggle', true);
    assert.deepEqual(await page.evaluate(() => window.changes), ['input','change']);
    const audit = await page.evaluate(() => {
      const b = $('sample-toggle');
      const failures = [];
      const luminance = css => css.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/255)
        .map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4)
        .reduce((s,x,i)=>s+x*[0.2126,0.7152,0.0722][i],0);
      const contrast = (fg,bg) => {
        const l=luminance(fg), r=luminance(bg);
        return (Math.max(l,r)+0.05)/(Math.min(l,r)+0.05);
      };
      for (const theme of THEMES.filter(t=>t!=='system')) {
        document.documentElement.dataset.theme=theme;
        const seen = [];
        for (const [isOn,disabled] of [[false,false],[true,false],[true,true]]) {
          b.checked=isOn;
          b.disabled=disabled;
          const c=getComputedStyle(b);
          const badge=getComputedStyle(b.querySelector('.status-state'));
          const badgeBg=badge.backgroundColor.includes('rgba(') ? c.backgroundColor : badge.backgroundColor;
          if (contrast(c.color,c.backgroundColor) < 4.5 || contrast(badge.color,badgeBg)<4.5) failures.push([theme,isOn,disabled,'contrast']);
          seen.push([c.backgroundColor,c.color,c.borderTopStyle].join('/'));
        }
        if (new Set(seen).size!==3) failures.push([theme,'indistinct states']);
      }
      $('probe').remove();
      applyTheme();
      return failures;
    });
    assert.deepEqual(audit, []);
    assert.deepEqual(errors, []);
    console.log('PASS status buttons, touch, keyboard, focus, labels, history selection, disabled states and theme contrast');
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode=1;});
