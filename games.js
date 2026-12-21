/* Snow Day — the nine head-to-head games.
   Each game: init(m) · act(m,name,type,value) · tv(m) → html · pub(m,viewer) → phone state · phone(gs,ctx) → html
   Optional: tick(m) every second · podExtra(m,name) · after(m) / phoneAfter(st) for canvases · onDraw · phoneAct */
'use strict';
function fmt(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function both(m, fn) { fn(m.a); fn(m.b); }
function scores(m) { var s = {}; s[m.a] = 0; s[m.b] = 0; return s; }
function L4(j) { return 'ABCD'[j]; }
function QK() { return !!(S.cfg && S.cfg.quick); }   /* host's Quick mode: shorter games */
function goal(m) { return m.g.goal || 2; }

/* ---------------- TV text sizing: big by default, shrink only if a busy screen would run off the bottom ---------------- */
function fitTV() {
  var b = document.body, app = document.getElementById('app'); b.style.fontSize = '';
  if (isPhone || !app) return;
  var f = parseFloat(getComputedStyle(b).fontSize);
  for (var i = 0; i < 14 && app.offsetTop + app.scrollHeight > innerHeight + 2 && f > 12; i++) { f *= .94; b.style.fontSize = f + 'px'; }
}
if (typeof MutationObserver === 'function') new MutationObserver(function () { fitTV(); }).observe(document.getElementById('app'), { childList: true });
addEventListener('resize', function () { clearTimeout(fitTV.t); fitTV.t = setTimeout(fitTV, 200); });

/* ---------------- Live general trivia: Open Trivia Database (opentdb.com, CC BY-SA 4.0) ----------------
   The TV keeps a pool of easy/medium questions topped up in the background. A session token stops
   repeats across game nights. If the internet is down, General Trivia uses the built-in TRIVIA list. */
var OTDB = { pool: [], token: '', busy: false, ci: Math.floor(Math.random() * 15) };
/* party-friendly categories only: General Knowledge, Geography, History, Animals, Science & Nature, Sports, Film, Music, Television, Art, Mythology, Books
   (no Computers, Gadgets, Video Games, Anime, Comics, Board Games or Math) */
var OTDB_CATS = [9, 22, 23, 27, 17, 21, 11, 12, 14, 25, 20, 10, 9, 23, 22];
var OTDB_SKIP = /comput|software|program|\bcpu\b|\bgpu\b|\bram\b|linux|windows|microsoft|\bapple inc|intel|\bamd\b|nvidia|internet|website|html|java|python|\bcode\b|byte|\bbit\b|processor|video game|playstation|xbox|nintendo|pok[eé]mon|anime|manga|smartphone|android|\biphone|binary|algorithm|operating system|\bapi\b|\burl\b|e-?mail|server|\bos\b/i;
try { OTDB.token = localStorage.getItem('snowday-otdb') || ''; } catch (e) {}
function otdbDec(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
function otdbFill() {
  if (typeof fetch !== 'function' || isPhone || OTDB.busy || OTDB.pool.length >= 40) return;
  OTDB.busy = true;
  function done(retry) { OTDB.busy = false; if (retry) setTimeout(otdbFill, retry); }
  function getToken() {
    return fetch('https://opentdb.com/api_token.php?command=request').then(function (r) { return r.json(); })
      .then(function (d) { OTDB.token = d.token || ''; try { localStorage.setItem('snowday-otdb', OTDB.token); } catch (e) {} });
  }
  (OTDB.token ? Promise.resolve() : getToken()).then(function () {
    var cat = OTDB_CATS[OTDB.ci++ % OTDB_CATS.length];
    return fetch('https://opentdb.com/api.php?amount=12&type=multiple&encode=url3986&category=' + cat + (OTDB.token ? '&token=' + OTDB.token : ''));
  }).then(function (r) { return r.json(); }).then(function (d) {
    if (d.response_code === 0) {
      d.results.forEach(function (q) {
        if (otdbDec(q.difficulty) === 'hard') return;
        var row = [otdbDec(q.question), otdbDec(q.correct_answer)].concat(q.incorrect_answers.map(otdbDec));
        if (OTDB_SKIP.test(row.join(' '))) return;
        OTDB.pool.splice(Math.floor(Math.random() * (OTDB.pool.length + 1)), 0, row);   /* mix categories together */
      });
      done(OTDB.pool.length < 40 ? 6000 : 0);
    } else if (d.response_code === 1) done(6000);                                                /* category used up: next one */
    else if (d.response_code === 3 || d.response_code === 4) { OTDB.token = ''; done(6000); }   /* token expired or used up */
    else done(6000);                                                                             /* rate limited: try again */
  }).catch(function () { done(60000); });
}
setTimeout(otdbFill, 2000);

/* ---------------- Trivia (general + holiday movies) ---------------- */
function mkQ(r) { if (!Array.isArray(r)) return r; var o = shuffle(r.slice(1)); return { q: r[0], o: o, c: o.indexOf(r[1]) }; }
function triviaGame(o) {
  function more(n) {
    if (o.gen) return o.gen(n);
    if (!o.live) return pick(o.key, o.bank, n);
    /* about half from the live pool, half from our own hand-picked list */
    var nl = Math.min(OTDB.pool.length, Math.ceil(n / 2)), out = OTDB.pool.splice(0, nl).concat(pick(o.key, o.bank, n - nl));
    otdbFill(); return shuffle(out);
  }
  function ask(m) { var g = m.g; g.ph = 'ask'; g.ans = {}; g.t0 = Date.now(); setTimer(20, function () { reveal(m); }); }
  function reveal(m) {
    var g = m.g; if (g.ph !== 'ask') return; clearTimer();
    var q = g.qs[g.i]; g.ph = 'reveal';
    if (!g.tb) both(m, function (n) { if (g.ans[n] && g.ans[n].v === q.c) g.sc[n]++; });
    setTimer(5, function () { next(m); });
  }
  function next(m) {
    var g = m.g;
    if (g.tb) { if (g.tbWin) { finish(g.tbWin); return; } }
    else if (g.i === g.n - 1) {
      if (g.sc[m.a] !== g.sc[m.b]) { finish(g.sc[m.a] > g.sc[m.b] ? m.a : m.b); return; }
      g.tb = true;
    }
    g.i++;
    if (g.i >= g.qs.length) g.qs = g.qs.concat(more(5).map(mkQ));
    ask(m);
  }
  return {
    key: o.key, name: o.name, short: o.short, icon: o.icon, color: o.color, quick: o.quick || '3 questions instead of 5.',
    how: o.how || ['Five questions. You both answer on your phones.', 'You get 20 seconds per question.', 'Tied after five? Question 6 is a speed round: first right answer wins, and a wrong answer locks you out.'],
    win: o.win || 'Most correct answers out of 5 wins. A tie goes to the speed question.',
    init: function (m) { m.g = { qs: more(10).map(mkQ), i: 0, n: QK() ? 3 : 5, sc: scores(m), ans: {}, tb: false, tbWin: null }; ask(m); },
    act: function (m, n, t, v) {
      var g = m.g; v = +v;
      if (t !== 'ans' || g.ph !== 'ask' || !side(m, n) || g.ans[n] || !(v >= 0 && v < 4)) return;
      var q = g.qs[g.i]; g.ans[n] = { v: v, t: Date.now() - g.t0 };
      if (g.tb && v === q.c) { g.tbWin = n; reveal(m); return; }
      if (g.ans[m.a] && g.ans[m.b]) reveal(m);
    },
    podExtra: function (m, n) {
      var g = m.g; if (!g) return '';
      if (g.ph === 'ask') return g.ans[n] ? '<span class="chk">' + (g.tb ? '✖ locked out' : '✔ locked in') + '</span>' : '<span class="chk dim">thinking…</span>';
      var a = g.ans[n], q = g.qs[g.i]; return '<span class="chk">' + (a && a.v === q.c ? '✔ correct' : '✖') + '</span>';
    },
    tv: function (m) {
      var g = m.g, q = g.qs[g.i], rev = g.ph === 'reveal';
      var opts = q.o.map(function (t, j) {
        var cl = 'opt' + (rev ? (j === q.c ? ' ok' : ' no') : '');
        var who = rev ? [m.a, m.b].filter(function (n) { return g.ans[n] && g.ans[n].v === j; }).map(function (n) { return '<em class="' + side(m, n) + '">' + esc(n) + '</em>'; }).join('') : '';
        return '<div class="' + cl + '" data-k="o' + g.i + j + '" style="--i:' + j + '"><b>' + L4(j) + '</b><span>' + esc(t) + '</span>' + who + '</div>';
      }).join('');
      var msg = !rev ? 'Answer on your phones!' : g.tb ? (g.tbWin ? '⚡ ' + esc(g.tbWin) + ' got it first!' : 'Nobody got it — another speed question!') : '';
      return '<p class="qlbl' + (g.tb ? ' tb' : '') + '" data-k="ql' + g.i + '">' + (g.tb ? '⚡ Tiebreaker — SPEED ROUND! First right answer wins' : 'Question ' + (g.i + 1) + ' of ' + g.n) + '</p>' +
        (q.map ? '<div class="geoq"><div class="geobox" data-k="gm' + g.i + '">' + geoSVG(q.map) + '</div><div><h2 class="q" data-k="q' + g.i + '">' + esc(q.q) + '</h2><div class="opts one">' + opts + '</div></div></div><p class="gmsg">' + msg + '</p>' :
        '<h2 class="q" data-k="q' + g.i + '">' + esc(q.q) + '</h2><div class="opts">' + opts + '</div><p class="gmsg">' + msg + '</p>');
    },
    pub: function (m, n) {
      var g = m.g, q = g.qs[g.i], rev = g.ph === 'reveal';
      return { ph: g.ph, i: g.i, n: g.n, tb: g.tb, q: q.q + (q.map ? ' 👀 Look at the map on the TV.' : ''), o: q.o, c: rev ? q.c : -1, mine: g.ans[n] ? g.ans[n].v : null, sc: g.sc, tbWin: g.tbWin };
    },
    phone: function (gs, ctx) {
      var rev = gs.ph === 'reveal';
      var h = '<p class="qlbl' + (gs.tb ? ' tb' : '') + '">' + (gs.tb ? '⚡ Speed round!' : 'Question ' + (gs.i + 1) + ' of ' + gs.n) + ' <span class="timer" data-timer></span></p><p class="pq">' + esc(gs.q) + '</p>';
      if (!ctx.role) return h + (rev ? '<p>Answer: <b>' + esc(gs.o[gs.c]) + '</b></p>' : '<p class="dim">' + esc(ctx.a) + ' and ' + esc(ctx.b) + ' are answering…</p>');
      if (!rev && gs.mine == null) return h + '<div class="pbtns">' + gs.o.map(function (t, j) { return '<button class="opt" data-a="ga" data-v="ans:' + j + '"><b>' + L4(j) + '</b><span>' + esc(t) + '</span></button>'; }).join('') + '</div>';
      if (!rev) return h + '<div class="big-msg' + (gs.tb ? ' bad' : '') + '">' + (gs.tb ? '✖ Wrong — locked out' : 'Locked in: ' + L4(gs.mine)) + '</div><p class="dim">Waiting…</p>';
      var right = gs.mine === gs.c;
      return h + '<div class="big-msg ' + (right ? 'ok' : 'bad') + '" data-k="rv' + gs.i + '">' + (right ? 'Correct!' : gs.mine == null ? 'No answer' : 'Not quite') + '</div><p>Answer: <b>' + esc(gs.o[gs.c]) + '</b></p>' +
        (gs.tb ? '' : '<p class="dim">Score: ' + esc(ctx.a) + ' ' + gs.sc[ctx.a] + ' · ' + esc(ctx.b) + ' ' + gs.sc[ctx.b] + '</p>');
    }
  };
}

/* ---------------- Sketch Off (drawing) ---------------- */
var tvDrawQ = false;
function drawStrokes(cv, strokes) {
  if (!cv) return; var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  if (!r.width) return;
  if (cv.width !== Math.round(r.width * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
  var x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, r.width, r.height);
  x.lineCap = x.lineJoin = 'round'; x.lineWidth = Math.max(2, r.width / 100); x.strokeStyle = '#13203a';
  Object.keys(strokes || {}).forEach(function (id) {
    var s = strokes[id], pen = false; x.beginPath();
    for (var k = 0; k + 1 < s.length; k += 2) {
      if (s[k] == null || s[k + 1] == null) { pen = false; continue; }
      var px = s[k] / 1000 * r.width, py = s[k + 1] / 1000 * r.height;
      if (!pen) { x.moveTo(px, py); x.lineTo(px + .1, py); pen = true; } else x.lineTo(px, py);
    }
    x.stroke();
  });
}
function drawTV(m) { both(m, function (n) { drawStrokes(document.querySelector('canvas[data-cv="' + side(m, n) + '"]'), m.g.st[n]); }); }
function skVote(m) {
  var g = m.g; if (g.ph !== 'draw') return; clearTimer();
  g.voters = spectators(m);
  if (!g.voters.length) { g.ph = 'pick'; return; }
  g.ph = 'vote'; setTimer(30, function () { skTally(m); });
}
function skTally(m) {
  var g = m.g; if (g.ph !== 'vote') return; clearTimer();
  var c = scores(m); Object.keys(g.votes).forEach(function (k) { c[g.votes[k]]++; }); g.count = c;
  if (c[m.a] === c[m.b]) {
    if (g.rd >= SK_MAXOFF) { g.ph = 'pick'; g.tie = true; return; }
    g.ph = 'tie'; setTimer(5, function () { skRound(m, SK_OFF); }); return;
  }
  g.win = c[m.a] > c[m.b] ? m.a : m.b; g.ph = 'won';
  setTimer(5, function () { finish(g.win); });
}
var SK_DRAW = 60, SK_OFF = 15, SK_MAXOFF = 3; /* seconds to draw / seconds for a tie-break sketch off / most sketch offs before the host decides */
function skRound(m, secs) {
  var g = m.g; g.rd++; g.ph = 'draw'; g.st = {}; g.clr = {}; g.done = {}; g.votes = {}; g.count = null; g.order = shuffle([m.a, m.b]);
  if (g.rd > 0) g.prompt = pick('draw', DRAW, 1)[0];
  both(m, function (n) { g.st[n] = {}; g.clr[n] = 0; }); setTimer(secs, function () { skVote(m); });
}
var pad = null, padQ = false;
var SKETCH = {
  key: 'draw', name: 'Sketch Off', short: 'Sketch', icon: '✏️', color: '#ffb547',
  how: ['You both get the same holiday prompt.', 'Draw it on your phone. You have 60 seconds. Tap “I’m done” if you finish early.', 'The drawings show up as “Drawing 1” and “Drawing 2” in random order. Everyone watching votes for the better one without knowing who drew it.'],
  win: 'Most votes wins. A tied vote means a 15-second SKETCH OFF with a new prompt, then everyone votes again. If nobody else is here to vote, the host picks.',
  quick: '45 seconds to draw instead of 60.',
  init: function (m) { m.g = { prompt: pick('draw', DRAW, 1)[0], rd: -1 }; skRound(m, QK() ? 45 : SK_DRAW); },
  onDraw: function (m, n, d) {
    var g = m.g; if (g.ph !== 'draw' || !side(m, n)) return;
    if ((d.r || 0) !== g.rd) return;
    if (d.c !== g.clr[n]) { g.clr[n] = d.c; g.st[n] = {}; }
    if (!Array.isArray(d.p) || d.p.length > 400 || typeof d.s !== 'number' || d.s < 0 || d.s > 8000 || typeof d.id !== 'number') { schedule(); return; }
    var s = g.st[n][d.id] || (g.st[n][d.id] = []);
    d.p.forEach(function (v, j) { if (typeof v === 'number' && v >= 0 && v <= 1000) s[d.s + j] = v; });
    schedule();
    function schedule() { if (!tvDrawQ) { tvDrawQ = true; requestAnimationFrame(function () { tvDrawQ = false; if (S.m === m && S.view === 'game') drawTV(m); }); } }
  },
  act: function (m, n, t, v) {
    var g = m.g;
    if (t === 'done' && g.ph === 'draw' && side(m, n)) { g.done[n] = 1; if (g.done[m.a] && g.done[m.b]) skVote(m); }
    if (t === 'vote' && g.ph === 'vote' && g.voters.indexOf(n) >= 0 && (v === '0' || v === '1')) {
      g.votes[n] = g.order[+v]; if (Object.keys(g.votes).length >= g.voters.length) skTally(m);
    }
  },
  hostAct: function (m, a, v) {
    if (a === 'skend') skVote(m); if (a === 'sktally') skTally(m);
    if (a === 'skpick' && m.g.ph === 'pick' && (v === '0' || v === '1')) { var g = m.g; g.win = g.order[+v]; g.ph = 'won'; g.picked = true; setTimer(5, function () { finish(g.win); }); }
  },
  after: function (m) { drawTV(m); },
  podExtra: function (m, n) { var g = m.g; return g && g.ph === 'draw' && g.done[n] ? '<span class="chk">✔ done</span>' : g && g.ph === 'won' && g.count ? '<span class="chk">' + g.count[n] + (g.count[n] === 1 ? ' vote' : ' votes') + '</span>' : ''; },
  tv: function (m) {
    var g = m.g, msg = '';
    if (g.ph === 'draw') msg = '<div class="row c"><button class="btn alt sm" data-a="skend">Stop drawing now</button></div>';
    if (g.ph === 'vote') msg = '<p class="gmsg">Everyone else: vote on your phones! (' + Object.keys(g.votes).length + ' of ' + g.voters.length + ' voted)</p><div class="row c"><button class="btn alt sm" data-a="sktally">Close voting</button></div>';
    if (g.ph === 'tie') msg = '<p class="gmsg big" data-k="sktie' + g.rd + '">' + g.count[m.a] + '–' + g.count[m.b] + ' tie! ⚡ 15-second SKETCH OFF with a new prompt!</p>';
    if (g.ph === 'pick') msg = '<p class="gmsg">' + (g.tie ? 'Still tied! ' : '') + 'Host: which drawing wins?</p><div class="row c"><button class="btn" data-a="skpick" data-v="0">Drawing 1</button><button class="btn" data-a="skpick" data-v="1">Drawing 2</button></div>';
    if (g.ph === 'won') msg = '<p class="gmsg big" data-k="skw">' + esc(g.win) + '’s drawing wins' + (g.picked || !g.count ? '!' : ', ' + g.count[g.win] + ' to ' + g.count[other(m, g.win)] + '!') + '</p>';
    /* names stay hidden (and sides are shuffled) until the winner is decided, so nobody votes for a person */
    function col(n, i) { var sd = side(m, n), show = g.ph === 'won'; return '<div class="dcol ' + (show ? sd : 'anon') + (g.win === n ? ' won' : '') + '"><h3' + (show ? ' data-k="nm' + sd + '"' : '') + '>' + (show ? esc(n) : 'Drawing ' + (i + 1)) + '</h3><div class="cvbox"><canvas data-cv="' + sd + '"></canvas></div></div>'; }
    return (g.rd ? '<p class="qlbl tb" data-k="sko' + g.rd + '">⚡ SKETCH OFF' + (g.rd > 1 ? ' #' + g.rd : '') + ' — 15 seconds!</p>' : '') + '<p class="prompt" data-k="pr' + g.rd + '">Draw: <b>' + esc(g.prompt) + '</b></p><div class="dduo">' + col(g.order[0], 0) + col(g.order[1], 1) + '</div>' + msg;
  },
  pub: function (m, n) { var g = m.g; return { ph: g.ph, rd: g.rd, prompt: g.prompt, done: !!g.done[n], voter: !!(g.voters && g.voters.indexOf(n) >= 0), voted: g.votes[n] ? g.order.indexOf(g.votes[n]) : -1, win: g.ph === 'won' ? g.win : '' }; },
  phone: function (gs, ctx) {
    if (ctx.role) {
      if (gs.ph === 'tie') return '<div class="big-msg">It’s a tie!</div><p>Get ready: 15-second SKETCH OFF with a new prompt!</p>';
      if (gs.ph === 'draw' && !gs.done) return (gs.rd ? '<p class="qlbl tb">⚡ SKETCH OFF — draw fast!</p>' : '') + '<p>Draw: <b class="peek">' + esc(gs.prompt) + '</b> <span class="timer" data-timer></span></p><div class="cvbox pad"><canvas id="pad"></canvas></div><div class="row"><button class="btn alt" data-a="pclr">Clear</button><button class="btn" data-a="ga" data-v="done:1">I’m done</button></div>';
      if (gs.ph === 'draw') return '<div class="big-msg">✔ Done!</div><p class="dim">Waiting for the other artist…</p>';
      if (gs.ph === 'won') return '<div class="big-msg ' + (gs.win === ctx.me ? 'ok' : 'bad') + '">' + (gs.win === ctx.me ? 'Your drawing won!' : 'They liked the other one') + '</div>';
      return '<div class="big-msg">Pencils down!</div><p>' + (gs.ph === 'vote' ? 'The votes are coming in…' : 'The host is picking the winner.') + '</p>';
    }
    if (gs.ph === 'tie') return '<div class="big-msg">Tie vote!</div><p>15-second sketch off coming up — you’ll vote again.</p>';
    if (gs.ph === 'draw') return '<div class="big-msg">' + (gs.rd ? '⚡ Sketch off:' : 'They’re drawing:') + '</div><p class="peek">' + esc(gs.prompt) + '</p><p class="dim">Get ready to vote!</p>';
    if (gs.ph === 'vote' && gs.voter) return '<div class="big-msg">Which drawing is better?</div><p class="dim">Look at the TV, then vote. Names are revealed after.</p><div class="pbtns">' +
      [0, 1].map(function (i) { return '<button class="btn ' + (gs.voted === i ? '' : 'alt') + ' big" data-a="ga" data-v="vote:' + i + '">' + (gs.voted === i ? '✔ ' : '') + 'Drawing ' + (i + 1) + '</button>'; }).join('') + '</div>';
    return '<div class="big-msg">' + (gs.win ? esc(gs.win) + ' wins the vote!' : 'Watch the TV') + '</div>';
  },
  phoneAct: function (a) { if (a === 'pclr' && pad) { pad.clr++; pad.local = []; pad.pts = null; padRedraw(); padFlush(); } },
  phoneAfter: function (st) {
    var cv = document.getElementById('pad'); if (!cv) return;
    var rd = st.gs && st.gs.rd || 0;
    if (!pad || pad.key !== st.m.key || pad.rd !== rd) pad = { key: st.m.key, rd: rd, id: 0, clr: 0, local: [], pts: null };
    var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
    pad.cv = cv; padRedraw();
    cv.onpointerdown = function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} pad.id++; pad.pts = []; pad.local.push(pad.pts); padAdd(e); };
    cv.onpointermove = function (e) { if (pad.pts) { e.preventDefault(); padAdd(e); } };
    cv.onpointerup = cv.onpointercancel = function () { padFlush(); pad.pts = null; };
  }
};
function padRedraw() { if (!pad || !pad.cv) return; var o = {}; pad.local.forEach(function (s, i) { o[i] = s; }); drawStrokes(pad.cv, o); }
function padAdd(e) {
  var r = pad.cv.getBoundingClientRect();
  var X = Math.max(0, Math.min(1000, Math.round((e.clientX - r.left) / r.width * 1000))), Y = Math.max(0, Math.min(1000, Math.round((e.clientY - r.top) / r.height * 1000)));
  if (pad.pts.length > 7900) return; pad.pts.push(X, Y); padRedraw();
  if (!padQ) { padQ = true; setTimeout(function () { padQ = false; padFlush(); }, 45); }
}
function padFlush() {
  if (!pad) return; var p = pad.pts || pad.local[pad.local.length - 1] || [], s = Math.max(0, p.length - 200); s -= s % 2;
  send({ draw: { k: pad.key, r: pad.rd, id: pad.id, s: s, p: p.slice(s), c: pad.clr } });
}

/* ---------------- Holiday Hangman ---------------- */
var HG_MAX = 7;
function hgNew(m) { var g = m.g; g.w = pick('hang', HANG, 1)[0]; g.used = []; g.miss = 0; g.ph = 'play'; g.win = null; g.r = (g.r || 0) + 1; g.msg = g.turn + ' goes first.'; hgTurn(m); }
function hgTurn(m) { var g = m.g; setTimer(20, function () { g.msg = g.turn + ' ran out of time.'; g.turn = other(m, g.turn); hgTurn(m); }); }
function hgMask(g) { return g.w.split('').map(function (ch) { return /[A-Z]/.test(ch) && g.used.indexOf(ch) < 0 && g.ph === 'play' ? '' : ch; }); }
function hgMiss(m, msg) {
  var g = m.g; g.miss++; g.msg = msg;
  if (g.miss >= HG_MAX) { g.ph = 'melt'; g.msg = 'The snowman melted! New phrase coming…'; setTimer(5, function () { g.turn = other(m, g.turn); hgNew(m); }); return; }
  g.turn = other(m, g.turn); hgTurn(m);
}
function hgWin(m, n) {
  var g = m.g; g.ph = 'won'; g.win = n; g.sc[n]++;
  var over = g.sc[n] >= goal(m);   /* best of 3: first to solve 2 phrases (quick mode: 1) */
  g.msg = over ? n + ' wins the match, ' + g.sc[n] + ' to ' + g.sc[other(m, n)] + '!' : n + ' solved it! ' + n + ' leads ' + g.sc[n] + '–' + g.sc[other(m, n)] + '.';
  if (!over && g.sc[n] === g.sc[other(m, n)]) g.msg = n + ' solved it! Tied 1–1 — next phrase decides it.';
  setTimer(5, function () { if (over) finish(n); else { g.turn = other(m, n); hgNew(m); } });
}
function snowman(miss, melted) {
  function v(i) { return i >= miss ? '' : ' class="gone"'; }
  return '<svg viewBox="0 0 120 170" class="snowman' + (melted ? ' melted' : '') + '">' +
    '<ellipse cx="60" cy="162" rx="' + (30 + miss * 4) + '" ry="' + (4 + miss) + '" fill="#bfe6ff55"/>' +
    '<circle cx="60" cy="128" r="32" fill="#fff"/><circle cx="60" cy="80" r="24" fill="#fff"/><circle cx="60" cy="42" r="18" fill="#fff"/>' +
    '<g' + v(6) + '><circle cx="60" cy="74" r="3" fill="#13203a"/><circle cx="60" cy="86" r="3" fill="#13203a"/><circle cx="60" cy="118" r="3" fill="#13203a"/></g>' +
    '<g' + v(5) + '><path d="M84 78l26-14" stroke="#7a4a22" stroke-width="4" stroke-linecap="round"/></g>' +
    '<g' + v(4) + '><path d="M36 78l-26-14" stroke="#7a4a22" stroke-width="4" stroke-linecap="round"/></g>' +
    '<g' + v(3) + '><circle cx="53" cy="38" r="2.6" fill="#13203a"/><circle cx="67" cy="38" r="2.6" fill="#13203a"/></g>' +
    '<g' + v(2) + '><path d="M60 44l16 4-16 2z" fill="#ff8a2a"/></g>' +
    '<g' + v(1) + '><path d="M40 58h40v8H40z" fill="#ff5d73"/><path d="M66 62h8v22h-8z" fill="#ff5d73"/></g>' +
    '<g' + v(0) + '><path d="M42 26h36v4H42z" fill="#13203a"/><path d="M49 4h22v23H49z" fill="#13203a"/><path d="M49 20h22v4H49z" fill="#ff5d73"/></g></svg>';
}
function phraseTiles(mask, tag) {
  var words = [], cur = [];
  mask.forEach(function (ch, i) { if (ch === ' ') { words.push(cur); cur = []; } else cur.push([ch, i]); });
  words.push(cur);
  return '<div class="phrase">' + words.map(function (w) {
    return '<span class="pw2">' + w.map(function (t) { var shown = t[0] !== ''; return '<span class="tile' + (shown ? ' on' : '') + '"' + (shown ? ' data-k="' + tag + t[1] + '"' : '') + '>' + esc(t[0]) + '</span>'; }).join('') + '</span>';
  }).join('') + '</div>';
}
var HANGMAN = {
  key: 'hang', name: 'Holiday Hangman', short: 'Hangman', icon: '⛄', color: '#7fd7ff',
  how: ['You take turns guessing letters in the same hidden holiday phrase.', 'Right letter? Go again. Wrong letter? Your turn ends and the snowman melts a little.', 'On your turn you can try to solve the whole phrase instead. 20 seconds per turn.'],
  win: 'Best of 3: first to solve 2 phrases wins. Solve a phrase (or reveal its last letter) to take it. If the snowman melts, nobody scores and a new phrase starts.',
  quick: 'One phrase: solve it and you win.',
  init: function (m) { m.g = { turn: rnd([m.a, m.b]), sc: scores(m), goal: QK() ? 1 : 2 }; hgNew(m); },
  act: function (m, n, t, v) {
    var g = m.g; if (g.ph !== 'play' || n !== g.turn) return;
    if (t === 'letter') {
      var L = norm(v).charAt(0); if (!L || g.used.indexOf(L) >= 0) return;
      g.used.push(L);
      var cnt = g.w.split('').filter(function (c) { return c === L; }).length;
      if (!cnt) { hgMiss(m, 'No ' + L + '! ' + other(m, n) + '’s turn.'); return; }
      if (hgMask(g).indexOf('') < 0) { hgWin(m, n); return; }
      g.msg = n + ' found ' + cnt + ' ' + L + (cnt > 1 ? '’s' : '') + '! Go again.'; hgTurn(m);
    }
    if (t === 'solve') {
      if (norm(v) === norm(g.w)) { hgWin(m, n); return; }
      hgMiss(m, n + ' guessed “' + String(v).slice(0, 40) + '” — nope! ' + other(m, n) + '’s turn.');
    }
  },
  podExtra: function (m, n) { return m.g && m.g.ph === 'play' && m.g.turn === n ? '<span class="chk turn">▶ your turn</span>' : ''; },
  tv: function (m) {
    var g = m.g, mask = hgMask(g);
    var keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function (L) { var u = g.used.indexOf(L) >= 0; return '<span class="lk' + (u ? (g.w.indexOf(L) >= 0 ? ' hit' : ' miss') : '') + '">' + L + '</span>'; }).join('');
    return '<div class="hang"><div class="hgl">' + snowman(g.miss, g.ph === 'melt') + '<p class="dim c">Misses: ' + g.miss + ' of ' + HG_MAX + '</p></div><div class="hgr">' +
      '<p class="qlbl">Phrase ' + g.r + (g.goal > 1 ? ' · best of 3' : ' · solve it to win') + '</p>' + phraseTiles(mask, 'h' + g.r + '-') + '<div class="lks">' + keys + '</div><p class="gmsg" data-k="hm' + esc(g.msg) + '">' + esc(g.msg) + '</p></div></div>';
  },
  pub: function (m, n) { var g = m.g; return { ph: g.ph, mask: hgMask(g), used: g.used, turn: g.turn, msg: g.msg, miss: g.miss, win: g.win, sc: g.sc, goal: g.goal }; },
  phone: function (gs, ctx) {
    var mask = '<p class="pmask">' + gs.mask.map(function (c) { return c === '' ? '_' : c === ' ' ? '&nbsp;&nbsp;' : esc(c); }).join(' ') + '</p>';
    var sc = '<p class="dim">Score: ' + esc(ctx.a) + ' ' + gs.sc[ctx.a] + ' · ' + esc(ctx.b) + ' ' + gs.sc[ctx.b] + (gs.goal > 1 ? ' (best of 3)' : '') + '</p>';
    if (gs.ph === 'won') return mask + '<div class="big-msg ' + (gs.win === ctx.me ? 'ok' : '') + '">' + (gs.win === ctx.me ? 'You solved it!' : esc(gs.win) + ' solved it!') + '</div>' + sc;
    if (gs.ph === 'melt') return mask + '<div class="big-msg">The snowman melted!</div><p>New phrase coming…</p>' + sc;
    if (!ctx.role || gs.turn !== ctx.me) return mask + '<p class="dim">' + esc(gs.msg) + '</p><div class="big-msg">' + esc(gs.turn) + '’s turn</div>' + sc;
    var kb = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function (L) { return '<button class="key"' + (gs.used.indexOf(L) >= 0 ? ' disabled' : '') + ' data-a="ga" data-v="letter:' + L + '">' + L + '</button>'; }).join('');
    return mask + '<div class="big-msg ok pulse">Your turn! <span class="timer" data-timer></span></div><p class="dim">' + esc(gs.msg) + '</p><div class="kbd">' + kb + '</div>' +
      '<form data-t="solve" class="solve"><input id="solv" autocomplete="off" autocapitalize="characters" placeholder="Solve the phrase"><button class="btn alt">Solve</button></form>';
  }
};

