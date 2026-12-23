/* Snow Day — bracket party game. TV = host, phones = controllers. */
'use strict';
var VER = '1';
var $ = function (s) { return document.querySelector(s); };
var app = $('#app');
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function rnd(a) { return a[Math.random() * a.length | 0]; }
function nk() { return Math.random().toString(36).slice(2, 8); }
function cleanName(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 18); }
function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z]/g, ''); }
var LOCAL = /[?&]local=1/.test(location.search);

/* pick n items from a bank, avoiding repeats until the bank runs out */
var usedQ = {};
try { usedQ = JSON.parse(localStorage.getItem('snowday-used') || '{}') || {}; } catch (e) {}
function pick(tag, list, n) {
  var u = usedQ[tag] || (usedQ[tag] = []);
  var key = function (x) { return Array.isArray(x) ? x[0] : (x && x.q) || x; };
  var pool = list.filter(function (x) { return u.indexOf(key(x)) < 0; });
  if (pool.length < n) { u.length = 0; pool = list.slice(); }
  var out = shuffle(pool).slice(0, n);
  out.forEach(function (x) { u.push(key(x)); });
  try { localStorage.setItem('snowday-used', JSON.stringify(usedQ)); } catch (e) {}
  return out;
}

/* ================= state ================= */
var S = { view: 'lobby', players: [], rounds: [], m: null, champ: null, lastGames: [], outCount: 0, wheelRot: 0, timer: null, count: 0,
  cfg: { elim: 2, quick: false, teams: false }, seen: {} };   /* cfg = the host's toggles in the lobby */
function LIVES() { return S.cfg.elim === 1 ? 1 : 2; }
var code = '', isPhone = false;
function P(n) { for (var i = 0; i < S.players.length; i++) if (S.players[i].n === n) return S.players[i]; return null; }
function newP(n) { return { n: n, losses: 0, byes: 0, wins: 0, out: false, outAt: 0 }; }
var GIFT_WINS = 2;   /* a player earns one gift on reaching this many match wins (byes don't count) */
function giftWon(m) { var p = m && m.winner ? P(m.winner) : null; return !!p && p.wins === GIFT_WINS; }   /* exactly equal, so it only happens once per player */
function side(m, n) { return !m || !n ? null : n === m.a ? 'a' : n === m.b ? 'b' : null; }
function other(m, n) { return n === m.a ? m.b : m.a; }
function G(m) { return GAME[m.game]; }

/* timers: one countdown at a time, ticks every second */
function setTimer(sec, fn) { S.timer = { left: sec, end: fn }; }
function clearTimer() { S.timer = null; }
setInterval(function () {
  if (isPhone) return;
  var m = S.m, dirty = false;
  if (S.view === 'game' && m && m.g && G(m).tick) { G(m).tick(m); dirty = true; }
  if (S.timer) {
    S.timer.left--;
    if (S.timer.left <= 0) { var t = S.timer; S.timer = null; t.end(); dirty = true; }
  }
  if (S.view === 'count') dirty = true;
  if (dirty) render(); else { fillTimers(); push(); }
}, 1000);
function fillTimers() {
  var v = isPhone ? (hostSt && hostSt.left) : (S.timer ? S.timer.left : null);
  var els = document.querySelectorAll('[data-timer]');
  for (var i = 0; i < els.length; i++) { els[i].textContent = v == null ? '' : v; els[i].classList.toggle('low', v != null && v <= 5); }
}

/* ================= bracket ================= */
function met(a, b) {
  return S.rounds.some(function (r) { return r.ms.some(function (m) { return (m.a === a && m.b === b) || (m.a === b && m.b === a); }); });
}
function pairUp(list, br, r) {
  if (!list.length) return;
  var best = null, bs = 1e9;
  for (var t = 0; t < 40 && bs > 0; t++) {
    var o = shuffle(list), byeP = null;
    if (o.length % 2) {
      var minB = Math.min.apply(null, o.map(function (p) { return p.byes; }));
      byeP = rnd(o.filter(function (p) { return p.byes === minB; }));
      o.splice(o.indexOf(byeP), 1);
    }
    var sc = 0;
    for (var i = 0; i < o.length; i += 2) if (met(o[i].n, o[i + 1].n)) sc++;
    if (sc < bs) { bs = sc; best = { o: o, bye: byeP }; }
  }
  for (var j = 0; j < best.o.length; j += 2) r.ms.push(mkMatch(best.o[j].n, best.o[j + 1].n, br));
  if (best.bye) { best.bye.byes++; var bm = mkMatch(best.bye.n, null, br); bm.bye = true; bm.winner = best.bye.n; r.ms.push(bm); }
}
function mkMatch(a, b, br) { return { id: nk(), a: a, b: b, br: br, winner: null, loser: null, game: null }; }
function newRound() {
  var act = S.players.filter(function (p) { return !p.out; });
  var W = act.filter(function (p) { return p.losses === 0; }), L = act.filter(function (p) { return p.losses === 1; });
  if (act.length <= 1) { S.champ = act[0] ? act[0].n : null; S.view = 'champion'; return false; }
  var r = { n: S.rounds.length + 1, ms: [] };
  if (LIVES() === 1) {   /* single elimination: one bracket, last two play the final */
    if (act.length === 2) r.ms.push(mkMatch(act[0].n, act[1].n, 'F')); else pairUp(act, 'W', r);
  } else if (W.length === 1 && L.length === 1) r.ms.push(mkMatch(W[0].n, L[0].n, 'F'));
  else if (W.length === 0 && L.length === 2) r.ms.push(mkMatch(L[0].n, L[1].n, 'F2'));
  else { pairUp(W, 'W', r); pairUp(L, 'L', r); }
  S.rounds.push(r);
  return true;
}
function curRound() { return S.rounds[S.rounds.length - 1]; }
function pending() { var r = curRound(); if (!r) return null; for (var i = 0; i < r.ms.length; i++) if (!r.ms[i].winner) return r.ms[i]; return null; }
function brName(br) { if (LIVES() === 1 && br === 'W') return 'Knockout round'; return { W: 'Winners bracket', L: 'Last Chance bracket', F: 'Grand Final', F2: 'Grand Final — Rematch!' }[br]; }
function stakes(m) {
  if (LIVES() === 1) return m.br === 'F' ? 'Winner takes the title' : 'Loser is out of the tournament';
  if (m.br === 'W') return 'Loser drops to the Last Chance bracket';
  if (m.br === 'L') return 'Loser is out of the tournament';
  if (m.br === 'F') return P(m.a).losses === 0 ? m.b + ' must win twice to take the title' : 'Winner takes the title';
  return 'Winner takes it all';
}
function lives(n) { var p = P(n), mx = LIVES(); var l = p ? Math.max(0, mx - p.losses) : 0; return '<span class="lives" title="' + l + ' lives">' + (l > 0 ? '❄' : '<i>❄</i>') + (mx > 1 ? (l > 1 ? '❄' : '<i>❄</i>') : '') + '</span>'; }

