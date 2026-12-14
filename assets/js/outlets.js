// Live filtering for /pages/outlets/. Accepts ?q= so the bias chart can link in.
(function () {
  const form = document.getElementById('outlet-form');
  if (!form) return;
  const q = document.getElementById('outlet-q');
  const lean = document.getElementById('outlet-lean');
  const type = document.getElementById('outlet-type');
  const count = document.getElementById('outlet-count');
  const items = Array.from(document.querySelectorAll('.outlet'));

  function apply() {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach(function (el) {
      const match = words.every(function (w) { return el.dataset.search.includes(w); }) &&
        (!lean.value || el.dataset.lean === lean.value) &&
        (!type.value || el.dataset.type === type.value);
      el.hidden = !match;
      if (match) shown++;
    });
    count.textContent = shown ? shown + (shown === 1 ? ' source' : ' sources')
      : 'No sources match. Try a shorter search or clear the filters.';
  }

  q.value = new URLSearchParams(location.search).get('q') || '';
  form.addEventListener('input', apply);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  apply();
})();