/* ---------------- Flip Phrase ---------------- */
var FLIP_EVERY = 4; /* seconds between letter flips */
function flNew(m) { var g = m.g; g.w = pick('flip', FLIP, 1)[0]; g.shown = []; g.lock = {}; g.ph = 'play'; g.age = 0; g.stall = 0; g.n++; g.by = null; g.msg = 'A new letter flips every ' + FLIP_EVERY + ' seconds. Type your guess any time!'; }
function flMask(g) { return g.w.split('').map(function (ch, i) { return /[A-Z]/.test(ch) && g.shown.indexOf(i) < 0 && g.ph === 'play' ? '' : ch; }); }
var FLIPG = {
  key: 'flip', name: 'Flip Phrase', short: 'Flip', icon: '🔤', color: '#b69cff',
  how: ['A hidden holiday phrase is on the board.', 'A new letter flips over every 4 seconds. Type your guess on your phone whenever you think you know it.', 'A wrong guess locks you out for 3 seconds.'],
  win: 'First to solve 2 phrases wins.',
  quick: 'First to solve 1 phrase wins.',
  init: function (m) { m.g = { sc: scores(m), n: 0, goal: QK() ? 1 : 2 }; flNew(m); },
  tick: function (m) {
    var g = m.g; if (g.ph !== 'play') return;
    Object.keys(g.lock).forEach(function (k) { if (g.lock[k] > 0) g.lock[k]--; });
    g.age++;
    var hid = []; g.w.split('').forEach(function (ch, i) { if (/[A-Z]/.test(ch) && g.shown.indexOf(i) < 0) hid.push(i); });
    if (hid.length) { if (g.age % FLIP_EVERY === 0) g.shown.push(rnd(hid)); }
    else if (++g.stall >= 10) { g.ph = 'miss'; g.msg = 'Nobody typed it in time!'; setTimer(4, function () { flNew(m); }); }
  },
  act: function (m, n, t, v) {
    var g = m.g; if (t !== 'guess' || g.ph !== 'play' || !side(m, n) || g.lock[n] > 0) return;
    if (norm(v) === norm(g.w)) {
      g.sc[n]++; g.by = n; g.ph = 'got'; g.msg = n + ' got it!';
      setTimer(4, function () { if (g.sc[n] >= goal(m)) finish(n); else flNew(m); });
    } else { g.lock[n] = 3; g.msg = n + ' guessed “' + String(v).slice(0, 40) + '” — locked out for 3 seconds!'; }
  },
  podExtra: function (m, n) { var g = m.g; return g && g.lock[n] > 0 ? '<span class="chk bad">🔒 locked</span>' : ''; },
  tv: function (m) {
    var g = m.g;
    return '<p class="qlbl">Phrase ' + g.n + ' · first to ' + g.goal + '</p><div class="flipb">' + phraseTiles(flMask(g), 'f' + g.n + '-') + '</div><p class="gmsg' + (g.ph === 'got' ? ' big' : '') + '" data-k="fm' + esc(g.msg) + '">' + esc(g.msg) + '</p>';
  },
  pub: function (m, n) { var g = m.g; return { ph: g.ph, n: g.n, goal: g.goal, sc: g.sc, lock: g.lock[n] > 0, by: g.by, w: g.ph === 'play' ? '' : g.w }; },
  phone: function (gs, ctx) {
    var sc = '<p class="dim">Score: ' + esc(ctx.a) + ' ' + gs.sc[ctx.a] + ' · ' + esc(ctx.b) + ' ' + gs.sc[ctx.b] + ' (first to ' + gs.goal + ')</p>';
    if (gs.ph !== 'play') return '<div class="big-msg ' + (gs.by === ctx.me ? 'ok' : '') + '">' + (gs.by ? (gs.by === ctx.me ? 'You got it!' : esc(gs.by) + ' got it!') : 'Nobody got it') + '</div><p>' + esc(gs.w) + '</p>' + sc;
    if (!ctx.role) return '<div class="big-msg">Watch the board!</div>' + sc;
    return '<p class="qlbl">Phrase ' + gs.n + ' — watch the TV</p><form data-t="guess" data-keep><input id="flg" autocomplete="off" autocapitalize="characters" placeholder="Type the phrase"' + (gs.lock ? ' disabled' : '') + '><button class="btn"' + (gs.lock ? ' disabled' : '') + '>Guess</button></form>' +
      '<p class="sent">' + (gs.lock ? '🔒 Wrong — locked out for a few seconds' : '') + '</p>' + sc;
  }
};