function startTournament() {
  if (S.players.length < 2) return;
  S.players.forEach(function (p) { p.losses = 0; p.byes = 0; p.wins = 0; p.out = false; p.outAt = 0; });
  S.rounds = []; S.m = null; S.champ = null; S.outCount = 0; S.lastGames = []; S.seen = {};
  newRound(); S.view = 'bracket'; render();
}
function playNext() {
  var m = pending();
  if (!m) { if (!newRound()) { render(); return; } S.view = 'bracket'; render(); return; }
  S.m = m; m.ready = {}; m.game = null; m.g = null; S.refArm = null; S.view = 'vs'; render();
}
function finish(w) {
  var m = S.m; if (!m || m.winner || (w !== m.a && w !== m.b)) return;
  clearTimer();
  var l = other(m, w), L = P(l);
  m.winner = w; m.loser = l;
  L.losses++; if (L.losses >= LIVES()) { L.out = true; L.outAt = ++S.outCount; }
  P(w).wins++;
  S.view = 'result'; render();
}
function toBracket() {
  S.m = null; clearTimer();
  if (!pending()) { if (!newRound()) { render(); return; } }
  S.view = 'bracket'; render();
}

/* ================= wheel ================= */
function spin() {
  var m = S.m; if (!m || S.view !== 'vs') return;
  var recent = S.lastGames.slice(-2);
  var opts = GAMES.filter(function (g) { return recent.indexOf(g.key) < 0; });
  var g = (window.FORCE_GAME && GAME[window.FORCE_GAME]) || rnd(opts), i = GAMES.indexOf(g), seg = 360 / GAMES.length;
  var c = i * seg + seg / 2 + (Math.random() - .5) * seg * .7;
  var prev = S.wheelRot, delta = ((-c - prev) % 360 + 360) % 360;
  S.wheelFrom = prev; S.wheelRot = prev + 360 * 5 + delta;
  m.game = g.key; S.lastGames.push(g.key);
  S.view = 'wheel'; render();
  setTimeout(function () {
    var r = $('#wres'); if (r && S.view === 'wheel') { r.innerHTML = '<span style="--gc:' + g.color + '">' + g.icon + ' ' + esc(g.name) + '!</span>'; r.classList.add('show'); }
  }, 5300);
  setTimeout(function () {
    if (S.view !== 'wheel' || S.m !== m) return;
    S.view = 'rules'; m.ready = {};
    if (S.cfg.quick && S.seen[g.key]) { startCount(); return; }   /* quick mode: rules only the first time a game comes up */
    S.seen[g.key] = 1; render();
  }, 7600);
}
function wheelSVG() {
  var n = GAMES.length, seg = 360 / n, R = 200, h = '';
  function pt(a, r) { var t = (a - 90) * Math.PI / 180; return (r * Math.cos(t)).toFixed(2) + ' ' + (r * Math.sin(t)).toFixed(2); }
  GAMES.forEach(function (g, i) {
    var a0 = i * seg, a1 = a0 + seg, mid = a0 + seg / 2;
    h += '<path d="M0 0L' + pt(a0, R) + 'A' + R + ' ' + R + ' 0 0 1 ' + pt(a1, R) + 'Z" fill="' + g.color + '" stroke="#0b1830" stroke-width="3"/>';
    h += '<g transform="rotate(' + mid + ')"><text x="0" y="-150" text-anchor="middle" font-size="34">' + g.icon + '</text>' +
      '<text x="0" y="-112" text-anchor="middle" class="wl"' + (g.short.length > 6 ? ' textLength="' + Math.round(Math.min(120, 2 * Math.PI * 112 / n - 12)) + '" lengthAdjust="spacingAndGlyphs"' : '') + '>' + esc(g.short) + '</text></g>';
  });
  return '<svg viewBox="-210 -210 420 420" class="wheel" id="wheel" style="transform:rotate(' + S.wheelFrom + 'deg)">' + h +
    '<circle r="34" fill="#0b1830" stroke="#fff" stroke-width="5"/><text y="10" text-anchor="middle" font-size="30">❄</text></svg>';
}

