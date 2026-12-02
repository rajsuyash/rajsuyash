/* Working-hours band: each city's 09:00-18:00 window placed on Paris time, the
   overlap with Paris highlighted, live local clocks and a "now" line. */
(function () {
  'use strict';
  var band = document.getElementById('hours');
  if (!band || typeof Intl === 'undefined') return;
  var HOME = 'Europe/Paris', DAY = 1440, START = 9 * 60, END = 18 * 60;
  var rows = Array.prototype.slice.call(band.querySelectorAll('.hours__row'));
  var nowLine = document.getElementById('hoursNow');
  var caption = document.getElementById('hoursCaption');

  // minutes east of UTC for a zone at a given instant
  function zoneOffset(zone, date) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date)
      .forEach(function (x) { p[x.type] = x.value; });
    var asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
  }
  function hm(m) { m = ((m % DAY) + DAY) % DAY; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  // a 09:00-18:00 window starting at Paris minute `a`, split where it wraps midnight
  function segments(a) {
    var s = ((a % DAY) + DAY) % DAY, e = s + (END - START);
    return e <= DAY ? [[s, e]] : [[s, DAY], [0, e - DAY]];
  }
  function intersect(segs) {
    var out = [];
    segs.forEach(function (sg) { var s = Math.max(sg[0], START), e = Math.min(sg[1], END); if (e > s) out.push([s, e]); });
    return out;
  }
  function bar(track, sg, cls) {
    var el = document.createElement('span');
    el.className = 'hours__bar' + (cls || '');
    el.style.left = (sg[0] / DAY * 100).toFixed(3) + '%';
    el.style.width = ((sg[1] - sg[0]) / DAY * 100).toFixed(3) + '%';
    track.appendChild(el);
  }

  var builtFor = null;
  function render() {
    var now = new Date();
    var home = zoneOffset(HOME, now);
    var key = rows.map(function (r) { return zoneOffset(r.getAttribute('data-zone'), now) - home; }).join(',');
    var spans = [];
    if (key !== builtFor) {
      builtFor = key;
      rows.forEach(function (r) {
        var rel = zoneOffset(r.getAttribute('data-zone'), now) - home;   // city minus Paris, minutes
        r.setAttribute('data-offset', String(rel));
        var track = r.querySelector('.hours__track');
        track.textContent = '';
        var segs = segments(START - rel);
        segs.forEach(function (sg) { bar(track, sg); });
        if (rel !== 0) {
          var ov = intersect(segs);
          ov.forEach(function (sg) { bar(track, sg, ' hours__bar--overlap'); });
          spans.push({ city: r.querySelector('.hours__name').textContent, ov: ov });
        }
      });
      // caption states only what the computed spans show
      var parts = spans.filter(function (x) { return x.ov.length; }).sort(function (x, y) { return x.ov[0][0] - y.ov[0][0]; })
        .map(function (x) { return '<b>' + x.city + '</b> from ' + hm(x.ov[0][0]) + ' to ' + hm(x.ov[0][1]); });
      caption.innerHTML = 'Based in Paris. Working hours overlap with ' + parts.join(' and with ') +
        ', Paris time. Bars show each city’s 09:00 to 18:00.';
    }
    rows.forEach(function (r) {
      var c = r.querySelector('[data-clock]');
      var t = new Intl.DateTimeFormat('en-GB', { timeZone: r.getAttribute('data-zone'), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
      if (c.textContent !== t) { c.textContent = t; c.setAttribute('datetime', t); }
    });
    var pm = (now.getUTCHours() * 60 + now.getUTCMinutes() + home + DAY) % DAY;
    nowLine.style.setProperty('--now', (pm / DAY).toFixed(4));
  }
  render();
  setInterval(render, 15000);
})();
