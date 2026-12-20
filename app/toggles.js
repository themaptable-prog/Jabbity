/* Native toggle buttons. The label and state are one touch target. Programmatic
   updates stay silent so rendering data cannot accidentally write it back. */
'use strict';

function initStatusButton(button) {
  if (Object.prototype.hasOwnProperty.call(button, 'checked')) return button;
  button.type = 'button';
  button.dataset.status = '';
  const caption = document.createElement('span');
  caption.className = 'status-label';
  caption.append(...button.childNodes);
  const indicator = document.createElement('span');
  indicator.className = 'status-state';
  // The accessible name is stable. Assistive technology gets the state
  // from aria-pressed rather than having to announce the same word twice.
  indicator.setAttribute('aria-hidden', 'true');
  if (caption.textContent.trim()) button.appendChild(caption);
  button.appendChild(indicator);
  let checked = button.getAttribute('aria-pressed') === 'true';
  let mixed = button.getAttribute('aria-pressed') === 'mixed';
  function paint() {
    button.setAttribute('aria-pressed', mixed ? 'mixed' : String(checked));
    indicator.textContent = mixed ? 'Mix' : checked ? 'On' : 'Off';
  }
  Object.defineProperties(button, {
    checked: {
      get() { return checked; },
      set(value) { checked = !!value; mixed = false; paint(); }
    },
    indeterminate: {
      get() { return mixed; },
      set(value) { mixed = !!value; paint(); }
    }
  });
  paint();
  // Touch, mouse, keyboard and a label with a matching "for" attribute all
  // invoke native button activation. Avoid handling any of those twice.
  button.addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  button.addEventListener('click', event => {
    if (event.defaultPrevented || button.matches(':disabled') ||
        button.getAttribute('aria-disabled') === 'true') return;
    button.checked = mixed || !checked;
    button.dispatchEvent(new Event('input', { bubbles: true }));
    button.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return button;
}

function statusButton(label, checked = false, options = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label || '';
  if (options.id) button.id = options.id;
  if (options.className) button.className = options.className;
  if (options.compact) button.dataset.compact = '';
  if (options.ariaLabel) button.setAttribute('aria-label', options.ariaLabel);
  button.disabled = !!options.disabled;
  button.setAttribute('aria-pressed', String(!!checked));
  return initStatusButton(button);
}

document.querySelectorAll('button[data-status]').forEach(initStatusButton);
