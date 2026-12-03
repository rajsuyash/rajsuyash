/* Writing index (search, topic filter, month reveal) and article (TOC, progress).
   Everything here is an enhancement: without it the full list and article render. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  /* ---- index: one reveal per month group, never per row */
  var months = $$('.month');
  if (months.length) {
    if (reduce || !('IntersectionObserver' in window)) months.forEach(function (m) { m.classList.add('is-in'); });
    else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
      }, { rootMargin: '0px 0px -10% 0px' });
      months.forEach(function (m) { io.observe(m); });
    }
  }

  /* ---- index: search titles + topic chips, combined */
  var tools = $('#tools');
  if (tools) {
    tools.hidden = false;
    var q = $('#q'), count = $('#count'), empty = $('#empty');
    var chips = $$('.chip', tools);
    var rows = $$('.row').map(function (li) {
      return { el: li, topic: li.getAttribute('data-topic'), title: li.querySelector('.row__title').textContent.toLowerCase() };
    });
    var total = rows.length, topic = '';
    var apply = function () {
      var words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      var shown = 0;
      rows.forEach(function (r) {
        var ok = (!topic || r.topic === topic) && words.every(function (w) { return r.title.indexOf(w) > -1; });
        r.el.hidden = !ok;
        if (ok) shown++;
      });
      months.forEach(function (m) {
        m.hidden = !m.querySelector('.row:not([hidden])');
        if (!m.hidden) m.classList.add('is-in');
      });
      empty.hidden = shown > 0;
      count.textContent = shown === total ? 'Showing all ' + total + ' posts'
        : 'Showing ' + shown + ' of ' + total + ' posts' + (topic ? ' in ' + topic : '');
    };
    q.addEventListener('input', apply);
    // Rows an agent adds at the NEW-POST-ROWS marker are not in the generated counts: recount.
    chips.forEach(function (c) {
      var t = c.getAttribute('data-topic'), n = $('.chip__n', c);
      if (n) n.textContent = t ? rows.filter(function (r) { return r.topic === t; }).length : total;
    });
    count.textContent = 'Showing all ' + total + ' posts';
    var mc = $('.masthead__count');
    if (mc) mc.textContent = mc.textContent.replace(/^\d+/, String(total));
    chips.forEach(function (c) {
      // in the phone-width scroller, a focused chip comes fully into view
      c.addEventListener('focus', function () { c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }); });
      c.addEventListener('click', function () {
        topic = c.getAttribute('data-topic');
        chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)); });
        apply();
      });
    });
  }

  /* ---- article: reading progress, TOC state */
  var article = $('#article');
  if (!article) return;
  var bar = $('#progress');
  var toc = $('#toc');
  // Safety net for hand-written posts: static markup wins when it is complete, but if the table
  // of contents lists fewer entries than the article has h2s, or a table cell has no data-label,
  // derive them from the article.
  var tocList = $('.post-toc__list');
  var tocHeads = $$('h2', article);
  if (tocList && tocList.querySelectorAll('a').length < tocHeads.length) {
    var used = {};
    tocList.textContent = '';
    tocHeads.forEach(function (h) {
      if (!h.id) {
        var base = h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
        var id = base;
        while (used[id] || document.getElementById(id)) id += '-2';
        h.id = id;
      }
      used[h.id] = true;
      var li = document.createElement('li');
      var link = document.createElement('a');
      link.href = '#' + h.id;
      link.textContent = h.textContent.trim();
      li.appendChild(link);
      tocList.appendChild(li);
    });
  }
  $$('table', article).forEach(function (t) {
    var heads = $$('thead th', t).map(function (th) { return th.textContent.trim(); });
    $$('tbody tr', t).forEach(function (tr) {
      $$('td', tr).forEach(function (td, i) { if (!td.hasAttribute('data-label') && heads[i]) td.setAttribute('data-label', heads[i]); });
    });
  });
  var links = $$('.post-toc__list a');
  var heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var wide = matchMedia('(min-width: 1100px)');
  var syncToc = function () { toc.open = wide.matches; };
  syncToc();
  wide.addEventListener('change', syncToc);
  links.forEach(function (a) { a.addEventListener('click', function () { if (!wide.matches) toc.open = false; }); });

  var active = -1, ticking = false;
  var update = function () {
    ticking = false;
    var r = article.getBoundingClientRect();
    var p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    // active section: the last heading whose top has passed a third of the viewport
    var idx = -1, line = innerHeight * 0.33;
    for (var i = 0; i < heads.length; i++) { if (heads[i].getBoundingClientRect().top <= line) idx = i; }
    if (idx !== active) {
      if (active > -1) { links[active].classList.remove('is-active'); links[active].removeAttribute('aria-current'); }
      if (idx > -1) { links[idx].classList.add('is-active'); links[idx].setAttribute('aria-current', 'location'); }
      active = idx;
    }
  };
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update, { passive: true });
  update();
})();
