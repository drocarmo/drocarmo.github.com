// As each work frame scrolls into view, the picture inside it slides up lightly with a little
// wiggle before it settles, and the text under it rises in line by line (styles in
// css/sass/_work.scss). Without this script, or with reduced motion, they simply show.
(() => {
  const assets = document.querySelectorAll('.work-item__asset, .work-item__info');
  if (!assets.length || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  document.documentElement.classList.add('work-reveal');

  const seen = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      seen.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });

  assets.forEach(asset => seen.observe(asset));
})();
