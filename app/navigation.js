/* Keep one set of live controls across wide and compact layouts.
   Icons supplement the existing button names and never own clicks. */
'use strict';

(function wireNavigation() {
  const paths = {
    body: 'M8.5 5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M4 10l8 2 8-2 M12 12v3m-4 7 4-7 4 7',
    history: 'M3 12a9 9 0 1 1 3 6.7 M3 6v6h6 M12 7v5l3 2',
    reminders: 'M6 10a6 6 0 0 1 12 0c0 3.5 1 5 2 6v1H4v-1c1-1 2-2.5 2-6Z M12 2v2 M10 20a2.3 2.3 0 0 0 4 0',
    reports: 'M3 3v18h18 M8 16v-4 M13 16V5 M18 16V9',
    settings: 'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h4m4 0h10 M6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M14 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    view: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6 M7 10h6 M10 7v6',
    size: 'M4 9V4h5 M15 4h5v5 M4 15v5h5 M15 20h5v-5 M4 4l6 6 M20 20l-6-6',
    find: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M2 12h3m14 0h3 M12 2v3m0 14v3',
    undo: 'M8 4 3 9l5 5 M3 9h11a6 6 0 0 1 0 12H9',
    redo: 'M16 4l5 5-5 5 M21 9H10a6 6 0 0 0 0 12h5'
  };
  function decorate(el, name, label) {
    const icon = svgEl('svg', { 'aria-hidden': 'true', class: 'nav-icon', viewBox: '0 0 24 24' });
    icon.appendChild(svgEl('path', { d: paths[name] }));
    const text = document.createElement('span');
    text.className = 'nav-label';
    text.textContent = label || el.textContent.trim();
    el.replaceChildren(icon, text);
  }
  for (const tab of document.querySelectorAll('.tabs .tab')) {
    decorate(tab, tab.dataset.view);
    tab.title = tab.textContent;
    // Tapping the current tab is a shortcut back to the beginning of a long page.
    tab.addEventListener('click', () => { $('app-main').scrollTop = 0; });
  }
  for (const name of ['undo', 'redo']) {
    for (const prefix of ['btn-', 'hist-']) decorate($(prefix + name), name, name);
  }
  decorate($('size-toggle'), 'size');
  decorate($('refocus-marker'), 'find');
  $('hb-side').setAttribute('aria-label', 'Switch body side');
  const shortcuts = document.querySelectorAll('[data-hb]');
  for (const button of shortcuts) {
    const label = $('tab-' + button.dataset.hb).textContent;
    button.title = label;
    decorate(button, button.dataset.hb, label);
  }
  function markShortcuts(view) {
    for (const button of shortcuts) {
      button.setAttribute('aria-current', button.dataset.hb === view ? 'page' : 'false');
    }
  }
  markShortcuts('body');
  const panel = document.querySelector('.ov-right');
  panel.id = 'zoom-panel';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'toggle-zoom';
  toggle.className = 'btn small';
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-label', 'Zoom and saved views');
  decorate(toggle, 'view', 'View');
  panel.before(toggle);
  function showZoom(open) {
    panel.classList.toggle('expanded', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  showZoom(false);
  toggle.addEventListener('click', () => showZoom(!panel.classList.contains('expanded')));
  // Escape from inside the disclosure must leave a move or a drawer intact.
  document.querySelector('.overlay-row').addEventListener('keydown', evt => {
    if (evt.key !== 'Escape' || !panel.classList.contains('expanded')) return;
    evt.stopPropagation();
    showZoom(false);
    toggle.focus();
  });

  // When a chip moves beyond a single row, scroll only that row, never
  // the document. Bring a previously hidden group into view on return.
  const groups = $('gb-row');
  function revealGroup() {
    const active = groups.querySelector('.active-g');
    if (!active || !groups.clientWidth) return;
    const row = groups.getBoundingClientRect();
    const chip = active.getBoundingClientRect();
    if (chip.left < row.left + 4 || chip.right > row.right - 4) {
      groups.scrollLeft += (chip.left + chip.right - row.left - row.right) / (2 * uiScaleFactor());
    }
  }
  groups.addEventListener('groupchange', revealGroup);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(revealGroup).observe(groups);
  revealGroup();

  // The same scrollport serves all pages. Carrying a long report's
  // scroll position to Settings used to hide the new page's first controls.
  window.addEventListener('jabbity:view', ({ detail: { from, to } }) => {
    $('app-main').scrollTop = 0;
    // A previous page's Undo toast can cover the next page's Save action.
    $('toast').hidden = true;
    clearSwipe();
    clearTimeout(toastTimer);
    markShortcuts(to);
    closeInfo();
    closeFilterPanel();
    if (from === 'body') {
      showZoom(false);
      if (replay.playing) replayPause();
    }
  });
})();
