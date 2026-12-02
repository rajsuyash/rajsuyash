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

/* FAQ: the topic bar marks the section you are reading. */
(function () {
  'use strict';
  var links = Array.prototype.slice.call(document.querySelectorAll('.faq-nav-link'));
  if (!links.length) return;
  var targets = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  // in the phone-width scroller a focused topic comes fully into view
  links.forEach(function (a) { a.addEventListener('focus', function () { a.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }); }); });
  var current = -1;
  var update = function () {
    var idx = -1, line = innerHeight * 0.3;
    targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top <= line) idx = i; });
    if (idx === current) return;
    if (current > -1) { links[current].classList.remove('is-current'); links[current].removeAttribute('aria-current'); }
    if (idx > -1) { links[idx].classList.add('is-current'); links[idx].setAttribute('aria-current', 'location'); }
    current = idx;
  };
  addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
  update();
})();
