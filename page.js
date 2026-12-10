/* Page-local motion for the profile prototype. Reads scroll state and the
   engine's --sc-p; writes transform, opacity, the hero canvas and the hero's --p/--mx/--my. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var actP = function (el) { return parseFloat(el.style.getPropertyValue('--sc-p')) || 0; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var vh = innerHeight, vw = innerWidth;
  addEventListener('resize', function () { vh = innerHeight; vw = innerWidth; measure(); }, { passive: true });

  /* ---- nav: shrink once the page moves, running head per chapter */
  var nav = $('#nav');
  var folio = $('#folio');
  var chapters = $$('[data-folio]');
  var folioText = null;

  /* ---- hero: a particle sphere with two orbit rings on a fixed full-viewport canvas. .hero is a scroll runway
     (--run viewport heights, see page.css) and .hero__stage stays pinned while t runs 0..1 over it:
       name changes script, chips drift out, text column and grid ease out, the camera flies into the sphere
       (radius grows exponentially, particles and rings scale with it and leave past the screen edges), then the
       sphere's fill blends into the next section's surface. .statement sits under the canvas by then; at t = 1 the
       canvas stops drawing and the pinned stage is hidden. Reduced motion: no runway, the sphere sits at rest and
       scrolls away with the hero. t is the raw scroll position, so reverse scroll plays everything backwards exactly.
     Every window below is a t range [from, to]. */
  var ROLL = [0.02, 0.20];        // name changes Latin -> Devanagari
  var ROLL_OVERLAP = 0.7;         // Latin has left by this fraction of ROLL, Devanagari starts arriving at 1 - this: the two overlap
  var ROLL_LIFT = 1.2;            // the name rolls: each script slides this far (x name font-size) behind the name's clip edge, always full ink
  var CHIP_FADE = [0, 0.18];      // chips fade out...
  var CHIP_DRIFT = [0, 0.24];     // ...while drifting out along their own direction
  var CHIP_DIST = 0.28;           // drift distance, x the scene width
  var TEXT_OUT = { avail: [0.06, 0.20], role: [0.08, 0.24], line: [0.10, 0.26], act: [0.12, 0.28], grid: [0.14, 0.34], name: [0.24, 0.42] }; // ease-out windows
  var TEXT_LIFT = 24;             // px the text rises while it leaves
  var CLEAR = 40, CLEAR_BAND = 140; // text is hidden once the sphere's edge is within CLEAR px of it, and fades over the CLEAR_BAND px before that
  var SHADOW_OUT = [0, 0.15];     // ground shadow
  var CENTRE = [0, 0.7];          // sphere centre eases to the viewport centre
  var GROW = [0.06, 0.86];        // r = r0 * (rEnd / r0) ^ u, u = t across this window: the camera flies in at a constant zoom rate
  var PARTS_OUT = [0.62, 0.84];    // particles and rings, by now far outside the screen, fade
  var BLEND = [0.84, 0.96];       // fill blends to flat cobalt, the practice section's surface (page.css), once the edge is off screen
  var SCATTER = 1.2;              // how much further the shell's particles spread at full flight
  var DOT_GROWTH = 0.55;          // dots grow with the scene scale ^ this, so they stay dots
  var COBALT = [43, 63, 192]; // = .statement background in page.css
  var hero = $('#top');
  var stage = $('#heroStage');
  var scene = $('.hero__scene');
  var chipsEl = $('#orbChips');
  var orb = $('#orb');
  var octx = orb.getContext('2d');
  // Name: the Devanagari ships hidden; only this script un-hides it, so a stale script leaves the Latin name alone.
  var nameEl = $('#name');
  var nmLatin = $('.nm--latin', nameEl), nmDeva = $('.nm--deva', nameEl);
  if (!reduce) nmDeva.hidden = false;
  var ease = function (t) { return t * t * (3 - 2 * t); };
  var win = function (t, w) { return clamp((t - w[0]) / (w[1] - w[0]), 0, 1); };
  var mixc = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  var rgb = function (c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; };
  var TAU = 6.2832, M = 120, F = 5.5, N = 2000;
  var COL = ['rgb(43,63,192)', 'rgb(174,184,242)', 'rgb(251,251,246)', 'rgb(17,19,24)'];
  var seed = 7;
  var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  var pts = [], dust = [];
  (function seedPoints() {
    var i;
    // shell: points spread evenly over a sphere
    for (i = 0; i < N; i++) {
      var y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963, k = rnd();
      pts.push({ x: Math.cos(a) * r, y: y, z: Math.sin(a) * r, s: rnd(), w: rnd(), c: k < 0.5 ? 0 : (k < 0.8 ? 1 : (k < 0.94 ? 2 : 3)) });
    }
    // dust: a few specks drifting further out
    for (i = 0; i < 44; i++) {
      var u = rnd() * 2 - 1, th = rnd() * TAU, rr = Math.sqrt(1 - u * u), d = 1.7 + rnd() * 0.9;
      dust.push({ x: Math.cos(th) * rr * d, y: u * d * 0.8, z: Math.sin(th) * rr * d, s: rnd(), w: 0, c: rnd() < 0.5 ? 0 : 1 });
    }
  })();
  var pbuf = new Float32Array(N * 3), dbuf = new Float32Array(dust.length * 3);
  var orbRings = [
    { r: 1.36, tilt: 0.4, roll: -0.42, sp: 0.55, ph: 0.4, dir: 1, sats: [0], buf: new Float32Array((M + 2) * 3) },
    { r: 1.58, tilt: 0.5, roll: 0.32, sp: -0.38, ph: 2.1, dir: -1, sats: [0, 3.3], buf: new Float32Array((M + 3) * 3) }
  ];
  var oT = 0, oLast = 0, oMx = 0, oMy = 0, oTx = 0, oTy = 0, oPos = '', oHidden = false;
  addEventListener('pointermove', function (e) {
    oTx = (e.clientX / Math.max(1, innerWidth)) * 2 - 1;
    oTy = (e.clientY / Math.max(1, innerHeight)) * 2 - 1;
  }, { passive: true });

  // Text that leaves before the sphere reaches it. Each item hides on its time window AND on distance: whichever is
  // further along wins, so the sphere's edge can never slice a glyph. rects are text boxes in viewport px at rest.
  var fades = [
    { el: $('.hero__avail'), win: TEXT_OUT.avail },
    { el: $('.hero__role'), win: TEXT_OUT.role },
    { el: $('.hero__line'), win: TEXT_OUT.line },
    { el: $('.hero__act'), win: TEXT_OUT.act },
    { el: $('.hero__grid'), win: TEXT_OUT.grid, still: true },
    { el: nameEl, win: TEXT_OUT.name }
  ];
  var measure = function () {
    var sb = stage.getBoundingClientRect();
    fades.forEach(function (f) {
      f.rects = [];
      if (f.still) return; // grid lines: the time window only
      var held = f.el.style.transform; f.el.style.transform = '';
      var rg = document.createRange();
      var nodes = f.el === nameEl ? [nmLatin] : f.el.classList.contains('hero__act') ? Array.prototype.slice.call(f.el.children) : [f.el];
      nodes.forEach(function (n) {
        rg.selectNodeContents(n);
        var r = n === nmLatin ? { left: sb.left + nameEl.offsetLeft + n.offsetLeft, top: nameEl.offsetTop + n.offsetTop, width: n.offsetWidth, height: n.offsetHeight } : (function (b) { return { left: b.left, top: b.top - sb.top, width: b.width, height: b.height }; })(rg.getBoundingClientRect());
        f.rects.push({ l: r.left, t: r.top, r: r.left + r.width, b: r.top + r.height });
      });
      f.el.style.transform = held;
    });
  };
  var nearest = function (rs, x, y) {
    var best = 1e9;
    rs.forEach(function (r) {
      var dx = Math.max(r.l - x, 0, x - r.r), dy = Math.max(r.t - y, 0, y - r.b);
      best = Math.min(best, Math.sqrt(dx * dx + dy * dy));
    });
    return best;
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); });
  measure();

  function project(list, buf, ry, rx, cx, cy, R, t, amp, scatter) {
    var cyy = Math.cos(ry), syy = Math.sin(ry), cxx = Math.cos(rx), sxx = Math.sin(rx);
    var i, q, d, x, y, z, x1, z1, y2, z2, sc, n = list.length;
    for (i = 0; i < n; i++) {
      q = list[i];
      d = 1;
      if (amp) d += amp * (Math.sin(3 * q.x + t * 0.9) * Math.sin(2.3 * q.y - t * 0.7) + 0.6 * Math.sin(4.1 * q.z + t * 1.3));
      if (scatter) d += scatter * (0.3 + q.w * 1.5);
      x = q.x * d; y = q.y * d; z = q.z * d;
      x1 = x * cyy + z * syy; z1 = z * cyy - x * syy;
      y2 = y * cxx - z1 * sxx; z2 = y * sxx + z1 * cxx;
      sc = F / (F - z2);
      buf[i * 3] = cx + x1 * R * sc; buf[i * 3 + 1] = cy - y2 * R * sc; buf[i * 3 + 2] = z2;
    }
  }
  function ringPoints(g, ry, rx, cx, cy, R, t, p) {
    var buf = g.buf, r = g.r * (1 + 0.45 * p);
    var ct = Math.cos(g.tilt + 0.3 * p), st = Math.sin(g.tilt + 0.3 * p), cr = Math.cos(g.roll), sr = Math.sin(g.roll);
    var cyy = Math.cos(ry * g.dir), syy = Math.sin(ry * g.dir), cxx = Math.cos(rx), sxx = Math.sin(rx);
    var i, a, x, y, z, xx, yy, x1, z1, y2, z2, sc, total = M + 1 + g.sats.length;
    for (i = 0; i < total; i++) {
      a = i <= M ? (i / M) * TAU : t * g.sp + g.ph + g.sats[i - M - 1];
      x = Math.cos(a) * r; z = Math.sin(a) * r;
      y = -z * st; z = z * ct;
      xx = x * cr - y * sr; yy = x * sr + y * cr;
      x1 = xx * cyy + z * syy; z1 = z * cyy - xx * syy;
      y2 = yy * cxx - z1 * sxx; z2 = yy * sxx + z1 * cxx;
      sc = F / (F - z2);
      buf[i * 3] = cx + x1 * R * sc; buf[i * 3 + 1] = cy - y2 * R * sc; buf[i * 3 + 2] = z2;
    }
  }
  function strokeRing(buf, front) {
    var i, on = false;
    octx.beginPath();
    for (i = 0; i < M; i++) {
      if ((buf[i * 3 + 2] + buf[i * 3 + 5] >= 0) === front) {
        if (!on) { octx.moveTo(buf[i * 3], buf[i * 3 + 1]); on = true; }
        octx.lineTo(buf[i * 3 + 3], buf[i * 3 + 4]);
      } else { on = false; }
    }
    octx.stroke();
  }
  function sats(g, front, unit, fade) {
    var buf = g.buf, j, i, z, zc;
    for (j = 0; j < g.sats.length; j++) {
      i = (M + 1 + j) * 3; z = buf[i + 2];
      if ((z >= 0) !== front) continue;
      zc = z > 1.5 ? 1.5 : (z < -1.5 ? -1.5 : z);
      octx.globalAlpha = (front ? 1 : 0.55) * fade;
      octx.beginPath();
      octx.arc(buf[i], buf[i + 1], (4.4 + 1.6 * zc) * unit, 0, TAU);
      octx.fillStyle = COL[0]; octx.fill();
      octx.lineWidth = 1.5 * unit; octx.strokeStyle = COL[2]; octx.stroke();
    }
    octx.globalAlpha = 1;
  }
  function dots(buf, list, front, unit, fade) {
    var last = -1, n = list.length, i, z, zc, q;
    for (i = 0; i < n; i++) {
      z = buf[i * 3 + 2];
      if (front ? z < 0 : z >= 0) continue;
      q = list[i];
      zc = z > 1 ? 1 : (z < -1 ? -1 : z);
      if (q.c !== last) { octx.fillStyle = COL[q.c]; last = q.c; }
      octx.globalAlpha = (front ? 0.5 + 0.5 * zc : 0.14 + 0.2 * (1 + zc)) * fade;
      octx.beginPath();
      octx.arc(buf[i * 3], buf[i * 3 + 1], (0.8 + 1.5 * q.s) * (1 + 0.42 * zc) * unit, 0, TAU);
      octx.fill();
    }
    octx.globalAlpha = 1;
  }
  function hideOrb() {
    octx.clearRect(0, 0, orb.width, orb.height);
    orb.style.visibility = 'hidden';
    chipsEl.style.visibility = 'hidden';
    if (!reduce) stage.style.visibility = 'hidden';
    oHidden = true; oPos = '';
  }
  function showOrb() {
    orb.style.visibility = ''; chipsEl.style.visibility = ''; stage.style.visibility = '';
    oHidden = false;
  }
  // inline opacity/transform writes are skipped when the value has not changed
  function put(el, o, ty) {
    var k = o.toFixed(3) + '|' + ty.toFixed(1);
    if (el.__k === k) return;
    el.__k = k;
    el.style.opacity = o.toFixed(3);
    el.style.transform = ty ? 'translateY(' + ty.toFixed(1) + 'px)' : '';
    el.style.pointerEvents = o < 0.1 ? 'none' : '';
    el.style.visibility = o < 0.02 ? 'hidden' : ''; // faded out: leave the tab order too
  }
  function setRoll(t) {
    var tw = ease(win(t, ROLL));
    var out = clamp(tw / ROLL_OVERLAP, 0, 1), inn = clamp((tw - (1 - ROLL_OVERLAP)) / ROLL_OVERLAP, 0, 1);
    var key = out.toFixed(3) + '|' + inn.toFixed(3);
    if (key === nameEl.__roll) return;
    nameEl.__roll = key;
        nmLatin.style.transform = 'translateY(calc(var(--wm-size) * ' + (-ROLL_LIFT * ease(out)).toFixed(4) + '))';
    nmDeva.style.transform = 'translateY(calc(var(--wm-size) * ' + (ROLL_LIFT * (1 - ease(inn))).toFixed(4) + '))';
  }
  function heroFrame(now) {
    var rect = hero.getBoundingClientRect();
    var run = rect.height - stage.offsetHeight;
    var t = reduce || run <= 0 ? 0 : clamp(-rect.top / run, 0, 1);
    if (reduce ? rect.bottom < 0 : t >= 1) { if (!oHidden) hideOrb(); return; } // past the takeover: no per-frame work
    if (oHidden) showOrb();
    var cw = orb.clientWidth, ch = orb.clientHeight;
    if (!cw || !ch) return;
    var dpr = Math.min(devicePixelRatio || 1, 2);
    var W = Math.round(cw * dpr), HH = Math.round(ch * dpr);
    if (orb.width !== W || orb.height !== HH) { orb.width = W; orb.height = HH; }

    var dt = oLast ? Math.min(0.05, Math.max(0, (now - oLast) / 1000)) : 0.016;
    oLast = now;
    if (!reduce) oT += dt;
    var anim = oT;
    oMx += (oTx - oMx) * 0.06;
    oMy += (oTy - oMy) * 0.06;
    var mx = oMx, my = oMy;
    if (!reduce) setRoll(t);

    var sr = scene.getBoundingClientRect();
    var narrow = vw <= 760;
    var R = Math.min(sr.width * (narrow ? 0.3 : 0.25), sr.height * (narrow ? 0.27 : 0.22));
    var crRest = R * 0.58;
    var rcx = sr.left + sr.width * (narrow ? 0.5 : 0.58) + mx * R * 0.07;
    var rcy = sr.top + sr.height * (narrow ? 0.48 : 0.385) + my * R * 0.05;
    var rEnd = Math.sqrt(cw * cw + ch * ch) / 2 * 1.04;
    var ec = ease(win(t, CENTRE));
    var eg = win(t, GROW);                                         // linear in the exponent: a constant zoom rate
    var S = Math.exp(Math.log(rEnd / crRest) * eg);               // scene scale: 1 at rest, rEnd / crRest at full flight
    var cx = rcx + (cw / 2 - rcx) * ec;
    var cy0 = rcy + (ch / 2 - rcy) * ec;
    var cy = cy0 + Math.sin(anim * 0.8) * R * 0.035 * (1 - eg);
    var cr = crRest * S;

    // text, grid and chips follow t, not the draw cadence
    if (!reduce) {
      fades.forEach(function (f) {
        var o = 1 - ease(win(t, f.win));
        if (!f.still && o > 0) {
          // the guard's clearance and band shrink to fit a tight layout (phones), so it never fires at rest
          var gap = nearest(f.rects, rcx, rcy) - crRest;
          var clr = clamp(gap - 24, 8, CLEAR), band = clamp(gap - clr, 24, CLEAR_BAND);
          o = Math.min(o, clamp((nearest(f.rects, cx, cy) - cr - clr) / band, 0, 1));
        }
        put(f.el, o, -TEXT_LIFT * (1 - o));
      });
      chipsEl.style.opacity = (1 - ease(win(t, CHIP_FADE))).toFixed(3);
      chipsEl.style.setProperty('--c', (CHIP_DIST * sr.width * ease(win(t, CHIP_DRIFT))).toFixed(1));
    }
    chipsEl.style.setProperty('--mx', mx.toFixed(4));
    chipsEl.style.setProperty('--my', my.toFixed(4));
    var pos = sr.left.toFixed(1) + '|' + sr.top.toFixed(1) + '|' + sr.width.toFixed(1) + '|' + sr.height.toFixed(1);
    if (pos !== oPos) {
      oPos = pos;
      chipsEl.style.width = sr.width + 'px'; chipsEl.style.height = sr.height + 'px';
      chipsEl.style.transform = 'translate3d(' + sr.left.toFixed(2) + 'px,' + sr.top.toFixed(2) + 'px,0)';
    }

    var fade = reduce ? 1 : 1 - ease(win(t, PARTS_OUT));
    var live = fade > 0.004;
    var Rs = R * S, unit = R / 200 * Math.pow(S, DOT_GROWTH);
    var k;
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.globalAlpha = 1;
    octx.clearRect(0, 0, cw, ch);
    octx.save();
    if (reduce) { octx.beginPath(); octx.rect(sr.left, sr.top, sr.width, sr.height); octx.clip(); } // as v10: clipped to the scene box

    // soft shadow on the ground under the sphere
    var sa = 0.16 * (1 - win(t, SHADOW_OUT));
    if (sa > 0.004) {
      var shr = R * 0.7;
      octx.save();
      octx.translate(cx, cy0 + R * 1.2);
      octx.scale(1, 0.085);
      var sg = octx.createRadialGradient(0, 0, 0, 0, 0, shr);
      sg.addColorStop(0, 'rgba(17,19,24,' + sa.toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(17,19,24,0)');
      octx.fillStyle = sg;
      octx.beginPath(); octx.arc(0, 0, shr, 0, TAU); octx.fill();
      octx.restore();
    }

    // work out where everything sits this frame
    var ry = anim * 0.22 + mx * 0.55 + eg * 2.6, rx = 0.28 + my * 0.3 + eg * 0.45;
    if (live) {
      var amp = 0.085 + 0.05 * Math.sin(anim * 1.7) * Math.sin(anim * 0.53) + 0.05 * eg;
      project(pts, pbuf, ry, rx, cx, cy, Rs, anim, amp, eg * eg * SCATTER);
      project(dust, dbuf, anim * 0.05 + mx * 0.9 + eg * 1.3, rx, cx, cy, Rs, anim, 0, 0);
      for (k = 0; k < orbRings.length; k++) {
        ringPoints(orbRings[k], mx * 0.5 + eg * 1.2 + Math.sin(anim * 0.15 + orbRings[k].ph) * 0.18, my * 0.3 + eg * 0.2, cx, cy, Rs, anim, eg * 2);
      }

      // far half first
      dots(dbuf, dust, false, unit * 0.8, 0.9 * fade);
      octx.lineWidth = 1.1; octx.strokeStyle = COL[0]; octx.globalAlpha = 0.26 * fade;
      for (k = 0; k < orbRings.length; k++) strokeRing(orbRings[k].buf, false);
      octx.globalAlpha = fade;
      for (k = 0; k < orbRings.length; k++) sats(orbRings[k], false, unit, fade);
      dots(pbuf, pts, false, unit, fade);
    }

    // solid core: stays a lit sphere (highlight scales with the radius) until its edge has left the screen, then blends to the cobalt surface
    var b = ease(win(t, BLEND)), goal = COBALT;
    var g = octx.createRadialGradient(cx - cr * 0.38, cy - cr * 0.42, cr * 0.04, cx, cy, cr);
    g.addColorStop(0, rgb(mixc([122, 140, 246], goal, b)));
    g.addColorStop(0.5, rgb(mixc(COBALT, goal, b)));
    g.addColorStop(1, rgb(mixc([27, 40, 146], goal, b)));
    octx.fillStyle = g;
    octx.beginPath(); octx.arc(cx, cy, cr, 0, TAU); octx.fill();

    if (live) {
      // near half on top
      dots(pbuf, pts, true, unit, fade);
      octx.lineWidth = 1.1; octx.strokeStyle = COL[0]; octx.globalAlpha = 0.85 * fade;
      for (k = 0; k < orbRings.length; k++) strokeRing(orbRings[k].buf, true);
      octx.save();
      octx.beginPath(); octx.arc(cx, cy, cr, 0, TAU); octx.clip();
      octx.strokeStyle = COL[2]; octx.globalAlpha = 0.9 * fade;
      for (k = 0; k < orbRings.length; k++) strokeRing(orbRings[k].buf, true);
      octx.restore();
      octx.globalAlpha = fade;
      for (k = 0; k < orbRings.length; k++) sats(orbRings[k], true, unit, fade);
      dots(dbuf, dust, true, unit * 0.8, 0.9 * fade);
    }
    octx.restore();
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

  function frame(now) {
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

    heroFrame(now);

    if (!reduce) {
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
  // Everything above ran: only now switch the page.css runway, pinned stage and cobalt takeover on (they are no-JS-safe by default).
  document.documentElement.classList.add('hero-js');
  measure();
  requestAnimationFrame(frame);
})();
