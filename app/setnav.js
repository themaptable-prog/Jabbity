/* Settings categories, search and navigation. Editors own their hidden flags.
   Search filters using a separate class so re-rendering a group or a style
   while a filter is active cannot reopen or hide an editor by accident. */
'use strict';

const SET_CATS = [
  ['Medications', 'Groups'], ['Reminders', 'Reminders'], ['Styles', 'Styles'],
  ['Tapping', 'Tapping'], ['Theme', 'Theme'], ['Accessibility', 'Comfort'],
  ['Privacy', 'Privacy'], ['Your data', 'Data'], ['About', 'About']
];
const setPages = new Map();
const setChipEls = new Map();

function headingWords(h) {
  return [...h.childNodes].filter(n => !n.classList?.contains('info-i'))
    .map(n => n.textContent).join('').trim();
}

/* Each heading starts a section and a category heading starts a page.
   Match each heading independently. A missing anchor must never cause
   every category following it to disappear. */
function settingsSections() {
  const out = [];
  const hosts = setPages.size ? setPages : [[null, $('view-settings')]];
  for (const [label, host] of hosts) {
    let cat = label;
    let section;
    for (const node of host.children) {
      if (node.tagName === 'H2') {
        if (label === null) {
          const match = SET_CATS.find(([title]) => title === headingWords(node));
          if (match) cat = match[1];
        }
        section = { h2: node, cat, nodes: [] };
        out.push(section);
      }
      if (section) section.nodes.push(node);
    }
  }
  return out;
}

function buildSettingsPages() {
  const view = $('view-settings');
  const sections = settingsSections();
  for (const [, label] of SET_CATS) {
    const page = document.createElement('div');
    page.className = 'set-page';
    page.dataset.page = label;
    page.id = 'set-' + label.toLowerCase();
    page.hidden = true;
    view.appendChild(page);
    setPages.set(label, page);
  }
  for (const sec of sections) {
    const page = setPages.get(sec.cat);
    if (page) page.append(...sec.nodes);
  }
}

function showSetPage(label, persist = true) {
  if (!setPages.size) return;
  const want = setPages.has(label) ? label : SET_CATS[0][1];
  // Links from editors, group menus and reminders work even mid-search.
  $('set-search').value = '';
  const changed = state.settings.setPage !== want;
  state.settings.setPage = want;
  filterSettings();
  if (persist && changed) save();
}

function buildSetNav() {
  const host = $('set-chips');
  host.textContent = '';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Settings categories');
  setChipEls.clear();

  // Short and narrow screens use a native list, so even the last
  // category is available without a horizontal swipe.
  const picker = document.createElement('select');
  picker.id = 'set-category';
  picker.setAttribute('aria-label', 'Settings category');
  const results = new Option('Search results', '');
  results.disabled = true;
  picker.add(results);
  picker.addEventListener('change', () => showSetPage(picker.value));
  host.before(picker);

  for (const [, label] of SET_CATS) {
    const page = setPages.get(label);
    if (!page) continue;
    const shown=label==='Groups'?'Medications':label;
    picker.add(new Option(shown,label));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'set-chip';
    btn.textContent = shown;
    btn.setAttribute('aria-controls', page.id);
    btn.addEventListener('click', () => showSetPage(label));
    host.appendChild(btn);
    setChipEls.set(label, { btn });
  }
  $('set-noresult').setAttribute('role', 'status');
  // At high UI scale the native category picker shares this row.
  const search = $('set-search');
  const label = search.placeholder;
  const adaptSearch = () => { search.placeholder = search.clientWidth < 155 ? 'Search' : label; };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(adaptSearch).observe(search);
}

function markSetChip(label) {
  for (const [l, { btn }] of setChipEls) {
    btn.classList.toggle('on', l === label);
    btn.setAttribute('aria-current', l === label ? 'page' : 'false');
  }
  $('set-category').value = label || '';
}

function filterSettings() {
  const q = $('set-search').value.trim().toLowerCase();
  const back = setPages.has(state.settings.setPage) ? state.settings.setPage : SET_CATS[0][1];
  const pages = new Set();
  for (const sec of settingsSections()) {
    const hit = !q || sec.nodes.some(n => {
      if (n.textContent.toLowerCase().includes(q)) return true;
      // Help text explains what a setting does and often contains the search term.
      return [...n.querySelectorAll('.info-i')].some(b => infoTextOf(b).toLowerCase().includes(q));
    });
    if (hit) pages.add(sec.cat);
    sec.nodes.forEach(n => n.classList.toggle('search-miss', !hit));
  }
  for (const [label, page] of setPages) page.hidden = q ? !pages.has(label) : label !== back;
  markSetChip(q ? null : back);
  $('set-noresult').hidden = !q || pages.size > 0;
  if (!$('view-settings').hidden) $('app-main').scrollTop = 0;
}

$('set-search').addEventListener('input', filterSettings);