/* ================= rendering (TV) ================= */
var lastHtml = '', lastView = '', animSeen = {}, animScope = '';
function swap(el, html, scope) {
  /* keep focus + input values across re-renders */
  var fa = document.activeElement, fk = null, vals = {};
  if (fa && el.contains(fa)) fk = fa.id || ((fa.getAttribute('data-a') || '') + '|' + (fa.getAttribute('data-v') || ''));
  var ins = el.querySelectorAll('input[id]'); for (var i = 0; i < ins.length; i++) vals[ins[i].id] = ins[i].value;
  el.innerHTML = html;
  if (scope !== animScope) { animScope = scope; animSeen = {}; }
  var ks = el.querySelectorAll('[data-k]');
  for (i = 0; i < ks.length; i++) { var k = ks[i].getAttribute('data-k'); if (animSeen[k]) ks[i].classList.add('still'); else animSeen[k] = 1; }
  for (var id in vals) { var inp = document.getElementById(id); if (inp) inp.value = vals[id]; }
  var f = null;
  if (fk) { f = document.getElementById(fk); if (!f) { var all = el.querySelectorAll('[data-a]'); for (i = 0; i < all.length; i++) if (all[i].getAttribute('data-a') + '|' + (all[i].getAttribute('data-v') || '') === fk) { f = all[i]; break; } } }
  return f;
}
function render() {
  if (isPhone) { renderPhone(); return; }
  netChip();
  if (S.view === 'wheel' && lastView === 'wheel') { push(); return; }
  var html = (VIEWS[S.view] || VIEWS.lobby)();
  var changedView = S.view !== lastView;
  if (html !== lastHtml || changedView) {
    var f = swap(app, html, S.view + '|' + (S.m ? S.m.id : '') + '|' + (S.m && S.m.g ? S.m.key : ''));
    lastHtml = html; lastView = S.view;
    if (changedView || !f || !document.body.contains(f)) f = app.querySelector('[data-auto]') || f || (S.view === 'game' ? null : app.querySelector('button:not([disabled])'));
    if (!f && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (f) f.focus({ preventScroll: true });
    if (S.view === 'wheel') {
      requestAnimationFrame(function () { requestAnimationFrame(function () { var w = $('#wheel'); if (w) { w.classList.add('go'); w.style.transform = 'rotate(' + S.wheelRot + 'deg)'; } }); });
    }
    if (S.view === 'bracket') { var bw = $('.bwrap'); if (bw) bw.scrollLeft = bw.scrollWidth; }
  }
  fillTimers();
  if (S.view === 'game' && S.m && G(S.m).after) G(S.m).after(S.m);
  push(); save();
}
function netChip() {
  var n = 0; conns.forEach(function (c) { if (c.name) n++; });
  $('#net').innerHTML = isPhone ? 'Phone controller' : code ? 'Join code <b>' + code + '</b> · ' + n + ' phone' + (n === 1 ? '' : 's') + (hostName() ? ' · 🎮 Host: <b>' + esc(hostName()) + '</b>' : '') : 'Starting…';
}
function joinURL() { return location.href.split('#')[0] + '#join-' + code; }
function qrBox(big) {
  var svg = '';
  try { var q = qrcode(0, 'M'); q.addData(joinURL()); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) {}
  return '<div class="qr' + (big ? ' big' : '') + '">' + svg + '<div><span class="dim">Scan to join, or open this site on your phone and enter</span><b>' + (code || '····') + '</b></div></div>';
}
function online(n) { var f = false; conns.forEach(function (c) { if (c.name === n) f = true; }); return f; }
/* ---- phone host: one player can run the TV's buttons from their phone ---- */
function hostName() { return S.host && online(S.host) ? S.host : ''; }
function tvButtons() {   /* every button on the TV right now, so the host's phone mirrors exactly what the TV offers */
  var out = [], bs = app.querySelectorAll('button[data-a]');
  for (var i = 0; i < bs.length && out.length < 24; i++) {
    var b = bs[i], ac = b.getAttribute('data-a'); if (b.disabled || ac === 'phone') continue;
    var lb = ac === 'kick' ? 'Remove ' + b.getAttribute('data-v') : b.textContent.replace(/\s+/g, ' ').trim();
    out.push({ a: ac, v: b.getAttribute('data-v') || '', l: lb.slice(0, 50), alt: ac === 'kick' ? 2 : b.classList.contains('alt') || ac === 'lobby' ? 1 : 0,   /* sort order on the host phone: main, extras, remove-player */ arm: b.classList.contains('arm') ? 1 : 0 });
  }
  return out;
}
function spectators(m) { var out = []; conns.forEach(function (c) { if (c.name && c.name !== m.a && c.name !== m.b && out.indexOf(c.name) < 0) out.push(c.name); }); return out; }
function confetti(n) {
  var h = '', cols = ['#ff5d73', '#ffd166', '#7fd7ff', '#8ef0c3', '#c9a7ff', '#fff'];
  for (var i = 0; i < (n || 70); i++) h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + rnd(cols) + ';animation-delay:' + (Math.random() * 1.2).toFixed(2) + 's;animation-duration:' + (2.4 + Math.random() * 2).toFixed(2) + 's;--r:' + (Math.random() * 720 - 360 | 0) + 'deg;--x:' + (Math.random() * 30 - 15 | 0) + 'vw"></i>';
  return '<div class="confetti" data-k="confetti">' + h + '</div>';
}

var VIEWS = {
  lobby: function () {
    var ps = S.players.map(function (p, i) {
      return '<span class="pchip' + (online(p.n) ? '' : ' off') + '" data-k="p-' + esc(p.n) + '" style="--i:' + (i % 6) + '">❄ ' + esc(p.n) +
        '<button class="x" data-a="kick" data-v="' + esc(p.n) + '" aria-label="Remove ' + esc(p.n) + '">×</button></span>';
    }).join('');
    var n = S.players.length, C = S.cfg;
    var est = C.elim === 1 ? n - 1 : 2 * n - 2, mins = est * (C.quick ? 2.5 : 4);
    var tm = mins < 75 ? Math.round(mins / 5) * 5 + ' minutes' : (Math.round(mins / 30) / 2) + ' hours';
    return '<div class="lobby"><div class="lt"><h1 class="mega" data-k="title">Snow Day</h1><p class="sub" data-k="sub">The holiday showdown. Win your matches, survive the bracket, claim the crown.</p>' +
      '<div class="gstrip">' + GAMES.map(function (g, i) { return '<span style="--gc:' + g.color + ';--i:' + i + '" data-k="gs' + i + '">' + g.icon + '<small>' + esc(g.short) + '</small></span>'; }).join('') + '</div></div>' +
      qrBox(true) + '</div>' +
      '<h3>' + (C.teams ? 'Teams' : 'Players') + ' (' + n + ')</h3><div class="plist">' + (ps || '<p class="dim">' + (C.teams ? 'Waiting for teams… one phone per team: scan the code and join with your team name.' : 'Waiting for players… everyone scan the code with your phone.') + '</p>') + '</div>' +
      '<div class="row"><button class="btn big" data-a="begin" data-auto' + (n < 2 ? ' disabled' : '') + '>' + (n < 2 ? 'Need at least 2 ' + (C.teams ? 'teams' : 'players') : 'Everyone’s in — build the bracket!') + '</button></div>' +
      '<div class="opts3"><span class="olbl">Host settings:</span>' +
      '<button class="btn alt sm tog' + (C.elim === 1 ? ' on' : '') + '" data-a="opt" data-v="elim">' + (C.elim === 1 ? '🏆 Single elimination' : '🏆 Double elimination') + '</button>' +
      '<button class="btn alt sm tog' + (C.quick ? ' on' : '') + '" data-a="opt" data-v="quick">⚡ Quick mode: ' + (C.quick ? 'ON' : 'OFF') + '</button>' +
      '<button class="btn alt sm tog' + (C.teams ? ' on' : '') + '" data-a="opt" data-v="teams">👥 Teams: ' + (C.teams ? 'ON' : 'OFF') + '</button></div>' +
      '<p class="dim small">' + (C.elim === 1 ? 'Single elimination: lose once and you’re out. ' : 'Double elimination: lose twice and you’re out. ') +
      (C.quick ? 'Quick mode: shorter games, and each game’s rules show only the first time. ' : '') +
      (C.teams ? 'Teams: each team shares one phone and plays as one. ' : '') +
      (n > 1 && n % 2 ? 'Odd number — someone gets a bye each round. ' : '') +
      (n > 2 ? 'About ' + est + ' matches, roughly ' + tm + '.' : '') + '</p>';
  },
  bracket: function () {
    var nx = pending();
    /* big groups: only the latest rounds fit on a TV, so older ones fold into one summary column */
    var KEEP = S.players.length > 16 ? 2 : S.players.length > 10 ? 3 : 99, first = Math.max(0, S.rounds.length - KEEP);
    var cols = S.rounds.map(function (r, ri) {
      if (ri < first) return '';
      var secs = [['W', LIVES() === 1 ? 'Knockout' : 'Winners', 'w'], ['L', 'Last Chance', 'l'], ['F', 'Grand Final', 'f'], ['F2', 'Grand Final Rematch', 'f']].map(function (s) {
        var ms = r.ms.filter(function (m) { return m.br === s[0]; }); if (!ms.length) return '';
        var cl = ms.length > 12 ? ' c3' : ms.length > 6 ? ' c2' : '';   /* long lists wrap into 2–3 columns */
        return '<div class="sec ' + s[2] + cl + '"><h4>' + s[1] + '</h4><div class="mcs">' + ms.map(function (m, mi) { return card(m, ri, mi); }).join('') + '</div></div>';
      }).join('');
      return '<div class="rcol" data-k="rc' + ri + '"><h3>Round ' + r.n + '</h3>' + secs + '</div>';
    }).join('');
    if (first) {
      var played = 0; S.rounds.slice(0, first).forEach(function (r) { r.ms.forEach(function (m) { if (!m.bye) played++; }); });
      cols = '<div class="rcol past" data-k="rcp' + first + '"><h3>Rounds 1–' + S.rounds[first - 1].n + '</h3><div class="mc done"><div class="pr">✔ ' + played + ' matches played</div></div></div>' + cols;
    }
    var act = S.players.filter(function (p) { return !p.out; });
    var und = act.filter(function (p) { return p.losses === 0; }), one = act.filter(function (p) { return p.losses === 1; }), out = S.players.filter(function (p) { return p.out; }).sort(function (a, b) { return b.outAt - a.outAt; });
    function names(a) { return a.map(function (p) { return '<span>' + esc(p.n) + '</span>'; }).join('') || '<span class="dim">—</span>'; }
    return '<div class="top"><h1>The Bracket</h1><div class="row"><button class="btn big" data-a="next" data-auto>' + (nx ? 'Play next match' : 'Start next round') + '</button>' +
      '<button class="btn alt sm tog' + (S.cfg.quick ? ' on' : '') + '" data-a="opt" data-v="quick">⚡ Quick mode: ' + (S.cfg.quick ? 'ON' : 'OFF') + '</button>' +
      '<button class="btn alt sm" data-a="lobby">Back to lobby</button></div></div>' +
      '<div class="bwrap' + (S.players.length > 10 ? ' dense' : '') + '"><div class="bracket">' + cols + '</div></div>' +
      '<div class="stand' + (LIVES() === 1 ? ' two' : '') + '"><div class="st w"><h4>' + (LIVES() === 1 ? '❄ Still in' : '❄❄ Undefeated') + '</h4>' + names(und) + '</div>' + (LIVES() === 1 ? '' : '<div class="st l"><h4>❄ One life left</h4>' + names(one) + '</div>') + '<div class="st o"><h4>Out</h4>' + names(out) + '</div></div>';
    function card(m, ri, mi) {
      var isNext = nx === m, st = 'style="--i:' + mi + '"';
      if (m.bye) return '<div class="mc bye" data-k="m' + m.id + '" ' + st + '><div class="pr win">' + esc(m.a) + '</div><span class="stamp">BYE</span></div>';
      function row(n) { var c = m.winner ? (m.winner === n ? 'win' : 'lose') : ''; return '<div class="pr ' + c + '">' + esc(n) + (m.winner === n && m.game ? '<small>' + GAME[m.game].icon + '</small>' : '') + '</div>'; }
      return '<div class="mc' + (isNext ? ' next' : '') + (m.winner ? ' done' : '') + '" data-k="m' + m.id + (m.winner ? 'd' : '') + '" ' + st + '>' + row(m.a) + row(m.b) + '</div>';
    }
  },
  vs: function () {
    var m = S.m;
    return '<div class="vs"><p class="brl" data-k="brl">' + brName(m.br) + '</p>' +
      '<div class="vrow"><div class="vp a" data-k="va"><b>' + esc(m.a) + '</b>' + lives(m.a) + '</div><div class="vv" data-k="vv">VS</div><div class="vp b" data-k="vb"><b>' + esc(m.b) + '</b>' + lives(m.b) + '</div></div>' +
      '<p class="stakes" data-k="stk">' + esc(stakes(m)) + '</p>' +
      '<div class="row c"><button class="btn big" data-a="spin" data-auto>Spin the wheel!</button></div><p class="dim c">' + esc(m.a) + ' or ' + esc(m.b) + ' can also spin from their phone.</p></div>';
  },
  wheel: function () {
    var m = S.m;
    return '<div class="wv"><p class="brl">' + esc(m.a) + ' vs ' + esc(m.b) + '</p><div class="wbox"><div class="pointer"></div>' + wheelSVG() + '</div><div id="wres" class="wres"></div></div>';
  },
  rules: function () {
    var m = S.m, g = G(m);
    function rc(n, cls) { var r = m.ready && m.ready[n]; return '<div class="rdy ' + cls + (r ? ' on' : '') + '" data-k="r' + n + (r ? 1 : 0) + '"><b>' + esc(n) + '</b><span>' + (r ? '✔ Ready!' : online(n) ? 'Tap Ready on your phone' : 'Phone not connected') + '</span></div>'; }
    return '<div class="rules" style="--gc:' + g.color + '"><div class="rh" data-k="rh"><span class="ricon">' + g.icon + '</span><div><p class="brl">' + esc(m.a) + ' vs ' + esc(m.b) + '</p><h1>' + esc(g.name) + '</h1></div></div>' +
      '<div class="rgrid"><div class="rbox" data-k="rb1"><h3>How to play</h3><ul>' + g.how.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="rbox win" data-k="rb2"><h3>🏆 How to win</h3><p>' + esc(g.win) + '</p>' + (S.cfg.quick && g.quick ? '<p class="qnote">⚡ Quick mode: ' + esc(g.quick) + '</p>' : '') + '</div></div>' +
      '<div class="rdys">' + rc(m.a, 'a') + rc(m.b, 'b') + '</div>' +
      '<div class="row c"><button class="btn alt sm" data-a="force">Start without waiting</button></div></div>';
  },
  count: function () {
    var m = S.m, g = G(m);
    return '<div class="count" style="--gc:' + g.color + '"><p>' + g.icon + ' ' + esc(g.name) + '</p><div class="num" data-k="n' + S.count + '">' + (S.count > 0 ? S.count : 'GO!') + '</div></div>';
  },
  game: function () {
    var m = S.m, g = G(m);
    var sc = m.g && m.g.sc;
    function pod(n, cls) { return '<div class="pod ' + cls + '"><b>' + esc(n) + '</b>' + (sc ? '<span class="ps">' + (sc[n] || 0) + '</span>' : '') + (g.podExtra ? g.podExtra(m, n) : '') + '</div>'; }
    return '<div class="gbar" style="--gc:' + g.color + '">' + pod(m.a, 'a') + '<div class="gname">' + g.icon + ' ' + esc(g.name) + '<span class="timer" data-timer></span></div>' + pod(m.b, 'b') + '</div>' +
      '<div class="gbody">' + g.tv(m) + '</div>' +
      '<div class="ref"><span class="dim">Referee:</span>' + [m.a, m.b].map(function (n) { var arm = S.refArm === n; return '<button class="btn alt sm' + (arm ? ' arm' : '') + '" data-a="ref" data-v="' + esc(n) + '">' + (arm ? 'Press again: ' + esc(n) + ' wins' : esc(n) + ' wins') + '</button>'; }).join('') + '</div>';
  },
  result: function () {
    var m = S.m, L = P(m.loser), fate;
    if (L.out) fate = esc(m.loser) + ' is out of the tournament.';
    else if (m.br === 'F') fate = 'That’s ' + esc(m.loser) + '’s first loss — Grand Final rematch!';
    else fate = esc(m.loser) + ' drops to the Last Chance bracket.';
    return confetti() + '<div class="res"><p class="brl" data-k="rg">' + G(m).icon + ' ' + esc(G(m).name) + '</p><h1 class="mega win" data-k="rw">' + esc(m.winner) + ' wins!</h1>' +
      (giftWon(m) ? '<div class="mail" data-k="mail"><span class="env">💌</span><div><b>Open your unclaimed mail!</b><small>' + esc(m.winner) + ' has a gift waiting</small></div></div>' : '') +
      '<p class="fate" data-k="rf">' + fate + '</p><div class="row c"><button class="btn big" data-a="tobracket" data-auto>See the bracket</button></div></div>';
  },
  champion: function () {
    var out = S.players.filter(function (p) { return p.out; }).sort(function (a, b) { return b.outAt - a.outAt; });
    return confetti(110) + '<div class="res champ"><div class="crown" data-k="crown">👑</div><p class="brl">Snow Day Champion</p><h1 class="mega win" data-k="cn">' + esc(S.champ || '?') + '</h1>' +
      '<ol class="final" data-k="fl"><li><b>' + esc(S.champ) + '</b></li>' + out.map(function (p) { return '<li>' + esc(p.n) + '</li>'; }).join('') + '</ol>' +
      '<div class="row c"><button class="btn big" data-a="again" data-auto>New tournament, same players</button><button class="btn alt" data-a="lobby">Back to lobby</button></div></div>';
  }
};

function startCount() {
  var m = S.m; if (!m || S.view !== 'rules') return;
  S.count = 3; S.view = 'count';
  setTimer(1, step); render();
  function step() {
    if (S.view !== 'count') return;
    S.count--;
    if (S.count < 0) { m.key = nk(); S.view = 'game'; G(m).init(m); return; }
    setTimer(1, step);
  }
}

/* ================= TV actions ================= */
function act(a, v) {
  if (isPhone) { phoneAct(a, v); return; }
  var m = S.m;
  switch (a) {
    case 'kick': S.players = S.players.filter(function (p) { return p.n !== v; }); render(); break;
    case 'begin': startTournament(); break;
    case 'opt':
      /* format and teams are set in the lobby; quick mode can also flip between matches (it applies from the next game) */
      if (v === 'quick' && ['lobby', 'bracket', 'result', 'vs', 'champion'].indexOf(S.view) >= 0) { S.cfg.quick = !S.cfg.quick; render(); }
      else if (S.view === 'lobby') { if (v === 'elim') S.cfg.elim = S.cfg.elim === 1 ? 2 : 1; else if (v === 'teams') S.cfg.teams = !S.cfg.teams; render(); }
      break;
    case 'next': playNext(); break;
    case 'lobby': clearTimer(); S.view = 'lobby'; S.m = null; S.rounds = []; S.champ = null; S.players = S.players.filter(function (p) { return online(p.n); }); render(); break;
    case 'spin': spin(); break;
    case 'force': startCount(); break;
    case 'ref': if (S.refArm === v) { S.refArm = null; finish(v); } else { S.refArm = v; render(); setTimeout(function () { if (S.refArm === v) { S.refArm = null; render(); } }, 4000); } break;
    case 'tobracket': toBracket(); break;
    case 'again': startTournament(); break;
    case 'phone': becomePhone(); break;
    default: if (S.view === 'game' && m && G(m).hostAct) { G(m).hostAct(m, a, v); render(); }
  }
}
document.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); act(b.getAttribute('data-a'), b.getAttribute('data-v')); } });
document.addEventListener('submit', function (e) { e.preventDefault(); if (isPhone) phoneSubmit(e.target); });

