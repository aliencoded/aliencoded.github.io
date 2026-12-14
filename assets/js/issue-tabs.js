// Shows one issue at a time on /pages/bias-by-issue/ and /pages/hot-issues/. Without JavaScript every issue is shown.
(function () {
  const bar = document.querySelector('.issue-tabs');
  const views = Array.from(document.querySelectorAll('[data-issue-view]'));
  if (!bar || views.length < 2) return;
  const buttons = Array.from(bar.querySelectorAll('button'));

  function show(id) {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.issue === id)); });
    views.forEach(function (v) { v.hidden = v.dataset.issueView !== id; });
  }
  function fromHash() {
    const id = location.hash.slice(1);
    if (views.some(function (v) { return v.dataset.issueView === id; })) show(id);
  }

  bar.hidden = false;
  bar.addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b) return;
    show(b.dataset.issue);
    history.replaceState(null, '', '#' + b.dataset.issue);
  });
  show(views[0].dataset.issueView);
  fromHash();
  window.addEventListener('hashchange', fromHash);
})();
