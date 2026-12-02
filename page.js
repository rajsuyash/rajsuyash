/* Page-local motion for the profile prototype (v2). Reads scroll state and the
   engine's --sc-p; writes only transform, opacity and clip-path. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var smooth = function (t) { return t * t * (3 - 2 * t); };
  var actP = function (el) { return parseFloat(el.style.getPropertyValue('--sc-p')) || 0; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var vh = innerHeight, vw = innerWidth;
  addEventListener('resize', function () { vh = innerHeight; vw = innerWidth; }, { passive: true });

  /* ---- nav: shrink once the page moves, running head per chapter */
  var nav = $('#nav');
  var folio = $('#folio');
  var chapters = $$('[data-folio]');
  var folioText = null;

  /* ---- hero: the name rolls word by word into Devanagari; a white copy
     shows wherever the name crosses the cobalt arch */
  var hero = $('#top');
  var nameEl = $('#name');
  var knock = $('#nameKnock');
  Array.prototype.forEach.call(nameEl.children, function (c) { knock.appendChild(c.cloneNode(true)); });
  // The Devanagari ships hidden. Only this script un-hides it, so a late or
  // stale script leaves the Latin name alone at rest.
  if (!reduce) $$('.roll__deva', hero).forEach(function (d) { d.hidden = false; });
  var rolls = [$$('.roll__in', nameEl), $$('.roll__in', knock)];
  var arch = $('.arch');
  var lastRoll = '';
  var lastKnock = '';

  /* ---- voice signature inside the arch */
  var sigLayers = $$('.sig__layer').map(function (g) { return { el: g, depth: parseFloat(g.getAttribute('data-depth')) || 1 }; });
  var sigBars = $$('.sig__bar');
  var lean = { x: 0, y: 0, tx: 0, ty: 0 };
  if (finePointer && !reduce) {
    addEventListener('pointermove', function (e) {
      var r = arch.getBoundingClientRect();
      lean.tx = clamp((e.clientX - (r.left + r.width / 2)) / r.width, -1, 1);
      lean.ty = clamp((e.clientY - (r.top + r.height / 2)) / r.height, -1, 1);
    }, { passive: true });
  }

  /* ---- statement: one span per word, whitespace kept as text nodes */
  var statement = $('#statement');
  var stmtStage = statement.parentNode;
  var stmtAct = statement.closest('[data-sc-act]');
  var words = [];
  (function split() {
    var frag = document.createDocumentFragment();
    Array.prototype.forEach.call(statement.childNodes, function (node) {
      var brand = node.nodeType === 1 && node.hasAttribute('data-brand');
      node.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var s = document.createElement('span');
        s.className = brand ? 'w w--brand' : 'w';
        s.textContent = part;
        frag.appendChild(s);
        words.push(s);
      });
    });
    statement.textContent = '';
    statement.appendChild(frag);
  })();
  var lastInked = -1;

  /* ---- work stack */
  var panels = $$('.panel');
  var rings = $$('.rings .ring');
  var core = $('.rings__core');

  /* ---- varnamala grid for the AiSewak plate */
  var varna = 'अ आ इ ई उ ऊ ए ऐ ओ औ क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण त थ द ध न प फ ब भ म य'.split(' ');
  var grid = $('#varna');
  var cells = varna.map(function (ch) {
    var s = document.createElement('span');
    s.textContent = ch;
    var lit = document.createElement('i');
    lit.textContent = ch;
    s.appendChild(lit);
    grid.appendChild(s);
    return lit;
  });

  /* ---- approach rail */
  var rail = $('#rail');
  var panAct = rail.closest('[data-sc-act]');
  var railItems = Array.prototype.slice.call(rail.children).slice(1);
  var steps = $$('.step', rail);
  var trackFill = $('#trackFill');
  var trackLabels = $$('#trackLabels li');

  /* ---- keyboard: a focused control must be visible. Keyboard only: a mouse
     press focuses links too, and scrolling then would steal the click. */
  addEventListener('focusin', function (e) {
    var t = e.target;
    var reveal = t.closest && t.closest('[data-sc-in]');
    if (reveal) reveal.classList.add('sc-in');
    if (!t.matches || !t.matches(':focus-visible')) return;
    var panel = t.closest('.panel');
    if (panel) {
      var stack = panel.parentElement;
      var idx = panels.indexOf(panel);
      var step = panels[0].offsetHeight + parseFloat(getComputedStyle(panels[0]).marginBottom);
      var stick = parseFloat(getComputedStyle(panel).top);
      var natural = stack.getBoundingClientRect().top + scrollY + idx * step;
      scrollTo({ top: Math.round(natural - stick), behavior: 'instant' });
      return;
    }
    if (!rail.contains(t) || reduce) return;
    var item = t;
    while (item.parentElement !== rail) item = item.parentElement;
    var travel = rail.scrollWidth - vw;
    var want = clamp((item.offsetLeft + item.offsetWidth / 2 - vw / 2) / Math.max(1, travel), 0, 1);
    var top = panAct.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.round(top + want * (panAct.offsetHeight - vh)), behavior: 'instant' });
  });

  /* ---- playbook form: same endpoint and payload as the live site's script.js,
     plus an error state when the response is not ok */
  var form = $('#leadmagnetForm');
  var status = $('#playbookStatus');
  var validEmail = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); };
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = form.querySelector('.leadmagnet-input');
    var btn = form.querySelector('button[type="submit"]');
    var email = input.value.trim();
    status.classList.remove('is-error', 'is-ok');
    if (!validEmail(email)) {
      status.textContent = 'That email address does not look right.';
      status.classList.add('is-error');
      input.focus();
      return;
    }
    var label = btn.textContent;
    btn.textContent = 'Sending...';
    btn.disabled = true;
    fetch('/subscribe.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, source: 'leadmagnet', timestamp: new Date().toISOString() })
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      form.querySelector('.composer').hidden = true;
      status.textContent = 'Playbook sent. Check your inbox.';
      status.classList.add('is-ok');
    }).catch(function () {
      btn.textContent = label;
      btn.disabled = false;
      status.textContent = 'That did not go through. Try again, or email grow@rajsuyash.com.';
      status.classList.add('is-error');
    });
  });

  function frame() {
    var y = scrollY;

    nav.classList.toggle('is-scrolled', y > 24);
    var current = '';
    for (var c = 0; c < chapters.length; c++) {
      var r = chapters[c].getBoundingClientRect();
      if (r.top <= vh * 0.35 && r.bottom > vh * 0.35) current = chapters[c].getAttribute('data-folio');
    }
    if (current !== folioText) {
      folioText = current;
      if (current) folio.textContent = current;
      folio.classList.toggle('is-on', !!current);
    }

    // statement: faint at p=0, fully inked by p ~0.88, so the act inks and moves on
    var p = actP(stmtAct);
    var k = clamp((p - 0.02) / 0.86, 0, 1) * (words.length + 3);
    var inked = 0;
    for (var i = 0; i < words.length; i++) {
      var t = reduce ? 1 : clamp((k - i) / 3, 0, 1);
      if (t >= 1) inked++;
      var o = (0.17 + 0.83 * t).toFixed(3);
      if (words[i].__o !== o) { words[i].style.opacity = o; words[i].__o = o; }
    }
    if (inked !== lastInked) { stmtStage.setAttribute('data-sc-verify-state', String(inked)); lastInked = inked; }

    // knockout: the white copy is clipped to the arch's rectangle
    var nr = nameEl.getBoundingClientRect(), ar = arch.getBoundingClientRect();
    var kc = 'inset(' + Math.max(0, ar.top - nr.top).toFixed(0) + 'px ' + (nr.right - ar.right).toFixed(0) + 'px ' +
      (nr.bottom - ar.bottom).toFixed(0) + 'px ' + (ar.left - nr.left).toFixed(0) + 'px)';
    if (kc !== lastKnock) { knock.style.clipPath = kc; lastKnock = kc; }

    if (!reduce) {
      // name roll: both words change script together, so no frame mixes the two.
      var hp = actP(hero);
      var s = clamp((hp - 0.53) / 0.27, 0, 1);
      var tw = smooth(clamp(s / 0.45, 0, 1));
      var phone = vw < 900;
      var key = tw.toFixed(3) + (phone ? 'p' : 'd');
      if (key !== lastRoll) {
        lastRoll = key;
        rolls.forEach(function (set) {
          set.forEach(function (inr) {
            var lat = inr.children[0], dev = inr.children[1];
            // strict sequence: Latin is fully gone before Devanagari starts, so the
            // two scripts are never partly visible together. Desktop adds a short rise.
            var out = clamp(tw * 2, 0, 1), inn = clamp(tw * 2 - 1, 0, 1);
            var lift = phone ? 0 : 38;
            lat.style.transform = 'translateY(' + (-lift * out).toFixed(2) + '%)';
            lat.style.opacity = (1 - out).toFixed(3);
            dev.style.transform = 'translateY(' + (lift * (1 - inn)).toFixed(2) + '%)';
            dev.style.opacity = inn.toFixed(3);
          });
        });
      }

      // voice signature: layers drift at their own depth, bars breathe with scroll
      lean.x += (lean.tx - lean.x) * 0.08;
      lean.y += (lean.ty - lean.y) * 0.08;
      for (var l = 0; l < sigLayers.length; l++) {
        var L = sigLayers[l];
        L.el.style.transform = 'translate(' + (L.depth * lean.x * 7).toFixed(2) + 'px,' +
          (L.depth * (lean.y * 6 - (hp - 0.5) * 70)).toFixed(2) + 'px)';
      }
      var ph = hp * 9;
      for (var b = 0; b < sigBars.length; b++) {
        var sc = 0.84 + 0.16 * Math.sin(b * 0.7 + ph);
        sigBars[b].style.transform = 'scaleY(' + sc.toFixed(3) + ')';
      }

      // panels: the one underneath recedes as the next one covers it
      for (var j = 0; j < panels.length; j++) {
        var inner = panels[j].firstElementChild;
        var shade = inner.querySelector('.panel__shade');
        var cover = 0;
        if (j < panels.length - 1) {
          var nextTop = panels[j + 1].getBoundingClientRect().top;
          var stickTop = panels[j].getBoundingClientRect().top;
          cover = clamp((vh - nextTop) / Math.max(1, vh - stickTop), 0, 1);
        }
        var tf = 'translateY(' + (-14 * cover).toFixed(1) + 'px) scale(' + (1 - 0.06 * cover).toFixed(4) + ')';
        if (inner.__tf !== tf) { inner.style.transform = tf; inner.__tf = tf; shade.style.opacity = (0.42 * cover).toFixed(3); }
      }

      // voice plate: rings turn and the core pulses with scroll
      var vr = panels[0].getBoundingClientRect();
      var vph = (vh - vr.top) / vh * 3.2;
      for (var g = 0; g < rings.length; g++) {
        rings[g].style.transform = 'rotate(' + ((g % 2 ? -1 : 1) * vph * (6 + g * 2)).toFixed(2) + 'deg) scale(' + (1 + 0.03 * Math.sin(vph * 1.4 - g * 0.5)).toFixed(4) + ')';
      }
      core.style.transform = 'scale(' + (1 + 0.5 * Math.abs(Math.sin(vph * 1.4))).toFixed(3) + ')';

      // letter plate: a reading head moves through the varnamala
      var sr = panels[1].getBoundingClientRect();
      var head = clamp((vh - sr.top) / (vh * 1.1), 0, 1) * (cells.length + 6) - 3;
      for (var q = 0; q < cells.length; q++) {
        var d = Math.abs(q - head);
        var lo = d < 3 ? (1 - d / 3).toFixed(3) : '0';
        if (cells[q].__o !== lo) { cells[q].style.opacity = lo; cells[q].__o = lo; }
      }

      // rail: contents settle as items arrive; the rule stays level
      for (var m = 0; m < railItems.length; m++) {
        var rl = railItems[m].getBoundingClientRect().left;
        var st = clamp((vw - rl) / (vw * 0.4), 0, 1);
        var rt = 'translateY(' + ((1 - st) * 26).toFixed(1) + 'px)';
        if (railItems[m].__t !== rt) {
          for (var ch = 0; ch < railItems[m].children.length; ch++) {
            railItems[m].children[ch].style.transform = rt;
            railItems[m].children[ch].style.opacity = (0.55 + 0.45 * st).toFixed(3);
          }
          railItems[m].__t = rt;
        }
      }
    }

    // progress index: fill follows the pan, a step lights once it reaches mid-screen
    var pp = actP(panAct);
    trackFill.style.transform = 'scaleX(' + (reduce ? 1 : pp).toFixed(4) + ')';
    for (var n = 0; n < steps.length; n++) {
      var on = reduce || steps[n].getBoundingClientRect().left < vw * 0.62;
      steps[n].classList.toggle('is-on', on);
      trackLabels[n].classList.toggle('is-on', on);
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