/* remote-control arrow navigation */
function move(dx, dy) {
  var els = Array.prototype.filter.call(document.querySelectorAll('button:not([disabled]),input'), function (e) { return e.offsetParent !== null; });
  var cur = document.activeElement; if (els.indexOf(cur) < 0) { if (els[0]) els[0].focus(); return; }
  var r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, best = null, bs = 1e9;
  els.forEach(function (el) {
    if (el === cur) return; var q = el.getBoundingClientRect(), ddx = q.left + q.width / 2 - cx, ddy = q.top + q.height / 2 - cy, along = ddx * dx + ddy * dy;
    if (along <= 2) return; var sc = along + (dx ? Math.abs(ddy) : Math.abs(ddx)) * 2.2; if (sc < bs) { bs = sc; best = el; }
  });
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}
document.addEventListener('keydown', function (e) {
  if (isPhone) return;
  var dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (dir && !(e.target.tagName === 'INPUT' && dir[0])) { e.preventDefault(); move(dir[0], dir[1]); }
});

/* ================= save / restore (TV reload mid-tournament) ================= */
var saveT = 0;
function save() {
  if (isPhone) return; clearTimeout(saveT);
  saveT = setTimeout(function () {
    try {
      var v = S.view; if (v === 'vs' || v === 'wheel' || v === 'rules' || v === 'count' || v === 'game') v = 'bracket';
      var rounds = S.rounds.map(function (r) { return { n: r.n, ms: r.ms.map(function (m) { return { id: m.id, a: m.a, b: m.b, br: m.br, winner: m.winner, loser: m.loser, game: m.game, bye: m.bye }; }) }; });
      localStorage.setItem('snowday-state', JSON.stringify({ t: Date.now(), code: code, view: v === 'result' ? 'bracket' : v, players: S.players, rounds: rounds, champ: S.champ, lastGames: S.lastGames, outCount: S.outCount, host: S.host || '', cfg: S.cfg, seen: S.seen }));
    } catch (e) {}
  }, 300);
}
function restore() {
  try {
    var d = JSON.parse(localStorage.getItem('snowday-state') || 'null');
    if (!d || Date.now() - d.t > 8 * 3600e3) return '';
    S.players = d.players || []; S.rounds = d.rounds || []; S.champ = d.champ; S.lastGames = d.lastGames || []; S.outCount = d.outCount || 0; S.host = d.host || ''; if (d.cfg) S.cfg = d.cfg; S.seen = d.seen || {};
    S.view = d.view || 'lobby';
    return d.code || '';
  } catch (e) { return ''; }
}