/* ---------------- Snow Day Wordle ---------------- */
function judge(g, w) { var r = [0, 0, 0, 0, 0], cnt = {}, i; for (i = 0; i < 5; i++) { if (g[i] === w[i]) r[i] = 2; else cnt[w[i]] = (cnt[w[i]] || 0) + 1; } for (i = 0; i < 5; i++) { if (r[i] !== 2 && cnt[g[i]] > 0) { r[i] = 1; cnt[g[i]]--; } } return r; }
function wdNew(m) { var g = m.g; g.w = pick('word', WORDS, 1)[0].toLowerCase(); g.b = {}; both(m, function (n) { g.b[n] = { rows: [], done: 0, ok: 0, t: 0 }; }); g.t0 = Date.now(); g.ph = 'play'; g.r = (g.r || 0) + 1; setTimer(QK() ? 120 : 180, function () { wdEnd(m); }); }
function wdEnd(m) {
  var g = m.g; if (g.ph !== 'play') return; clearTimer();
  var A = g.b[m.a], B = g.b[m.b];
  if (!A.ok && !B.ok) { g.ph = 'again'; setTimer(5, function () { wdNew(m); }); return; }
  var w = A.ok !== B.ok ? (A.ok ? m.a : m.b) : A.rows.length !== B.rows.length ? (A.rows.length < B.rows.length ? m.a : m.b) : (A.t <= B.t ? m.a : m.b);
  g.ph = 'won'; g.win = w; setTimer(6, function () { finish(w); });
}
function secs(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
function wBoard(rows, letters, cur) {
  var h = '';
  for (var i = 0; i < 6; i++) {
    var row = rows[i]; h += '<div class="wrow">';
    for (var j = 0; j < 5; j++) {
      if (row) h += '<span class="tile t' + row.r[j] + '" data-k="w' + i + j + '" style="--i:' + j + '">' + (letters ? row.w[j] : '') + '</span>';
      else if (i === rows.length && cur != null) h += '<span class="tile' + (cur[j] ? ' typed' : '') + '">' + (cur[j] || '') + '</span>';
      else h += '<span class="tile"></span>';
    }
    h += '</div>';
  }
  return '<div class="board">' + h + '</div>';
}
function wStatus(b, ended) { return b.ok ? 'Solved in ' + b.rows.length + '! (' + secs(b.t) + ')' : b.done ? 'Out of guesses' : ended ? 'Didn’t finish' : 'Guess ' + (b.rows.length + 1) + ' of 6'; }
var wd = { key: '', cur: '', n: 0 };
var WORDLE = {
  key: 'word', name: 'Snow Day Wordle', short: 'Wordle', icon: '🟩', color: '#6fe3a7',
  how: ['You both get the same secret 5-letter word. Every word is holiday or winter themed!', 'Guess on your phone. Green = right letter, right spot. Yellow = in the word, wrong spot. Gray = not in the word.', 'You get 6 guesses and 3 minutes. The TV shows only your colors, never your letters.'],
  win: 'Solve it in fewer guesses. Same number of guesses? The faster time wins. If nobody solves it, you get a new word.',
  quick: '2 minutes instead of 3.',
  init: function (m) { m.g = {}; wdNew(m); },
  act: function (m, n, t, v) {
    var g = m.g; if (t !== 'wguess' || g.ph !== 'play' || !side(m, n)) return;
    var b = g.b[n]; v = String(v).toLowerCase(); if (b.done || !/^[a-z]{5}$/.test(v)) return;
    b.rows.push({ w: v, r: judge(v, g.w) });
    if (v === g.w) { b.ok = 1; b.done = 1; b.t = Date.now() - g.t0; }
    else if (b.rows.length >= 6) { b.done = 1; b.t = Date.now() - g.t0; }
    if (g.b[m.a].done && g.b[m.b].done) wdEnd(m);
  },
  tv: function (m) {
    var g = m.g, end = g.ph !== 'play';
    function col(n) { var b = g.b[n]; return '<div class="wcol ' + side(m, n) + (g.win === n ? ' won' : '') + '"><h3>' + esc(n) + '</h3>' + wBoard(b.rows, end) + '<p class="ws">' + wStatus(b, end) + '</p></div>'; }
    var msg = g.ph === 'again' ? 'Nobody got <b>' + g.w.toUpperCase() + '</b> — new word coming!' : g.ph === 'won' ? 'The word was <b>' + g.w.toUpperCase() + '</b> · ' + esc(g.win) + ' wins!' : 'Word ' + g.r + ' · 🎄 every word is holiday or winter themed · guess on your phones';
    return '<div class="wduo">' + col(m.a) + col(m.b) + '</div><p class="gmsg" data-k="wm' + g.ph + g.r + '">' + msg + '</p>';
  },
  pub: function (m, n) { var g = m.g, b = g.b[n]; return { ph: g.ph, r: g.r, rows: b ? b.rows : [], done: b ? b.done : 1, ok: b ? b.ok : 0, w: g.ph === 'play' ? '' : g.w, win: g.win || '' }; },
  phone: function (gs, ctx) {
    if (!ctx.role) return '<div class="big-msg">Wordle race!</div><p>Watch the colors fill in on the TV.</p>';
    var sig = ctx.me + gs.r; if (wd.key !== sig || wd.n !== gs.rows.length) { wd.key = sig; wd.n = gs.rows.length; wd.cur = ''; }
    if (gs.ph === 'won') return '<div class="big-msg ' + (gs.win === ctx.me ? 'ok' : 'bad') + '">' + (gs.win === ctx.me ? 'You win!' : esc(gs.win) + ' wins') + '</div><p>The word was <b>' + gs.w.toUpperCase() + '</b></p>' + wBoard(gs.rows, true);
    if (gs.ph === 'again') return '<div class="big-msg">Nobody got it!</div><p>It was <b>' + gs.w.toUpperCase() + '</b>. New word coming…</p>';
    if (gs.done) return wBoard(gs.rows, true) + '<div class="big-msg ' + (gs.ok ? 'ok' : '') + '">' + (gs.ok ? 'Solved in ' + gs.rows.length + '!' : 'Out of guesses') + '</div><p class="dim">Waiting for the other player…</p>';
    var st = {}; gs.rows.forEach(function (r) { for (var j = 0; j < 5; j++) { var c = r.w[j]; st[c] = Math.max(st[c] == null ? -1 : st[c], r.r[j]); } });
    var kb = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'].map(function (row) {
      return '<div class="kr">' + row.split('').map(function (c) {
        if (c === '+') return '<button class="key wide" data-a="wk" data-v="ENTER">Enter</button>';
        if (c === '-') return '<button class="key wide" data-a="wk" data-v="DEL">⌫</button>';
        return '<button class="key' + (st[c] != null ? ' k' + st[c] : '') + '" data-a="wk" data-v="' + c + '">' + c + '</button>';
      }).join('') + '</div>';
    }).join('');
    return '<p class="qlbl">Guess ' + (gs.rows.length + 1) + ' of 6 <span class="timer" data-timer></span></p><p class="dim">🎄 Hint: it’s a holiday or winter word</p>' + wBoard(gs.rows, true, wd.cur) + '<p class="sent">' + (wd.cur.length === 5 ? 'Tap Enter' : '') + '</p><div class="wkb">' + kb + '</div>';
  },
  phoneAct: function (a, v) {
    if (a !== 'wk') return;
    if (v === 'DEL') wd.cur = wd.cur.slice(0, -1);
    else if (v === 'ENTER') { if (wd.cur.length !== 5) return; sendAct('wguess', wd.cur); wd.cur = ''; wd.n = -1; }
    else if (wd.cur.length < 5) wd.cur += v;
    renderPhone(true);
  }
};

