/* Shared by every page: the mobile menu. Links are static HTML; this only
   opens and closes the panel, manages focus and locks page scroll. */
(function () {
  'use strict';
  var toggle = document.querySelector('.menu-toggle');
  var menu = document.getElementById('site-menu');
  if (!toggle || !menu) return;
  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var closeTimer = null;

  var focusables = function () {
    return [toggle].concat(Array.prototype.slice.call(menu.querySelectorAll('a[href], button:not([disabled])')));
  };

  function open() {
    clearTimeout(closeTimer);
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close menu');
    root.classList.add('menu-open');
    // next frame so the open transition runs from the closed state
    requestAnimationFrame(function () { requestAnimationFrame(function () { menu.classList.add('is-open'); }); });
    var first = menu.querySelector('a[href]');
    if (first) first.focus({ preventScroll: true });
  }

  function close(returnFocus) {
    menu.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    root.classList.remove('menu-open');
    closeTimer = setTimeout(function () { menu.hidden = true; }, reduce ? 0 : 260);
    if (returnFocus) toggle.focus({ preventScroll: true });
  }

  var isOpen = function () { return toggle.getAttribute('aria-expanded') === 'true'; };

  toggle.addEventListener('click', function () { if (isOpen()) close(true); else open(); });

  document.addEventListener('keydown', function (e) {
    if (!isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
    if (e.key !== 'Tab') return;
    // keep focus inside the toggle and the panel while the menu is open
    var f = focusables();
    var i = f.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    else if (i === -1) { e.preventDefault(); f[0].focus(); }
  });

  // following a link (including in-page anchors) closes the panel
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) close(false); });

  // widening past the breakpoint retires the menu
  var wide = matchMedia('(min-width: 1060px)');
  wide.addEventListener('change', function () { if (wide.matches && isOpen()) close(false); });
})();
