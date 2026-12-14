// Progressive disclosure for card grids. Any `.cards-container[data-page-size]`
// paired with a `.load-more-btn` sibling (under a `.cards-with-loadmore` wrapper)
// will hide cards past the page-size and reveal them in batches on click.
(function () {
  const DEFAULT_PAGE_SIZE = 10;

  document.querySelectorAll('.cards-container').forEach(function (container) {
    const cards = Array.from(container.children).filter(function (el) {
      return el.classList.contains('card');
    });

    const pageSize = parseInt(container.dataset.pageSize, 10) || DEFAULT_PAGE_SIZE;
    if (cards.length <= pageSize) return;

    const wrapper = container.closest('.cards-with-loadmore') || container.parentElement;
    const button = wrapper ? wrapper.querySelector('.load-more-btn') : null;
    if (!button) return;

    let shown = pageSize;

    // Round up to whole rows so wide grids don't end with a gap.
    function visibleCount() {
      const cols = getComputedStyle(container).gridTemplateColumns.split(' ').length;
      return Math.min(cards.length, Math.ceil(shown / cols) * cols);
    }

    function apply() {
      const visible = visibleCount();
      cards.forEach(function (card, i) {
        card.classList.toggle('card--hidden', i >= visible);
      });
      const remaining = cards.length - visible;
      if (remaining <= 0) {
        button.style.display = 'none';
      } else {
        button.style.display = '';
        button.textContent = 'Load more (' + remaining + ' remaining)';
      }
    }

    apply();
    window.addEventListener('resize', apply);

    button.addEventListener('click', function () {
      shown = Math.min(cards.length, visibleCount() + pageSize);
      apply();
    });
  });
})();