/* ---------------- The Estimator ---------------- */
var ES_SHOW = 15, ES_GUESS = 40; /* seconds the number-line result stays up / seconds to guess */
function esAsk(m) { var g = m.g; g.ph = 'ask'; g.ans = {}; g.pt = []; setTimer(ES_GUESS, function () { esReveal(m); }); }
function esReveal(m) {
  var g = m.g; if (g.ph !== 'ask') return; clearTimer();
  var q = g.qs[g.i], d = {}; both(m, function (n) { d[n] = g.ans[n] == null ? Infinity : Math.abs(g.ans[n] - q.a); });
  g.tie = d[m.a] === d[m.b] && isFinite(d[m.a]);
  g.pt = d[m.a] < d[m.b] ? [m.a] : d[m.b] < d[m.a] ? [m.b] : [];
  g.pt.forEach(function (n) { g.sc[n]++; });
  g.ph = 'reveal'; setTimer(ES_SHOW, function () { esNext(m); });
}
function esNext(m) {
  var g = m.g, A = g.sc[m.a], B = g.sc[m.b];
  if (Math.max(A, B) >= goal(m) && A !== B) { finish(A > B ? m.a : m.b); return; }
  g.i++; if (g.i >= g.qs.length) g.qs = g.qs.concat(pick('est', EST, 5)); esAsk(m);
}
var ESTIMATOR = {
  key: 'est', name: 'The Estimator', short: 'Estimate', icon: '📏', color: '#ffe066',
  how: ['You get a question about how long, tall, heavy or big something is.', 'You both type your best guess on your phone. You have 40 seconds.', 'Closest guess gets a point. A tie scores nothing for either of you.'],
  win: 'First to 2 points wins.',
  quick: 'First to 1 point wins.',
  init: function (m) { m.g = { qs: pick('est', EST, 8), i: 0, sc: scores(m), ans: {}, pt: [], goal: QK() ? 1 : 2 }; esAsk(m); },
  act: function (m, n, t, v) {
    var g = m.g; v = +v; if (t !== 'est' || g.ph !== 'ask' || !side(m, n) || g.ans[n] != null || !isFinite(v)) return;
    g.ans[n] = v; if (g.ans[m.a] != null && g.ans[m.b] != null) esReveal(m);
  },
  hostAct: function (m, a) { if (a === 'esnext' && m.g.ph === 'reveal') { clearTimer(); esNext(m); } },
  podExtra: function (m, n) { var g = m.g; return g && g.ph === 'ask' ? (g.ans[n] != null ? '<span class="chk">✔ locked in</span>' : '<span class="chk dim">thinking…</span>') : ''; },
  tv: function (m) {
    var g = m.g, q = g.qs[g.i], h = '<p class="qlbl" data-k="eq' + g.i + '">Question ' + (g.i + 1) + ' · first to ' + g.goal + '</p><h2 class="q" data-k="eqq' + g.i + '">' + esc(q.q) + '</h2><p class="unit">Answer in <b>' + esc(q.u) + '</b></p>';
    if (g.ph === 'ask') return h + '<p class="gmsg">Lock in your guess on your phones!</p>';
    var vals = [q.a]; both(m, function (n) { if (g.ans[n] != null) vals.push(g.ans[n]); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * .12 || Math.max(1, Math.abs(hi) * .2);
    lo -= pad; hi += pad;
    function x(v) { return ((v - lo) / (hi - lo) * 100).toFixed(2); }
    var marks = '<div class="mk ans" data-k="ea' + g.i + '" style="--x:' + x(q.a) + '%"><b>' + fmt(q.a) + '</b><small>actual</small></div>';
    both(m, function (n) {
      var v = g.ans[n]; if (v == null) return;
      marks += '<div class="mk ' + side(m, n) + (g.pt.indexOf(n) >= 0 ? ' pt' : '') + '" data-k="e' + side(m, n) + g.i + '" style="--x:' + x(v) + '%"><b>' + fmt(v) + '</b><small>' + esc(n) + ' · off by ' + fmt(Math.abs(v - q.a)) + '</small></div>';
    });
    var who = g.pt.length ? esc(g.pt[0]) + ' was closer! +1' : g.tie ? 'A tie — no point for either player.' : 'Nobody answered.';
    return h + '<div class="nline">' + marks + '</div><p class="gmsg big" data-k="ew' + g.i + '">' + who + '</p><div class="row c"><button class="btn alt sm" data-a="esnext" data-auto>Next question</button></div>';
  },
  pub: function (m, n) { var g = m.g, q = g.qs[g.i], rev = g.ph === 'reveal'; return { ph: g.ph, i: g.i, q: q.q, u: q.u, mine: g.ans[n] == null ? null : g.ans[n], a: rev ? q.a : null, pt: rev ? g.pt : [], sc: g.sc }; },
  phone: function (gs, ctx) {
    var h = '<p class="pq">' + esc(gs.q) + '</p>', sc = '<p class="dim">Score: ' + esc(ctx.a) + ' ' + gs.sc[ctx.a] + ' · ' + esc(ctx.b) + ' ' + gs.sc[ctx.b] + '</p>';
    if (gs.ph === 'reveal') return h + '<div class="big-msg ' + (gs.pt.indexOf(ctx.me) >= 0 ? 'ok' : '') + '" data-k="er' + gs.i + '">' + fmt(gs.a) + ' ' + esc(gs.u) + '</div>' + (ctx.role ? '<p>' + (gs.pt.indexOf(ctx.me) >= 0 ? 'You get the point!' : gs.pt.length ? 'They were closer.' : 'No point this time.') + '</p>' : '') + sc;
    if (!ctx.role) return h + '<p class="dim">Make your own guess in your head!</p>';
    if (gs.mine != null) return h + '<div class="big-msg">Locked in: ' + fmt(gs.mine) + ' ' + esc(gs.u) + '</div><p class="dim">Waiting…</p>';
    return h + '<p class="qlbl"><span class="timer" data-timer></span></p><form data-t="est" data-num><input id="estv" type="number" inputmode="decimal" step="any" placeholder="Your guess"><span class="unit">' + esc(gs.u) + '</span><button class="btn">Lock in</button></form>' + sc;
  }
};

/* ---------------- The Price Is Right ---------------- */
var PR_SHOW = 12, PR_GUESS = 30;   /* seconds the result stays up / seconds to bid */
function money(v) { v = +v; return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function prAsk(m) { var g = m.g; g.ph = 'ask'; g.ans = {}; g.pt = []; g.why = ''; setTimer(PR_GUESS, function () { prReveal(m); }); }
function prReveal(m) {
  var g = m.g; if (g.ph !== 'ask') return; clearTimer();
  var q = g.qs[g.i], ok = {};
  both(m, function (n) { ok[n] = g.ans[n] != null && g.ans[n] <= q.a; });   /* only bids at or under the price count */
  var A = m.a, B = m.b;
  if (ok[A] && ok[B]) g.pt = g.ans[A] > g.ans[B] ? [A] : g.ans[B] > g.ans[A] ? [B] : [];
  else g.pt = ok[A] ? [A] : ok[B] ? [B] : [];
  g.why = g.pt.length ? '' : ok[A] && ok[B] ? 'Same bid! No point.' : (g.ans[A] == null && g.ans[B] == null) ? 'Nobody bid.' : 'Everyone went over! No point.';
  g.pt.forEach(function (n) { g.sc[n]++; });
  g.ph = 'reveal'; setTimer(PR_SHOW, function () { prNext(m); });
}
function prNext(m) {
  var g = m.g, A = g.sc[m.a], B = g.sc[m.b];
  if (Math.max(A, B) >= goal(m) && A !== B) { finish(A > B ? m.a : m.b); return; }
  g.i++; if (g.i >= g.qs.length) g.qs = g.qs.concat(pick('price', PRICES, 5)); prAsk(m);
}
var PRICEGAME = {
  key: 'price', name: 'The Price Is Right', short: 'Price', icon: '💰', color: '#ff8f6b',
  how: ['An item comes up on the TV.', 'You both bid what you think it costs, on your phone. You have 30 seconds.', 'Closest bid WITHOUT GOING OVER gets the point. Over the price? Your bid doesn’t count.'],
  win: 'First to 2 points wins. If you both go over, or bid the same, nobody scores.',
  quick: 'First to 1 point wins.',
  init: function (m) { m.g = { qs: pick('price', PRICES, 8), i: 0, sc: scores(m), ans: {}, pt: [], goal: QK() ? 1 : 2 }; prAsk(m); },
  act: function (m, n, t, v) {
    var g = m.g; v = Math.round(+v * 100) / 100; if (t !== 'bid' || g.ph !== 'ask' || !side(m, n) || g.ans[n] != null || !isFinite(v) || v < 0) return;
    g.ans[n] = v; if (g.ans[m.a] != null && g.ans[m.b] != null) prReveal(m);
  },
  hostAct: function (m, a) { if (a === 'prnext' && m.g.ph === 'reveal') { clearTimer(); prNext(m); } },
  podExtra: function (m, n) { var g = m.g; return g && g.ph === 'ask' ? (g.ans[n] != null ? '<span class="chk">✔ bid in</span>' : '<span class="chk dim">thinking…</span>') : ''; },
  tv: function (m) {
    var g = m.g, q = g.qs[g.i];
    var h = '<p class="qlbl" data-k="pq' + g.i + '">Item ' + (g.i + 1) + ' · first to ' + g.goal + ' · closest without going over</p><div class="pritem" data-k="pi' + g.i + '"><span class="prico">' + q.i + '</span><div><h2 class="q">' + esc(q.q) + '</h2><p class="dim">' + esc(q.d) + '</p></div></div>';
    if (g.ph === 'ask') return h + '<p class="gmsg">Bid on your phones!</p>';
    function bid(n) {
      var v = g.ans[n], over = v != null && v > q.a;
      return '<div class="prbid ' + side(m, n) + (g.pt.indexOf(n) >= 0 ? ' win' : '') + (over ? ' over' : '') + '" data-k="pb' + side(m, n) + g.i + '"><small>' + esc(n) + '</small><b>' + (v == null ? '—' : money(v)) + '</b><em>' + (v == null ? 'no bid' : over ? 'OVER!' : g.pt.indexOf(n) >= 0 ? '★ closest' : 'under') + '</em></div>';
    }
    var who = g.pt.length ? esc(g.pt[0]) + ' gets the point!' : g.why;
    return h + '<div class="prrow">' + bid(m.a) + '<div class="prprice" data-k="pp' + g.i + '"><small>Actual price</small><b>' + money(q.a) + '</b></div>' + bid(m.b) + '</div>' +
      '<p class="gmsg big" data-k="pw' + g.i + '">' + who + '</p><div class="row c"><button class="btn alt sm" data-a="prnext" data-auto>Next item</button></div>';
  },
  pub: function (m, n) { var g = m.g, q = g.qs[g.i], rev = g.ph === 'reveal'; return { ph: g.ph, i: g.i, q: q.q, d: q.d, ic: q.i, mine: g.ans[n] == null ? null : g.ans[n], a: rev ? q.a : null, pt: rev ? g.pt : [], why: g.why, sc: g.sc }; },
  phone: function (gs, ctx) {
    var h = '<p class="pq">' + gs.ic + ' ' + esc(gs.q) + '</p><p class="dim">' + esc(gs.d) + '</p>', sc = '<p class="dim">Score: ' + esc(ctx.a) + ' ' + gs.sc[ctx.a] + ' · ' + esc(ctx.b) + ' ' + gs.sc[ctx.b] + '</p>';
    if (gs.ph === 'reveal') {
      var mine = gs.mine != null && ctx.role ? '<p>You bid ' + money(gs.mine) + (gs.mine > gs.a ? ' — over!' : '') + '</p>' : '';
      return h + '<div class="big-msg ' + (gs.pt.indexOf(ctx.me) >= 0 ? 'ok' : '') + '" data-k="pr' + gs.i + '">' + money(gs.a) + '</div>' + mine + (ctx.role ? '<p>' + (gs.pt.indexOf(ctx.me) >= 0 ? 'You get the point!' : gs.pt.length ? 'They get the point.' : esc(gs.why)) + '</p>' : '') + sc;
    }
    if (!ctx.role) return h + '<p class="dim">Make your own guess in your head!</p>';
    if (gs.mine != null) return h + '<div class="big-msg">Your bid: ' + money(gs.mine) + '</div><p class="dim">Waiting…</p>';
    return h + '<p class="qlbl"><span class="timer" data-timer></span></p><p class="dim">Closest without going over wins!</p><form data-t="bid" data-num><span class="unit">$</span><input id="prv" type="number" inputmode="decimal" step="any" min="0" placeholder="Your bid"><button class="btn">Bid</button></form>' + sc;
  }
};

/* ---------------- Where in the World? (geography) ---------------- */
var GEO_C = {   /* country targets by region (name as in the map data → name shown) */
  eu: 'France,Germany,Italy,Spain,Portugal,United Kingdom,Ireland,Norway,Sweden,Finland,Iceland,Poland,Greece,Ukraine,Switzerland,Austria,Netherlands,Denmark,Czechia,Hungary,Romania,Belgium,Croatia,Bulgaria,Russia',
  as: 'China,India,Japan,Mongolia,Thailand,Vietnam,Indonesia,Philippines,South Korea,North Korea,Pakistan,Kazakhstan,Malaysia,Sri Lanka,Nepal,Myanmar,Bangladesh,Cambodia,Taiwan',
  me: 'Saudi Arabia,Iran,Iraq,Israel,Turkey,Syria,Afghanistan,Yemen,Oman,Jordan,United Arab Emirates',
  af: 'Egypt,South Africa,Nigeria,Kenya,Ethiopia,Madagascar,Morocco,Algeria,Libya,Somalia,Dem. Rep. Congo,Tanzania,Ghana,Sudan,Angola,Namibia,Mali,Chad',
  na: 'United States of America,Canada,Mexico,Cuba,Greenland,Panama,Guatemala,Costa Rica,Nicaragua,Honduras,Jamaica,Haiti',
  sa: 'Brazil,Argentina,Chile,Peru,Colombia,Venezuela,Bolivia,Ecuador,Uruguay,Paraguay',
  oc: 'Australia,New Zealand,Papua New Guinea'
};
var GEO_SHOW = { 'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', 'United Arab Emirates': 'UAE' };
var GEO_S = {};   /* (US states were tried and taken out: countries only) */
var GEO_NEXT = { eu: 'me', me: 'as', as: 'me', af: 'me', na: 'sa', sa: 'na', oc: 'as' };
var GEO_Q = [];
(function () {
  function add(t, groups) { Object.keys(groups).forEach(function (r) { groups[r].split(',').forEach(function (n) { GEO_Q.push({ q: t + n, t: t, id: n, r: r }); }); }); }
  add('c', GEO_C);
})();
function geoName(t, id) { return t === 'c' ? GEO_SHOW[id] || id : id; }
function geoGen(n) {
  var qs = pick('geoc', GEO_Q, n);
  return qs.map(function (x) {
    var src = x.t === 'c' ? GEO_C : GEO_S;
    var same = src[x.r].split(',').filter(function (n) { return n !== x.id; });
    var wrong = shuffle(same).slice(0, 3);
    if (wrong.length < 3) wrong = wrong.concat(shuffle(src[GEO_NEXT[x.r]].split(',')).slice(0, 3 - wrong.length));
    var o = shuffle([x.id].concat(wrong)).map(function (n) { return geoName(x.t, n); });
    return { q: x.t === 'c' ? 'Which country is highlighted?' : 'Which US state is highlighted?', o: o, c: o.indexOf(geoName(x.t, x.id)), map: { t: x.t, id: x.id } };
  });
}
/* decode the delta-packed outlines once, with a bounding box per ring */
var GEOD = null;
function geoData() {
  if (GEOD || typeof GEO === 'undefined') return GEOD;
  GEOD = { c: {}, s: {} };
  ['c', 's'].forEach(function (t) {
    if (!GEO[t]) return;
    var Q = t === 'c' ? 20 : 40;
    Object.keys(GEO[t]).forEach(function (n) {
      GEOD[t][n] = GEO[t][n].map(function (r) {
        var x = 0, y = 0, pts = [], b = [1e9, 1e9, -1e9, -1e9];
        for (var i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; var X = x / Q, Y = y / Q; pts.push(X, Y); if (X < b[0]) b[0] = X; if (Y < b[1]) b[1] = Y; if (X > b[2]) b[2] = X; if (Y > b[3]) b[3] = Y; }
        return { p: pts, b: b, cx: (b[0] + b[2]) / 2 };
      });
    });
  });
  return GEOD;
}
function geoSVG(map) {
  var D = geoData(); if (!D || !D[map.t][map.id]) return '<div class="geomiss">🗺️</div>';
  var tr = D[map.t][map.id];
  /* centre on the target's biggest piece, then fit the whole target (pieces far away, like Alaska's islands, are ignored) */
  var big = tr.slice().sort(function (a, b) { return (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]); })[0];
  var lon0 = big.cx, lat0 = (big.b[1] + big.b[3]) / 2;
  function sh(r) { return Math.round((r.cx - lon0) / 360) * 360; }   /* keep each ring on the near side of the date line */
  var bb = [1e9, 1e9, -1e9, -1e9];
  tr.forEach(function (r) { var s = sh(r); if (Math.abs(r.cx - s - lon0) > 40 || Math.abs((r.b[1] + r.b[3]) / 2 - lat0) > 30) return; bb = [Math.min(bb[0], r.b[0] - s), Math.min(bb[1], r.b[1]), Math.max(bb[2], r.b[2] - s), Math.max(bb[3], r.b[3])]; });
  lat0 = (bb[1] + bb[3]) / 2;
  var k = Math.cos(Math.max(-70, Math.min(70, lat0)) * Math.PI / 180);
  var w = (bb[2] - bb[0]) * k, h = bb[3] - bb[1], cxp = ((bb[0] + bb[2]) / 2 - lon0) * k, cyp = -lat0;
  var minSpan = map.t === 'c' ? 20 : 9, A = 1.6;                    /* view is 16:10; small places still show their neighbours */
  var vh = Math.max(h * 2.8, w * 2.8 / A, minSpan), vw = vh * A;
  var x0 = cxp - vw / 2, y0 = cyp - vh / 2;
  var sc = 1000 / vw;
  function path(r) {
    var s = sh(r), d = '', p = r.p;
    for (var i = 0; i < p.length; i += 2) d += (i ? 'L' : 'M') + (((p[i] - s - lon0) * k - x0) * sc).toFixed(1) + ' ' + ((-p[i + 1] - y0) * sc).toFixed(1);
    return d + 'Z';
  }
  function vis(r) { var s = sh(r), L = (r.b[0] - s - lon0) * k, R = (r.b[2] - s - lon0) * k; return R > x0 && L < x0 + vw && -r.b[1] > y0 && -r.b[3] < y0 + vh; }
  var land = '', hi = '';
  ['c', 's'].forEach(function (t) {
    if (t === 's' && map.t !== 's') return;
    Object.keys(D[t]).forEach(function (n) {
      if (t === 'c' && map.t === 's' && n === 'United States of America') return;   /* states replace the US outline */
      var isT = t === map.t && n === map.id;
      D[t][n].forEach(function (r) { if (!vis(r)) return; if (isT) hi += path(r); else land += path(r); });
    });
  });
  return '<svg class="geomap" viewBox="0 0 1000 625" preserveAspectRatio="xMidYMid slice"><rect width="1000" height="625" class="sea"/>' +
    '<path class="land" d="' + land + '"/><path class="tgt" d="' + hi + '"/></svg>';
}

/* ---------------- the wheel ---------------- */
var GAMES = [
  triviaGame({ key: 'trivia', name: 'General Trivia', short: 'Trivia', icon: '❓', color: '#ff5d73', bank: TRIVIA, live: true }),
  triviaGame({ key: 'movies', name: 'Holiday Movie Trivia', short: 'Movies', icon: '🎬', color: '#f7a8ff', bank: MOVIES }),
  SKETCH, HANGMAN, FLIPG, WORDLE, ESTIMATOR, PRICEGAME,
  triviaGame({ key: 'geo', name: 'Where in the World?', short: 'Maps', icon: '🌍', color: '#4dd4b0', gen: geoGen, quick: '3 maps instead of 5.',
    how: ['A country lights up on a map on the TV.', 'Pick its name on your phone. Five maps, 20 seconds each.', 'Tied after five? Map 6 is a speed round: first right answer wins, and a wrong answer locks you out.'],
    win: 'Most correct out of 5 wins. A tie goes to the speed round.' })
];
var GAME = {}; GAMES.forEach(function (g) { GAME[g.key] = g; });
