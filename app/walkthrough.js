/* ---------- THE FIRST-RUN WALKTHROUGH ----------
   The two guided tours - basic and advanced - their slides, and the five controls that move
   through them.

   IT REACHES NOTHING IN THE SHELL AND NOTHING REACHES IT. The dollar from dom, save and state from
   the store, and that is the entire list in both directions. The third module in this restructure
   to come out at zero, after app/mapdraw.js and app/appearance.js, and the only one to be
   unreached as well as unreaching.

   IT COULD HAVE MOVED ON DAY ONE. Forty-one lines, self-contained, touching nothing - it was
   simply never the biggest thing in the file, and the order this restructure took was largest
   ratio first. Worth recording as the counter-example: not everything that stayed until the end
   was entangled. Some of it was just quiet.

   wtIdx TRAVELS ON wtSlides' OWN LINE - `let wtSlides = null, wtIdx = 0;` - which is why it is
   not named separately here. Two names, one declaration; the extractor takes the line. */
'use strict';

/* ---------- IDEA-60: the walkthrough ----------
   A replicated slide series, nothing interactive, exactly as specified. Basic covers the
   three things a first-timer needs; Advanced tours what the app grew into. Replayable from
   Settings; the seen-flag stops it reappearing; a restored backup with entries never
   triggers it, because the trigger requires an empty log. */
const WALKTHROUGH = {
  basic: [
    ['Record a spot', 'The ring around a group shows where new markers go. In your first group, Site, tap the body to record a spot and its time. Change sides with Front and Back. Drag to pan or pinch to zoom.'],
    ['Find and edit', 'Tap the Ladder handle to open your list, then tap a marker row to locate it. On the map, hold a marker for more actions or tap a series marker to change its time. Use Undo to reverse a recent change.'],
    ['Set a reminder', 'Open Settings → Groups, choose a group and select Add schedule. Check upcoming times in Settings → Reminders. The Android and iPhone apps can send phone alerts after you enable them. The browser shows reminders while Jabbity is open.'],
    ['Keep a copy', 'Your log stays on this device. Use Settings → Data → Back up to a file before changing phones, moving from the browser to the app or removing Jabbity. Keep the file private.']
  ],
  advanced: [
    ['Choose a group type', 'Use a Series to record spots, a Circuit to rotate between sites, or a Countdown to track a set number of uses. In a Tally, tap an empty spot to set up an amount. Tap that marker to count it.'],
    ['Change the map', 'Swipe the group row to see more groups. Tap one to make it active or hold it to open its menu. Hiding a group on the map also hides it in the Ladder. Your saved records stay in History.'],
    ['Find records', 'Search and filters are shared between the Ladder and History. Swipe the Ladder toolbar sideways for the heat map, measuring tools and replay. In History, select markers to move, archive or delete them.'],
    ['Reports and backups', 'Open Reports to review activity and export a spreadsheet, picture or HTML report. To transfer the log itself, make a JSON backup from Settings → Data.'],
    ['Your preferences', 'Settings → Comfort has larger controls, one-handed shortcuts and animation options. Settings → Privacy has a passcode and a cover that hides Jabbity when you switch apps.']
  ]
};

let wtSlides = null, wtIdx = 0;

function openWalkthrough(kind) {
  wtSlides = WALKTHROUGH[kind] || WALKTHROUGH.basic;
  wtIdx = 0;
  renderWalkthrough();
  $('wt-overlay').hidden = false;
}

function closeWalkthrough() {
  $('wt-overlay').hidden = true;
  wtSlides = null;
  if (!state.settings.walkthroughSeen) { state.settings.walkthroughSeen = true; save(); }
}

function renderWalkthrough() {
  const [title, body] = wtSlides[wtIdx];
  $('wt-title').textContent = title;
  $('wt-body').textContent = body;
  $('wt-back').disabled = wtIdx === 0;
  $('wt-next').textContent = wtIdx === wtSlides.length - 1 ? 'Done' : 'Next';
  const dots = $('wt-dots');
  dots.textContent = '';
  wtSlides.forEach((_, i) => {
    const d = document.createElement('span');
    d.className = 'wt-dot' + (i === wtIdx ? ' on' : '');
    dots.appendChild(d);
  });
}

$('wt-next').addEventListener('click', () => {
  if (wtIdx >= wtSlides.length - 1) { closeWalkthrough(); return; }
  wtIdx++; renderWalkthrough();
});

$('wt-back').addEventListener('click', () => { if (wtIdx > 0) { wtIdx--; renderWalkthrough(); } });

$('wt-skip').addEventListener('click', closeWalkthrough);

$('wt-basic').addEventListener('click', () => openWalkthrough('basic'));

$('wt-advanced').addEventListener('click', () => openWalkthrough('advanced'));
