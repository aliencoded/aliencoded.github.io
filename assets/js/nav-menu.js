// Header dropdown menus. CSS handles hover; this adds click/tap and Escape.
(function () {
  const groups = Array.from(document.querySelectorAll('.nav-group'));
  if (!groups.length) return;

  function set(group, open) {
    group.classList.toggle('is-open', open);
    group.querySelector('.nav-group__toggle').setAttribute('aria-expanded', String(open));
  }
  function closeAll(except) {
    groups.forEach(function (g) { if (g !== except) set(g, false); });
  }

  groups.forEach(function (group) {
    group.querySelector('.nav-group__toggle').addEventListener('click', function () {
      const open = !group.classList.contains('is-open');
      closeAll(group);
      set(group, open);
    });
    group.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !group.contains(e.relatedTarget)) set(group, false);
    });
  });

  // CSS opens whichever menu the mouse is over, so close one that was opened by a click
  // as soon as the mouse reaches another item in the row.
  document.querySelector('.site-nav').addEventListener('mousemove', function (e) {
    const item = e.target.closest('.nav-group, .nav-single, a.nav-group__toggle');
    if (item) closeAll(item);
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.nav-group')) closeAll();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    const open = groups.find(function (g) { return g.classList.contains('is-open'); });
    if (open) {
      set(open, false);
      open.querySelector('.nav-group__toggle').focus();
    }
  });
})();
