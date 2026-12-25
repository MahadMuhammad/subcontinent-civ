// The two big files the first map frame is drawn from, asked for while the page is still being read. A first visit
// does without: its opening film needs the line first (src/main.ts), and the map comes behind it.
(function () {
  var seen = false, q = location.search, page = document.documentElement.dataset;
  if (page.asked) return; // this file came late: the app has asked for them itself, and asking again would fetch them twice
  try { seen = !!(localStorage.getItem('scc.onboarded.v1') || localStorage.getItem('scc.intro.seen.v1')); } catch (e) { /* blocked */ }
  // an address that names something on the map (src/ui/arrival.ts); a mark some other site added is not one
  var named = /[?&](city|place|advisor|explorer|panel|district|hex|polity|pedia|era|compare|tour|been|clue|view|lens)=/.test(q);
  if (/[?&]intro=/.test(q) || !(seen || named || page.city || page.invite)) return;
  ['hexes', 'cities'].forEach(function (n) {
    var l = document.createElement('link');
    l.rel = 'preload'; l.as = 'fetch'; l.crossOrigin = 'anonymous'; l.href = 'data/' + n + '.json';
    document.head.appendChild(l);
  });
})();
