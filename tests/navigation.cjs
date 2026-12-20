'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    const page = await browser.newPage({viewport: {width:375, height:812}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    await page.locator('#wt-skip').tap();
    await page.evaluate(() => { state.settings.animSpeed='off'; applyAnimSpeed(); });
    await page.locator('#toggle-zoom').tap();
    await page.locator('#zoom-in').tap();
    assert.notEqual(await page.locator('#zoom-level').textContent(), '100%');
    await page.locator('#zoom-reset').tap();
    await page.locator('#toggle-zoom').tap();
    await page.locator('#side-back').tap();
    assert.equal(await page.locator('#side-back').getAttribute('aria-pressed'), 'true');
    await page.locator('#side-front').tap();
    const box = await page.locator('#stage').boundingBox();
    await page.touchscreen.tap(box.x+box.width/2, box.y+box.height/2);
    assert.equal(await page.evaluate(() => state.entries.length), 1);
    await page.locator('#drawer-handle').tap();
    assert.equal(await page.locator('#drawer-handle').getAttribute('aria-expanded'), 'true');
    await page.locator('#drawer-handle').press('Enter');
    assert.equal(await page.locator('#drawer-handle').getAttribute('aria-expanded'), 'false');
    await page.locator('#tab-body').press('ArrowRight');
    assert.equal(await page.locator('#tab-history').getAttribute('aria-selected'), 'true');
    await page.locator('#history-list .lad-pick').first().check();
    assert.ok(await page.locator('#bulk-delete').isVisible());
    await page.locator('#sel-none').tap();
    assert.ok(!await page.locator('#bulk-delete').isVisible());
    await page.locator('#history-list .lad-cell[role=button]').first().press('Enter');
    assert.ok(await page.locator('#marker-card').isVisible());
    await page.locator('#f-cancel').click();
    await page.locator('#tab-history').press('End');
    await page.locator('#set-search').fill('Back up to a file');
    assert.ok(await page.locator('#set-data').isVisible());
    await page.locator('#set-search').fill('badquery4321');
    assert.ok(await page.locator('#set-noresult').isVisible());
    await page.getByRole('button',{name:'Reminders',exact:true}).tap();
    assert.equal(await page.locator('#set-search').inputValue(), '');
    assert.deepEqual(await page.evaluate(() => [...setPages].filter(([,p])=>!p.hidden).map(([k])=>k)), ['Reminders']);
    await page.getByRole('button',{name:'Groups',exact:true}).tap();
    await page.locator('#grp-list .grp-item').first().tap();
    await page.locator('#set-search').fill('nonsense');
    await page.evaluate(() => closeGroupDetail());
    await page.locator('#set-search').clear();
    assert.ok(!await page.locator('#grp-detail').isVisible());
    assert.ok(await page.locator('#grp-list').isVisible());
    await page.locator('#set-search').fill('Theme');
    await page.locator('#tab-reports').tap();
    await page.evaluate(() => { $('app-main').scrollTop=250; });
    await page.locator('#tab-settings').tap();
    assert.equal(await page.locator('#set-search').inputValue(), '');
    assert.equal(await page.evaluate(() => $('app-main').scrollTop), 0);
    await page.setViewportSize({width:320,height:568});
    await page.locator('#set-category').selectOption('Data');
    assert.ok(await page.locator('#set-data').isVisible());

    // Simulate different screen sizes and themes with a stable current log.
    // Check actual hit targets rather than the presence of CSS declarations.
    const sizes = [[320,568,150,'dark'],[375,812,100,'light'],[390,844,125,'bubblegum'],
      [768,1024,100,'ocean'],[812,375,150,'terminal'],[1280,800,100,'light']];
    for (const [width,height,scale,theme] of sizes) {
      await page.setViewportSize({width,height});
      const failures = await page.evaluate(({scale,theme}) => {
        const failures = [];
        const hit = el => {
          const b = el.getBoundingClientRect();
          const p = document.elementFromPoint(b.left + b.width/2,b.top + b.height/2);
          if (!b.width || !b.height || !el.contains(p)) failures.push('hidden ' + el.id);
        };
        state.settings.uiScale = scale;
        state.settings.theme = theme;
        applyUiScale(); applyTheme();
        $('toast').hidden = true;
        showView('body');
        for (const selector of ['.tab','#size-toggle','#side-front','#side-back','#drawer-handle']) {
          for (const item of document.querySelectorAll(selector)) hit(item);
        }
        const stage = $('stage').getBoundingClientRect();
        if (stage.height < 100) failures.push('map height ' + stage.height);
        const tabTops = new Set([...document.querySelectorAll('.tab')].map(n=>n.getBoundingClientRect().top));
        if (tabTops.size !== 1) failures.push('tab wrap');
        state.settings.handMode = 'right';
        applyHandMode();
        for (const node of ['size-toggle','side-front','side-back','drawer-handle']) hit($(node));
        replayOpen();
        hit($('replay-close'));
        hit($('drawer-handle'));
        if ($('stage').getBoundingClientRect().height < 70) failures.push('map hidden during replay');
        replayClose();
        state.settings.handMode='two';
        applyHandMode();
        state.settings.drawerPin = 9999;
        setDrawer(true); hit($('drawer-handle'));
        if (currentDrawerOffset() !== 0) failures.push('invalid drawer pin was applied');
        setDrawer(false); state.settings.drawerPin = null;
        const main = $('app-main');
        for (const view of ['history','reports','settings']) {
          showView(view);
          if (main.scrollWidth > main.clientWidth+1) failures.push('overflow in ' + view);
        }
        for (const [, label] of SET_CATS) {
          showSetPage(label,false);
          if (main.scrollWidth > main.clientWidth+1) failures.push('overflow in ' + label);
          if (setPages.get(label).hidden) failures.push('hidden ' + label);
        }
        showSetPage('Data',false);
        $('storage-fail-banner').hidden=false;
        hit($('tab-settings'));
        hit($('set-category').offsetWidth ? $('set-category') : setChipEls.get('Data').btn);
        $('storage-fail-banner').hidden=true;
        return failures;
      },{scale,theme});
      assert.deepEqual(failures, [], 'Layout failures at ' + [width,height,scale,theme].join('/') + ' ' + failures);
    }
    // An active group deep in a long row should reveal itself without hiding
    // the map. Verify the native inset variables on a narrow screen too.
    await page.setViewportSize({width:390,height:844});
    const strip = await page.evaluate(() => {
      document.documentElement.style.setProperty('--safe-area-inset-top','48px');
      document.documentElement.style.setProperty('--safe-area-inset-bottom','34px');
      showView('body');
      for (let i=0;i<12;i++) newGroup('series', 'Example group ' + i);
      setActiveGroup(state.groups.at(-1).gid);
      const group = $('gb-row').querySelector('.active-g');
      const inside = group.getBoundingClientRect();
      const outer = $('gb-row').getBoundingClientRect();
      const fill = getComputedStyle(group).backgroundColor;
      return [inside.left >= outer.left && inside.right <= outer.right,
        getComputedStyle(group).color !== fill, $('tab-body').getBoundingClientRect().top >= 48,
        $('side-front').getBoundingClientRect().bottom < innerHeight-34];
    });
    assert.deepEqual(strip, [true,true,true,true]);
    assert.deepEqual(errors, []);
    console.log('PASS touch and keyboard navigation, editor/search state, drawer pin and six responsive layouts');
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1;});
