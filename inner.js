/* Inner pages: one fade per section as it arrives. Enhancement only; without
   this script every section is simply visible. */
(function () {
  'use strict';
  var sections = Array.prototype.slice.call(document.querySelectorAll('.section-problems'));
  if (!sections.length || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('js');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sections.forEach(function (s) { s.classList.add('is-in'); }); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  sections.forEach(function (s) { io.observe(s); });
  // keyboard focus never lands on a fading section: it shows at once
  addEventListener('focusin', function (e) {
    var s = e.target.closest && e.target.closest('.section-problems');
    if (s && !s.classList.contains('is-in')) { s.querySelector('.problems-layout').style.transition = 'none'; s.classList.add('is-in'); }
  });
  // a section already in view at load (or reached by an anchor) shows at once
  addEventListener('load', function () {
    sections.forEach(function (s) { if (s.getBoundingClientRect().top < innerHeight) s.classList.add('is-in'); });
  });
})();
