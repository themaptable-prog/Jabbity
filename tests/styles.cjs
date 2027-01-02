'use strict';

const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
  try {
    const page = await browser.newPage({viewport:{width:360, height:820}, isMobile:true, hasTouch:true, serviceWorkers:"block"});
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    await page.evaluate(() => { closeWalkthrough(); showView('settings'); showSetPage('Styles'); });
    const defaults = await page.evaluate(() => {
      const before = JSON.stringify(state);
      // Freezing these arrays catches preview code that adds/removes temporary records.
      const groups = state.groups, entries = state.entries;
      state.groups = Object.freeze(groups.slice());
      state.entries = Object.freeze(entries.slice());
      const samples = {};
      try {
        for (const st of state.styles) {
          samples[st.sid] = [...styleSampleRow(st).children].map(cell => cell.dataset.rule);
        }
      } finally {
        state.groups = groups;
        state.entries = entries;
      }
      const types = ['series', 'countdown', 'circuit', 'tally'];
      return {
        unchanged: JSON.stringify(state) === before,
        resolved: types.map(type => defaultStyle(type)?.sid),
        circuit: samples['s-nextup'], fade: samples['s-trail'],
        tally: samples['s-stale'],
        size: ['static', 'dynamic'].map(sizeMode => sanitizeEntries([{
          id: 'small', size: 3, sizeMode, created: new Date().toISOString(), x: 10, y: 20
        }])[0].size)
      };
    });
    assert.equal(defaults.unchanged, true);
    assert.deepEqual(defaults.resolved, ['s-numbered','s-course','s-nextup','s-badge']);
    assert.deepEqual(defaults.circuit.slice(0, 3), ['r-site-quiet','r-last-hatch','r-next-up']);
    assert.ok(['r-old7', 'r-old70', 'r-base', 'r-newest'].every(r => defaults.fade.includes(r)));
    assert.equal(defaults.tally[0], 'r-day-bright');
    assert.ok(defaults.tally.includes('r-stale'));
    assert.deepEqual(defaults.size, [3,10]);

    const checkVisibility = await page.evaluate(() => {
      const saved = state;
      state = JSON.parse(JSON.stringify(saved));
      try {
        const g = state.groups[0];
        g.styleId = 's-numbered';
        g.name = 'Morning'; g.label = 'A different default label';
        const e = Jab.clean('marker', {id:'marker', gid:g.gid, x:20, y:30, created:new Date(Date.now()-10*864e5).toISOString()});
        state.entries = [e]; invalidateSlots();
        const r = ruleById('r-newest');
        r.anno.caption = 'group';
        const lines = () => markerTextLines(resolveLook(e), e, state.settings, {floor:false}).below;
        const named = lines();
        g.suppress.caption = true;
        const suppressed = lines();
        g.suppress.caption = false;
        r.form = 'hidden';
        const hidden = mapEntries().length === 0 &&
          miniMarkerCell(e).querySelector('.mini-hidden') !== null &&
          miniFaceEl(e).textContent === '1';
        g.type = 'tally';
        r.selector.type = 'older';
        invalidateSlots();
        const visible = resolveLook(e, 1).rule.rid === 'r-base' && mapEntries().length === 1;
        g.type = 'series'; r.selector.type = 'every'; r.form = 'shape';
        r.fade = 100;
        const invisible = mapEntries().length === 0 && !!hiddenWhy(e);
        r.fade = 0;
        state.entries = Array.from({length:Jab.limits.MAP_SHOWN+4}, (_, i) => ({...e, id:'m'+i}));
        invalidateSlots();
        const capped = mapEntries();
        const capOK = capped.length === Jab.limits.MAP_SHOWN && capped[0].e.id === 'm0' && mapCapDropped === 4;
        state.styles = []; state.rules = Array.from({length:MAX_RULES_LIB}, (_,i) => Jab.clean('rule', {rid:'full-'+i}));
        ensureStyles();
        const bounded = state.styles.length >= 1 && state.styles.length <= MAX_STYLES && state.rules.length === MAX_RULES_LIB;
        return {named, suppressed, hidden, visible, invisible, capOK, bounded};
      } finally {
        state = saved; invalidateSlots(); renderAll();
      }
    });
    assert.deepEqual(checkVisibility, {named:['Morning'],suppressed:[],hidden:true,visible:true,invisible:true,capOK:true,bounded:true});

    await page.evaluate(() => openRuleDetail('r-base', 's-course'));
    assert.match(await page.locator('#rl-preview').innerText(), /Course/);
    assert.ok(await page.locator('#rl-sharing').isVisible());
    await page.locator('#rl-sharing button').tap();
    await page.locator('#rl-size').fill('81');
    await page.locator('#rl-size').blur();
    assert.deepEqual(await page.evaluate(() => [
      ruleById('r-base').size, rulesOf(styleById('s-course'))[0].size,
      stylesUsing(openRuleRid).length
    ]), [50, 81, 1]);
    await page.selectOption('#rl-caption', 'group');
    await page.selectOption('#rl-caption-at', 'above');
    await page.selectOption('#rl-stamp', 'time');
    await page.selectOption('#rl-stamp-at', 'below');
    assert.equal(await page.locator('#rl-preview .mini-anno.above').first().innerText(), 'Medication');
    assert.ok(await page.locator('#rl-preview .mini-anno.below').count() > 0);
    await page.selectOption('#rl-form', 'picture');
    assert.ok(await page.locator('#rl-colour-wrap').isHidden());
    assert.ok((await page.locator('#rl-preview .mini-marker').first().textContent()).length > 0);
    await page.selectOption('#rl-form', 'symbol');
    assert.ok(await page.locator('#rl-shape-wrap').isVisible());
    await page.selectOption('#rl-form', 'hidden');
    assert.ok(await page.locator('#rl-caption').isHidden());
    assert.equal(await page.locator('#rl-preview .mini-hidden').count(), 5);

    await page.evaluate(() => openRuleDetail('r-turn', 's-turning'));
    assert.equal(await page.locator('#rl-preview .mini-marker').count(), 6);
    await page.locator('#rl-turn input[aria-label="Colour 1"]').fill('#123456');
    assert.equal(await page.evaluate(() => ruleById('r-turn').turn[0]), '#123456');
    assert.equal(await page.locator('#rl-preview .mini-marker').first().evaluate(el => el.style.backgroundColor), 'rgb(18, 52, 86)');
    await page.selectOption('#rl-form', 'symbol');
    await page.locator('#confirm-no').tap();
    assert.deepEqual(await page.evaluate(() => [ruleById('r-turn').form, ruleById('r-turn').turn.length]), ['shape',6]);
    await page.evaluate(() => openStyleDetail('s-trail'));
    await page.selectOption('#sty-type', 'single');
    await page.locator('#confirm-no').tap();
    assert.equal(await page.evaluate(() => styleById('s-trail').rules.length), 4);
    await page.locator('#sty-copy').tap();
    const independent = await page.evaluate(() => {
      const src = styleById('s-trail'), copy = styleById(openStyleSid);
      const old = rulesOf(src), fresh = rulesOf(copy);
      return copy.sid !== src.sid && !copy.inCycle && src.fits !== copy.fits &&
        old.length === fresh.length && fresh.every((rule,i) => rule.rid !== old[i].rid &&
          rule.anno !== old[i].anno && rule.selector !== old[i].selector && rule.turn !== old[i].turn);
    });
    assert.equal(independent, true);
    await page.evaluate(() => openStyleDetail('s-trail'));
    await page.locator('#sty-fits button[data-fit="series"]').click();
    await page.evaluate(() => openStyleDetail('s-diamonds'));
    await page.locator('#sty-erase').tap();
    await page.locator('#confirm-yes').tap();
    await page.reload();
    assert.deepEqual(await page.evaluate(() => [styleById('s-trail').fits, styleById('s-diamonds'),
      ruleById('r-turn').turn[0], rulesOf(styleById('s-course'))[0].size]), [[],null,'#123456',81]);
    await page.setViewportSize({width:320,height:650});
    const overflow = await page.evaluate(() => {
      showView('settings'); showSetPage('Styles');
      const failures = [];
      for (const size of [100,125,150]) {
        state.settings.uiScale = size;
        applyUiScale();
        for (const id of ['sty-list','sty-detail','rl-detail']) {
          if (id === 'sty-list') closeStyleDetail();
          if (id === 'sty-detail') openStyleDetail('s-trail');
          if (id === 'rl-detail') openRuleDetail('r-turn','s-turning');
          const panel = $(id);
          if (panel.scrollWidth > panel.clientWidth + 1) failures.push([id,size,panel.clientWidth,panel.scrollWidth]);
        }
      }
      return failures;
    });
    assert.deepEqual(overflow, []);
    assert.deepEqual(errors, []);
    console.log('PASS marker styles, previews, map visibility, data round trip and narrow layouts');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