/* ================= networking ================= */
/* Phones reach the TV one of three ways:
   1. PeerJS: a direct peer-to-peer link (fastest, but some Wi-Fi routers block it)
   2. A public MQTT relay over a secure websocket: works on any network that can load a web page
   3. BroadcastChannel (?local=1): tabs on one computer, for testing
   The TV listens on all of them at once. Phones try the direct link first, then the relays. */
var RELAYS = (function () { var r = /[?&]relay=([^&#]+)/.exec(location.search); return r ? [decodeURIComponent(r[1])] : ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']; })();
var TOPIC = 'crunchgames/snowday/v1/';
/* a bus carries {to, from, t, d} messages and delivers the ones addressed to myId */
function makeBus(kind, room, myId, onMsg, onUp) {
  if (kind === 'local') {
    var bc = new BroadcastChannel('snowday-' + room);
    bc.onmessage = function (e) { var d = e.data; if (d && d.to === myId) onMsg(d); };
    setTimeout(onUp, 0);
    return { post: function (m) { bc.postMessage(m); }, close: function () { try { bc.close(); } catch (e) {} } };
  }
  var dead = { post: function () {}, close: function () {} };
  if (typeof mqtt === 'undefined') return dead;
  var base = TOPIC + room.toLowerCase() + '/', up = false, cl;
  try { cl = mqtt.connect(kind, { clientId: 'sd' + nk() + nk(), clean: true, keepalive: 30, connectTimeout: 7000, reconnectPeriod: 3000 }); } catch (e) { return dead; }
  cl.on('connect', function () { cl.subscribe(base + myId, { qos: 0 }, function (err) { if (!err && !up) { up = true; onUp(); } }); });
  cl.on('message', function (t, buf) { try { var d = JSON.parse(String(buf)); if (d && d.to === myId) onMsg(d); } catch (e) {} });
  cl.on('error', function () {});
  return { post: function (m) { try { cl.publish(base + m.to, JSON.stringify(m), { qos: 0 }); } catch (e) {} }, close: function () { try { cl.end(true); } catch (e) {} } };
}
var conns = new Map(), peer = null;
function hostBus(kind) {
  var byId = {}, bus;
  function reply(to, t, d) { bus.post({ to: to, from: 'host', t: t, d: d }); }
  bus = makeBus(kind, code, 'host', function (m) {
    var c = byId[m.from];
    if (m.t === 'hi') {
      if (!c) { c = byId[m.from] = { id: m.from, name: '', send: function (o) { reply(m.from, 'd', o); } }; conns.set(kind + '|' + m.from, c); }
      c.seen = Date.now(); reply(m.from, 'ok'); render(); return;
    }
    if (!c) { if (m.t !== 'bye') reply(m.from, 'gone'); return; }       /* e.g. the TV reloaded: tell the phone to rejoin */
    c.seen = Date.now();
    if (m.t === 'd') onData(c, m.d);
    else if (m.t === 'ping') reply(m.from, 'pong');
    else if (m.t === 'bye') { conns.delete(kind + '|' + m.from); delete byId[m.from]; render(); }
  }, function () { render(); });
  /* phones ping every 5s; drop any we haven't heard from in 60s (a locked screen pauses pings) */
  setInterval(function () {
    var now = Date.now(), ch = false;
    Object.keys(byId).forEach(function (id) { if (now - byId[id].seen > 60000) { conns.delete(kind + '|' + id); delete byId[id]; ch = true; } });
    if (ch) render();
  }, 5000);
}
function hostStart(want) {
  var L = 'BCDFGHJKLMNPQRSTVWXZ';
  code = want || ''; if (!code) for (var i = 0; i < 4; i++) code += L[Math.random() * L.length | 0];
  if (LOCAL) { hostBus('local'); render(); return; }
  RELAYS.forEach(hostBus);
  render();
  claimPeer(0);
}
function claimPeer(tries) {
  if (typeof Peer !== 'function') return;                                /* relays still work */
  try { peer = new Peer('snow-day-' + code.toLowerCase()); } catch (e) { return; }
  peer.on('open', function () { render(); });
  peer.on('connection', function (pc) {
    var c = { id: pc.peer, name: '', send: function (o) { try { if (pc.open) pc.send(o); } catch (e) {} } };
    pc.on('open', function () { conns.set('peer|' + pc.peer, c); render(); });
    pc.on('data', function (d) { onData(c, d); });
    pc.on('close', function () { conns.delete('peer|' + pc.peer); render(); });
  });
  peer.on('disconnected', function () { try { if (!peer.destroyed) peer.reconnect(); } catch (e) {} });
  peer.on('error', function (e) {
    /* the code is still held from before a reload: keep retrying; phones use the relays meanwhile */
    if (e && e.type === 'unavailable-id' && tries < 20) { try { peer.destroy(); } catch (x) {} setTimeout(function () { claimPeer(tries + 1); }, 3000); }
  });
}
function onData(c, d) {
  if (!d || typeof d !== 'object') return;
  if (typeof d.join === 'string') {
    var n = cleanName(d.join); if (!n) return;
    /* same name again = usually the same phone coming back (screen lock, reload, Wi-Fi blip): newest connection takes the spot */
    conns.forEach(function (x) { if (x !== c && x.name && x.name.toLowerCase() === n.toLowerCase()) { x.name = ''; x.send({ err: 'Someone else just joined as ' + n + '. If that wasn’t you, pick a different name.' }); } });
    var ex = null; S.players.forEach(function (p) { if (p.n.toLowerCase() === n.toLowerCase()) ex = p; });
    c.name = ex ? ex.n : n;
    if (!ex && S.view === 'lobby') S.players.push(newP(n));
    render(); return;
  }
  if (!c.name) return;
  if (d.act && typeof d.act === 'object') onAct(c.name, d.act);
  if (d.draw && typeof d.draw === 'object') { var m = S.m; if (m && S.view === 'game' && G(m).onDraw && d.draw.k === m.key) G(m).onDraw(m, c.name, d.draw); }
}
function onAct(name, a) {
  if (a.t === 'host') {
    if (a.v === 1 && !hostName()) S.host = name;
    if (a.v === 0 && S.host === name) S.host = '';
    render(); return;
  }
  if (a.t === 'hb' && name === hostName() && a.v && typeof a.v === 'object') {
    /* only buttons that are on the TV at this moment can be pressed */
    var ok = tvButtons().some(function (b) { return b.a === a.v.a && b.v === String(a.v.v || ''); });
    if (ok) act(a.v.a, a.v.v ? String(a.v.v) : null);
    return;
  }
  var m = S.m; if (!m) return;
  if (a.t === 'ready' && S.view === 'rules' && side(m, name)) { m.ready[name] = 1; render(); if (m.ready[m.a] && m.ready[m.b]) setTimeout(startCount, 700); return; }
  if (a.t === 'spin' && S.view === 'vs' && side(m, name)) { spin(); return; }
  if (S.view === 'game' && m.g && a.k === m.key) { G(m).act(m, name, a.t, a.v); render(); }
}
function stFor(name) {
  var m = S.m, p = P(name);
  var st = { ver: VER, v: S.view, me: name, inT: !!p && S.rounds.length > 0, lives: p ? Math.max(0, 2 - p.losses) : 0, out: p ? p.out : false, lobby: S.view === 'lobby',
    players: S.players.map(function (x) { return x.n; }), host: hostName(), left: S.timer && S.view !== 'count' ? S.timer.left : null, champ: S.champ, count: S.count };
  if (m) {
    st.m = { a: m.a, b: m.b, br: m.br, stakes: stakes(m), game: m.game, key: m.key || '', ready: m.ready || {}, winner: m.winner || '', gift: giftWon(m), loserOut: m.loser ? P(m.loser).out : false };
    if (S.view === 'game' && m.g) st.gs = G(m).pub(m, name);
  } else { var nx = pending(); if (nx && side(nx, name)) st.nextVs = other(nx, name); }
  if (name === hostName()) st.hb = tvButtons();
  return st;
}
var pushT = 0;
function push() {
  if (isPhone || pushT) return;
  pushT = setTimeout(function () { pushT = 0; conns.forEach(function (c) { if (c.name) c.send({ st: stFor(c.name) }); }); }, 30);
}

/* ================= phone controller ================= */
var hbArm = '', hostSt = null, me = '', pjoin = { code: '', err: '', tries: 0 }, link = null, lastPhoneSig = '';
try { me = localStorage.getItem('snowday-me') || ''; } catch (e) {}
function becomePhone() { isPhone = true; document.body.classList.add('phone'); netChip(); renderPhone(true); }
function backToTV() { location.replace(location.pathname + location.search); }
function send(o) { if (link) link.send(o); }
function sendAct(t, v) { send({ act: { t: t, v: v, k: hostSt && hostSt.m ? hostSt.m.key : '' } }); }
var joinTry = 0;
function phoneJoin(c) {
  c = norm(c).slice(0, 4); pjoin.code = c;
  if (c.length !== 4) { pjoin.err = 'Codes are 4 letters.'; renderPhone(true); return; }
  var old = link; link = null; if (old && old.close) old.close();
  pjoin.err = 'Connecting…'; renderPhone(true);
  var attempt = ++joinTry, done = false;
  var last = ''; try { last = localStorage.getItem('snowday-route') || ''; } catch (e) {}
  var routes = LOCAL ? ['local'] : ['peer'].concat(RELAYS);
  if (routes.indexOf(last) > 0) { routes.splice(routes.indexOf(last), 1); routes.unshift(last); }   /* start with whatever worked last time */
  var k = 0;
  function live() { return attempt === joinTry; }
  function ok(l, route) {
    if (done || !live()) { l.close(); return; }
    done = true; link = l; pjoin.err = ''; pjoin.tries = 0;
    try { localStorage.setItem('snowday-route', route); } catch (e) {}
    if (me) send({ join: me }); renderPhone(true); keepAwake();
  }
  function lost(l) {
    if (link !== l) return;
    link = null; hostSt = null; pjoin.tries++; l.close();
    if (pjoin.tries < 40) { pjoin.err = 'Reconnecting to the TV…'; renderPhone(true); setTimeout(function () { if (!link) phoneJoin(pjoin.code); }, 2000); }
    else { pjoin.err = 'Lost the TV. Join again with the code.'; renderPhone(true); }
  }
  function data(d) {
    if (!d) return;
    if (d.err) { me = ''; pjoin.nameErr = d.err; renderPhone(true); return; }
    if (d.st) { hostSt = d.st; renderPhone(); }
  }
  function next() {
    if (done || !live()) return;
    if (k >= routes.length) { pjoin.err = 'Couldn’t reach the TV with code ' + c + '. Check the code and try again.'; renderPhone(true); return; }
    var route = routes[k++];
    if (k > 1) { pjoin.err = 'Connecting… (trying another route)'; renderPhone(true); }
    if (route === 'peer') viaPeer(); else viaBus(route);
  }
  function viaPeer() {
    if (typeof Peer !== 'function') { next(); return; }
    var p, gaveUp = false; try { p = new Peer(); } catch (e) { next(); return; }
    function giveUp() { if (gaveUp) return; gaveUp = true; clearTimeout(to); try { p.destroy(); } catch (e) {} next(); }
    var to = setTimeout(giveUp, 7000);                                  /* some Wi-Fi blocks the direct link: move on */
    p.on('error', function () { if (!done) giveUp(); });
    p.on('open', function () {
      var pc = p.connect('snow-day-' + c.toLowerCase(), { reliable: true });
      var l = { send: function (o) { try { pc.send(o); } catch (e) {} }, close: function () { try { p.destroy(); } catch (e) {} } };
      pc.on('open', function () { if (gaveUp) return; clearTimeout(to); ok(l, 'peer'); });
      pc.on('data', data);
      pc.on('close', function () { lost(l); });
    });
  }
  function viaBus(route) {
    var id = 'p' + nk() + nk(), heard = Date.now(), woke = 0, ping = 0, l, bus;
    var to = setTimeout(function () { bus.close(); next(); }, 7000);
    function post(t, d) { bus.post({ to: 'host', from: id, t: t, d: d }); }
    bus = makeBus(route, c, id, function (m) {
      heard = Date.now();
      if (m.t === 'ok' && !l) {
        clearTimeout(to);
        l = { send: function (o) { post('d', o); }, close: function () { clearInterval(ping); post('bye'); setTimeout(bus.close, 300); } };
        ping = setInterval(function () { if (Date.now() - heard > 20000 && Date.now() - woke > 8000) lost(l); else post('ping'); }, 5000);
        l.poke = function () { woke = Date.now(); post('ping'); };
        ok(l, route);
      } else if (m.t === 'd') data(m.d);
      else if (m.t === 'gone' && l) lost(l);
    }, function () { post('hi'); });
    addEventListener('beforeunload', function () { if (l) post('bye'); });
  }
  next();
}
/* keep the phone screen from locking mid-game (Screen Wake Lock: Chrome on Android, Safari on iOS 16.4+) */
var wake = null;
function keepAwake() {
  try { if (navigator.wakeLock && document.visibilityState === 'visible' && !wake) navigator.wakeLock.request('screen').then(function (w) { wake = w; w.addEventListener('release', function () { wake = null; }); }, function () {}); } catch (e) {}
}
document.addEventListener('visibilitychange', function () {
  if (!isPhone || document.visibilityState !== 'visible') return;
  keepAwake();
  if (link) { if (link.poke) link.poke(); if (me) send({ join: me }); }   /* back from a locked screen: say hi and get the current game state */
});
function setName(n) {
  n = cleanName(n); if (!n) return; me = n; pjoin.nameErr = '';
  try { localStorage.setItem('snowday-me', n); } catch (e) {}
  send({ join: n }); renderPhone(true); keepAwake();
}
function phoneSubmit(f) {
  var inp = f.querySelector('input'), val = inp ? inp.value : '';
  if (f.id === 'codef') { phoneJoin(val); return; }
  if (f.id === 'namef') { setName(val); return; }
  var t = f.getAttribute('data-t'); if (!t || !String(val).trim()) return;
  if (f.hasAttribute('data-num')) { var num = parseFloat(String(val).replace(/,/g, '')); if (!isFinite(num)) return; sendAct(t, num); }
  else sendAct(t, String(val).trim().slice(0, 60));
  inp.value = ''; var msg = f.parentNode.querySelector('.sent'); if (msg) msg.textContent = 'Sent: ' + val;
  if (!f.hasAttribute('data-keep')) inp.blur(); else inp.focus();
}
function phoneAct(a, v) {
  if (a === 'tvmode') { backToTV(); return; }
  if (a === 'leave') { link = null; hostSt = null; pjoin.err = ''; renderPhone(true); return; }
  if (a === 'iam') { setName(v); return; }
  if (a === 'rename') { me = ''; renderPhone(true); return; }
  if (a === 'pready') { sendAct('ready', 1); return; }
  if (a === 'pspin') { sendAct('spin', 1); return; }
  if (a === 'ga') { sendAct(v.split(':')[0], v.slice(v.indexOf(':') + 1)); return; }
  if (a === 'ihost') { sendAct('host', 1); return; }
  if (a === 'unhost') { sendAct('host', 0); return; }
  if (a === 'hb') {
    var b = hostSt && hostSt.hb && hostSt.hb[+v]; if (!b) return;
    if ((b.a === 'lobby' || b.a === 'kick') && hbArm !== b.a + b.v) { hbArm = b.a + b.v; renderPhone(true); setTimeout(function () { if (hbArm === b.a + b.v) { hbArm = ''; renderPhone(true); } }, 4000); return; }
    hbArm = ''; send({ act: { t: 'hb', v: { a: b.a, v: b.v } } }); return;
  }
  if (hostSt && hostSt.m && hostSt.m.game && GAME[hostSt.m.game].phoneAct) GAME[hostSt.m.game].phoneAct(a, v);
}
function renderPhone(force) {
  var html, scope;
  if (!link) {
    scope = 'code';
    html = '<div class="pw"><h1 class="mega sm">Snow Day</h1><p>Enter the 4-letter code on the TV.</p><form id="codef"><input id="code" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="ABCD" value="' + esc(pjoin.code) + '"><button class="btn">Join</button></form><p class="dim">' + esc(pjoin.err) + '</p>' +
      '<button class="lnk" data-a="tvmode">Use this screen as the TV instead</button></div>';
  } else if (!me || !hostSt || hostSt.me !== me) {
    scope = 'name';
    html = '<div class="pw"><h1>What’s your name?</h1><form id="namef"><input id="nm" maxlength="18" autocomplete="off" placeholder="Your name or team name" value="' + esc(me) + '"><button class="btn">Join</button></form><p class="err">' + esc(pjoin.nameErr || '') + '</p>' +
      (hostSt && hostSt.players && hostSt.players.length ? '<p class="dim">Rejoining? Tap your name:</p><div class="pbtns">' + hostSt.players.map(function (n) { return '<button class="btn alt" data-a="iam" data-v="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    if (me && !hostSt) html = '<div class="pw"><h1>Joining…</h1></div>';
  } else {
    var r = phoneView(hostSt); html = r.html; scope = r.scope;
  }
  if (!force && html === lastPhoneSig) { fillTimers(); return; }
  lastPhoneSig = html;
  swap(app, html, scope);
  fillTimers();
  if (hostSt && hostSt.m && hostSt.m.game && GAME[hostSt.m.game].phoneAfter && hostSt.v === 'game') GAME[hostSt.m.game].phoneAfter(hostSt);
}
function phoneView(st) {
  var m = st.m, role = m ? side(m, me) : null, scope = st.v + '|' + (m ? m.a + m.b + m.key : '');
  var head = '<div class="pme"><b>' + esc(me) + '</b>' + (st.inT ? (st.out ? '<span class="dim">out</span>' : '<span class="lives">' + (st.lives > 0 ? '❄' : '<i>❄</i>') + (st.lives > 1 ? '❄' : '<i>❄</i>') + '</span>') : '') + (st.v === 'lobby' ? '<button class="lnk" data-a="rename">change name</button>' : '') + '</div>';
  var b = '';
  if (st.v === 'lobby') b = '<div class="big-msg" data-k="in">You’re in! ❄</div><p>Waiting for everyone to join. The bracket gets built on the TV.</p><p class="dim">' + st.players.length + ' players: ' + st.players.map(esc).join(', ') + '</p>';
  else if (!st.inT && st.v !== 'champion') b = '<div class="big-msg">Tournament in progress</div><p>You joined after the bracket was built — watch the TV, and you’ll get to vote in drawing battles!</p>' + specGame(st);
  else if (st.v === 'bracket') b = st.out ? '<div class="big-msg">You’re out</div><p>Stick around — you’ll vote on drawings and cheer everyone on.</p>' : '<div class="big-msg">Check the bracket!</div>' + (st.nextVs ? '<p class="hl">You’re up next vs <b>' + esc(st.nextVs) + '</b>!</p>' : '<p>Watch the TV for the next match.</p>');
  else if (st.v === 'vs') b = role ? '<div class="big-msg" data-k="up">You’re up!</div><p>vs <b>' + esc(other(m, me)) + '</b> · ' + esc(m.stakes) + '</p><button class="btn big wide" data-a="pspin">🎡 Spin the wheel!</button>' : '<div class="big-msg">' + esc(m.a) + ' vs ' + esc(m.b) + '</div><p>' + esc(m.stakes) + '</p>';
  else if (st.v === 'wheel') b = '<div class="big-msg spinning">🎡 Spinning…</div><p>Watch the TV!</p>';
  else if (st.v === 'rules') {
    var g = GAME[m.game];
    b = '<div class="big-msg" style="color:' + g.color + '">' + g.icon + ' ' + esc(g.name) + '</div><ul class="phow">' + g.how.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul><p class="win">🏆 ' + esc(g.win) + '</p>';
    if (role) b += m.ready[me] ? '<div class="big-msg ok" data-k="rdy">✔ Ready!</div><p class="dim">Waiting for ' + esc(other(m, me)) + '…</p>' : '<button class="btn big wide pulse" data-a="pready">I’m ready!</button>';
  }
  else if (st.v === 'count') b = '<div class="num" data-k="n' + st.count + '">' + (st.count > 0 ? st.count : 'GO!') + '</div>';
  else if (st.v === 'game') b = st.gs ? GAME[m.game].phone(st.gs, { role: role, me: me, a: m.a, b: m.b }) : '';
  else if (st.v === 'result') b = role ? (m.winner === me ? '<div class="big-msg ok" data-k="w">You won! 🎉</div>' + (m.gift ? '<div class="mail" data-k="mail"><span class="env">💌</span><div><b>Open your unclaimed mail!</b><small>You have a gift waiting</small></div></div>' : '') : '<div class="big-msg bad" data-k="l">' + (m.loserOut ? 'You’re out!' : 'You lost this one') + '</div><p>' + (m.loserOut ? 'Thanks for playing — stick around to vote and cheer.' : 'You still have one life left. Off to the Last Chance bracket!') + '</p>') : '<div class="big-msg">' + esc(m.winner) + ' wins!</div>';
  else if (st.v === 'champion') b = '<div class="crown">👑</div><div class="big-msg">' + (st.champ === me ? 'You’re the Snow Day Champion!' : esc(st.champ) + ' is the champion!') + '</div>';
  return { scope: scope, html: '<div class="pw">' + head + b + hostPanel(st) + '</div>' };
}
function hostPanel(st) {
  if (st.host === me) {
    var hb = (st.hb || []).map(function (b, i) { return [b, i]; });
    hb.sort(function (x, y) { return x[0].alt - y[0].alt || x[1] - y[1]; });   /* main buttons first, then the extras */
    var bs = hb.map(function (bi) { var b = bi[0], i = bi[1];
      var arm = hbArm === b.a + b.v;
      return '<button class="btn ' + (b.alt && !b.arm ? 'alt ' : '') + (b.alt ? '' : 'big ') + 'wide' + (arm || b.arm ? ' arm' : '') + '" data-a="hb" data-v="' + i + '">' + (arm ? 'Tap again: ' : '') + esc(b.l) + '</button>';
    }).join('');
    return '<div class="hostp"><p class="hlbl">🎮 You’re the host <button class="lnk" data-a="unhost">stop hosting</button></p>' + (bs ? '<div class="pbtns">' + bs + '</div>' : '<p class="dim">Nothing to press right now — the TV is running on its own.</p>') + '</div>';
  }
  if (!st.host) return '<div class="hostp off"><button class="btn alt wide" data-a="ihost">🎮 I’ll host</button><p class="dim">Run the TV’s buttons from your phone.</p></div>';
  return st.v === 'lobby' ? '<p class="dim">🎮 ' + esc(st.host) + ' is hosting.</p>' : '';
}
function specGame(st) { return st.v === 'game' && st.gs && st.m ? GAME[st.m.game].phone(st.gs, { role: null, me: me, a: st.m.a, b: st.m.b }) : ''; }

/* ================= snow + start ================= */
(function () {
  var sn = document.createElement('div'), h = ''; sn.id = 'snow';
  for (var i = 0; i < 40; i++) { var z = (Math.random() * .5 + .2).toFixed(2); h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + z + 'em;height:' + z + 'em;animation-duration:' + (8 + Math.random() * 10).toFixed(1) + 's;animation-delay:-' + (Math.random() * 18).toFixed(1) + 's;opacity:' + (.3 + Math.random() * .6).toFixed(2) + '"></i>'; }
  sn.innerHTML = h; document.body.insertBefore(sn, document.body.firstChild);
})();
(function start() {
  var jm = /^#join-([A-Za-z]{4})$/.exec(location.hash);
  if (jm) { becomePhone(); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} phoneJoin(jm[1]); return; }
  if (location.hash === '#phone' || (innerWidth < 700 && matchMedia('(pointer:coarse)').matches)) { becomePhone(); return; }
  var c = restore();
  render(); hostStart(c);
})();
