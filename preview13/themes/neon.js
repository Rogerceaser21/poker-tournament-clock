/* PREVIEW 10 theme: NEON ARCADE. Motion layer, made from the approved mock-up (poker-looks/neon/src/look.js).
   Display only: never changes what the app saves, times or plays. Hooks (installed once, stand down while another theme
   is on): renderSeats (a tube colour per seat), syncBankUI (rebuy / bust banners, pot count-up), presentation.onChange
   (the level slam), phones.showEmoji (ring + sparks on top of the app's own float-up). The 3D stage (neon-3d.js,
   three.js: moving grid floor, stars, floating chips) loads on first use unless Effects = Off; without it a static SVG
   grid shows. */
(function(){
  'use strict';
  const NAME = 'neon';
  const on = () => themes.current === NAME;
  const G = themes.anim();
  const $ = (id) => document.getElementById(id);
  const noop = { surge(){}, rebuy(){}, bust(){}, emoji(){}, wake(){} };
  let fx3 = null, fx3P = null;
  const f3 = () => (fx3 && on() ? fx3 : noop);

  /* ---------- persistent stage + fx elements (made on first entry, never torn down) ---------- */
  let stage = null, fxl, banner, flash, rings, chipPool = [];
  function build(){
    if (stage) return;
    stage = document.createElement('div'); stage.id = 'nxStage';
    stage.innerHTML = '<div id="nxStars"></div><div id="nxHorizon"></div><div id="nxFloor"></div>';
    let l = '';
    for (let k = -30; k <= 30; k++){ l += '<line x1="' + (500 + k * 6) + '" y1="0" x2="' + (500 + k * 95) + '" y2="400"/>'; }
    for (let i = 0; i < 18; i++){ const y = 400 / (1 + i * .55); l += '<line x1="-2000" y1="' + y.toFixed(1) + '" x2="3000" y2="' + y.toFixed(1) + '" stroke-opacity="' + Math.min(1, y / 120).toFixed(2) + '"/>'; }
    stage.querySelector('#nxFloor').innerHTML = '<svg viewBox="0 0 1000 400" preserveAspectRatio="none"><defs><linearGradient id="nxFade" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#07030f" stop-opacity=".9"/><stop offset=".35" stop-color="#07030f" stop-opacity="0"/></linearGradient></defs>' +
      '<rect width="1000" height="400" fill="#0a0418"/><g stroke="#ff2bd6" stroke-width="1.6">' +
      l.replace(/<line /g, '<line vector-effect="non-scaling-stroke" ') + '</g><rect width="1000" height="400" fill="url(#nxFade)"/></svg>';
    themes.layer(NAME, 'back').appendChild(stage);
    fxl = document.createElement('div'); fxl.id = 'nxFx';
    fxl.innerHTML = '<div id="nxFlash"></div><div class="nx-ring" id="nxRing0"></div><div class="nx-ring m" id="nxRing1"></div>' +
      '<div id="nxBanner" class="l"><span class="t"></span><span class="s"></span><span class="p"></span></div>';
    const CHIP_COLORS = ['#22f2ff', '#ff2bd6', '#b4ff39', '#ffbb2e'];
    for (let i = 0; i < 26; i++){ const c = document.createElement('i'); c.className = 'nx-chip'; c.style.setProperty('--k', CHIP_COLORS[i % 4]); fxl.appendChild(c); chipPool.push(c); }
    /* PREVIEW 11: the GAME START deal (persistent pool, switched by transform / opacity only) */
    const deal = document.createElement('div'); deal.id = 'nxDeal';
    let dh = '<i class="nx-pot-ring"></i><i class="nx-pot-ring c"></i>';
    const SUITS = ['♠', '♥', '♦', '♣'];
    for (let i = 0; i < 10; i++) dh += '<i class="nx-card k' + (i % 4) + '"><b class="sym">' + SUITS[i % 4] + '</b></i><i class="nx-spark k' + (i % 4) + '"></i>';
    dh += '<div id="nxSign"><span class="a">SHUFFLE UP</span><span class="b">&amp; DEAL</span></div>';   /* last = on top of the cards */
    deal.innerHTML = dh; fxl.appendChild(deal);
    themes.layer(NAME, 'front').appendChild(fxl);
    banner = fxl.querySelector('#nxBanner'); flash = fxl.querySelector('#nxFlash'); rings = [fxl.querySelector('#nxRing0'), fxl.querySelector('#nxRing1')];
  }

  /* ---------- seats: one neon colour per seat ---------- */
  const KS = ['nx-k0', 'nx-k1', 'nx-k2', 'nx-k3'];
  function decorateSeats(){ document.querySelectorAll('#pokerTable .seat[data-seat]').forEach(s => { s.classList.remove(...KS); s.classList.add('nx-k' + (+s.dataset.seat % 4)); }); }
  const _renderSeats = renderSeats;
  renderSeats = function(){ const r = _renderSeats.apply(this, arguments); if (on()) decorateSeats(); return r; };

  /* ---------- watch the bank: rebuys (pot up) and busts (chips to 0); the snapshot always follows ---------- */
  let prev = null;
  const snap = () => { prev = { n: playerCount(), chips: bank.chips.slice(), buy: bank.buyins.slice() }; };
  snap();
  const _sync = syncBankUI;
  syncBankUI = function(){
    const oldPot = prev.buy.reduce((a, b) => a + (Number(b) || 0), 0);
    const r = _sync.apply(this, arguments);
    if (!on()){ snap(); return r; }
    try { diff(oldPot); fit(); } catch (e) { console.warn('neon', e); }
    return r;
  };
  function diff(oldPot){
    const n = playerCount();
    if (n !== prev.n){ snap(); return; }
    const busts = [], rebuys = [];
    for (let i = 0; i < n; i++){
      if (prev.chips[i] > 0 && !(bank.chips[i] > 0)) busts.push(i);
      if ((Number(bank.buyins[i]) || 0) > (Number(prev.buy[i]) || 0)) rebuys.push(i);
    }
    snap();
    const pot = potTotal();
    if (pot !== oldPot) countPot(oldPot, pot);
    if (rebuys.length) onRebuy(rebuys[0], oldPot, pot);
    else if (busts.length) onBust(busts[0]);
    busts.forEach(flickerOut);
  }
  let potTw = null;
  function countPot(from, to){
    if (potTw) potTw.kill();
    const o = { v: from }, paint = v => { const t = fmtMoney(Math.round(v));
      document.querySelectorAll('[data-pot-amount]').forEach(el => { if (el !== document.activeElement) el.textContent = t; });
      const bp = banner.querySelector('.p'); if (bp.dataset.pot) bp.textContent = 'POT AED ' + t; };
    potTw = G.to(o, { v: to, duration: 1.4, ease: 'power2.out', onUpdate(){ paint(o.v); }, onComplete(){ paint(potTotal()); } });
    const amt = document.querySelector('#pokerTable .pot-amount');
    if (amt && activeSlide() && activeSlide().dataset.slide === '1') G.fromTo(amt, { scale: 1.25 }, { scale: 1, duration: .7, ease: 'elastic.out(1,.4)', clearProps: 'transform' });
  }
  function activeSlide(){ return presentation.slides[presentation.current]; }
  function flickerOut(i){
    const s = activeSlide();
    const el = s && s.querySelector('.chip-strip .cs-pl[data-player="' + i + '"]');
    if (el){ el.classList.remove('nx-busting'); void el.offsetWidth; el.classList.add('nx-busting'); }
  }

  /* ---------- banner (REBUY! / BUSTED) ---------- */
  let bannerTl = null;
  function showBanner(kind, title, sub, potFrom){
    banner.className = kind;
    banner.querySelector('.t').textContent = title;
    banner.querySelector('.s').textContent = sub;
    const p = banner.querySelector('.p');
    if (potFrom != null){ p.dataset.pot = '1'; p.textContent = 'POT AED ' + fmtMoney(potFrom); } else { delete p.dataset.pot; p.textContent = ''; }
    if (bannerTl) bannerTl.kill();
    bannerTl = G.timeline()
      .fromTo(banner, { opacity: 0, scale: 2.4 }, { opacity: 1, scale: 1, duration: .38, ease: 'back.out(2.2)' })
      .to(banner, { opacity: .35, duration: .04 }, '+=.08').to(banner, { opacity: 1, duration: .04 })
      .to(banner, { opacity: .5, duration: .04 }, '+=.06').to(banner, { opacity: 1, duration: .04 })
      .to(banner, { opacity: 0, scale: .94, duration: .35, ease: 'power2.in' }, '+=1.35');
  }

  /* ---------- flash + shockwave ---------- */
  function shock(x, y, colors){
    rings.forEach((r, k) => {
      r.className = 'nx-ring ' + (colors[k] || '');
      G.killTweensOf(r);
      G.fromTo(r, { x, y, scale: .1, opacity: 1 }, { scale: 2.8, opacity: 0, duration: 1.05 + k * .15, delay: k * .1, ease: 'expo.out' });
    });
  }
  function doFlash(peak){ G.killTweensOf(flash); G.fromTo(flash, { opacity: peak }, { opacity: 0, duration: .32, ease: 'power2.out' }); }   /* tinted, never white */
  function centerOf(el){ const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  /* ---------- chip rain (DOM pool, works in every mode) ---------- */
  function rain(n){
    const W = innerWidth, H = innerHeight;
    chipPool.slice(0, n || chipPool.length).forEach(c => {
      G.killTweensOf(c);
      const x = Math.random() * W, size = c.offsetWidth || 44;
      G.set(c, { x, y: -size * 2, rotation: Math.random() * 360, rotationX: 0, opacity: 1, scale: .7 + Math.random() * .6 });
      G.to(c, { y: H + size * 2, x: x + (Math.random() - .5) * 220, rotation: '+=' + (360 + Math.random() * 540), rotationX: 180 + Math.random() * 540,
        duration: 1.3 + Math.random() * .9, delay: Math.random() * .55, ease: 'power1.in', onComplete(){ G.set(c, { opacity: 0 }); } });
    });
  }
  function onRebuy(i, oldPot){ showBanner('l', 'REBUY!', (bank.names[i] || 'Player') + ' · +' + fmtMoney(bank.startStack) + ' chips', oldPot); rain(26); doFlash(.18); f3().rebuy(); }
  function onBust(i){
    showBanner('r', 'BUSTED', bank.names[i] || 'Player');
    const s = activeSlide(), t = s && (s.querySelector('.timer') || s.querySelector('.pot'));
    if (t){ const c = centerOf(t); shock(c.x, c.y, ['r', 'r']); }
    doFlash(.12); f3().bust();
  }

  /* ---------- fit: the countdown + blinds shrink just enough that the level heading is never clipped and the chip strip
     clears the bottom bar (10 players = two strip rows on a small iPad). Layout-only measurements (offsetTop). ---------- */
  function fit(){
    if (!on()) return;
    const s = activeSlide(); if (!s || (s.dataset.type !== 'level' && s.dataset.type !== 'break')) return;   /* PREVIEW 13: a break is fitted like a level */
    const head = s.querySelector('.level-head'), strip = s.querySelector('.chip-strip'), bar = $('fontScaleCtrl'); if (!head) return;
    const H = innerHeight, topMin = 22;
    const br = bar ? bar.getBoundingClientRect() : null, barTop = br && br.height ? br.top : H;
    let f = 1; s.style.setProperty('--nx-fit', '1');
    for (let k = 0; k < 10; k++){
      const stripBottom = strip && strip.offsetHeight ? strip.offsetTop + strip.offsetHeight : 0;
      if (head.offsetTop >= topMin && stripBottom <= barTop - 10) break;
      f *= .93; s.style.setProperty('--nx-fit', f.toFixed(3));
    }
  }
  addEventListener('resize', () => { if (on()) requestAnimationFrame(fit); });
  ['fontScaleUp', 'fontScaleDown'].forEach(id => { const b = $(id); if (b) b.addEventListener('click', () => { if (on()) requestAnimationFrame(fit); }); });

  /* ---------- the level-change moment ---------- */
  function levelMoment(s){
    if (!s) return;
    const head = s.querySelector('.level-head'), timer = s.querySelector('.timer'), tiles = s.querySelectorAll('.blind-tile'),
      sep = s.querySelector('.blind-sep'), nu = s.querySelector('.next-up'), strip = s.querySelector('.chip-strip');
    const all = [head, timer, sep, nu, strip, ...tiles].filter(Boolean);
    G.killTweensOf(all);
    doFlash(.42);
    const c = timer ? centerOf(timer) : { x: innerWidth / 2, y: innerHeight * .42 };
    shock(c.x - 60, c.y, ['', 'm']);          /* the slide is still sliding in from 60px right */
    f3().surge();
    const tl = G.timeline({ onComplete(){ G.set(all, { clearProps: 'transform,opacity' }); } });
    if (head) tl.fromTo(head, { scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1, duration: .5, ease: 'back.out(2.4)' }, 0)
                .to(head, { opacity: .3, duration: .04 }, .55).to(head, { opacity: 1, duration: .04 }).to(head, { opacity: .5, duration: .04 }, '+=.05').to(head, { opacity: 1, duration: .05 });
    if (timer) tl.fromTo(timer, { scale: 1.45, y: -24, opacity: 0 }, { scale: 1, y: 0, opacity: 1, duration: .55, ease: 'expo.out' }, .1)
                 .fromTo(timer, { x: -14 }, { x: 0, duration: .5, ease: 'elastic.out(1.2,.25)' }, .45);
    if (tiles.length) tl.fromTo(tiles, { y: 60, scale: .7, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .55, ease: 'back.out(1.8)', stagger: .09 }, .3);
    if (sep) tl.fromTo(sep, { opacity: 0, scale: 2 }, { opacity: 1, scale: 1, duration: .4, ease: 'back.out(2)' }, .45);
    if (nu) tl.fromTo(nu, { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: .45, ease: 'power3.out' }, .55);
    if (strip) tl.fromTo(strip, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .5, ease: 'power3.out' }, .62);
  }
  /* layers only on the slide on screen, the level before and after it, and (for 700 ms) the slide that is leaving */
  let leaving = null, leavingT = 0;
  function warm(extra){
    if (!on()) return;
    const S = presentation.slides, cur = presentation.current, keep = new Set([S[cur], extra, leaving]);
    const lb = s => s.dataset.type === 'level' || s.dataset.type === 'break';   /* PREVIEW 13: a break is a neighbour like a level */
    for (let i = cur + 1; i < S.length; i++) if (lb(S[i])){ keep.add(S[i]); break; }
    for (let i = cur - 1; i > 0; i--) if (lb(S[i])){ keep.add(S[i]); break; }
    S.forEach(sl => sl.classList.toggle('nx-warm', keep.has(sl)));
  }
  let lastSlide = presentation.slides[presentation.current];
  const _onChange = presentation.onChange;
  presentation.onChange = function(){
    if (_onChange) _onChange.apply(this, arguments);
    const S = presentation.slides, now = S[presentation.current], moved = lastSlide !== now;
    if (moved && dealRes) dealEnd();          /* PREVIEW 11: a second tap on Start / the page's cap goes to Level 1 mid-deal: nothing stays */
    if (!on()){ lastSlide = now; return; }
    if (lastSlide && moved){ leaving = lastSlide; clearTimeout(leavingT); leavingT = setTimeout(() => { leaving = null; warm(); }, 700); }
    lastSlide = now;
    warm();
    if (!moved) return;
    if (now && now.dataset.type === 'level'){ fit(); levelMoment(now); }
    else if (now && now.dataset.type === 'break'){ fit(); f3().wake(1200); }   /* PREVIEW 13: fitted like a level; no level-change moment (no blinds change) */
    else if (now && now.dataset.type === 'transition'){ doFlash(.15); f3().surge(.5); }
    else f3().wake(1200);                     /* PREVIEW 12: cover, Heads up, Winner: the stage moves for the arrival, then rests */
  };
  /* PREVIEW 12: Heads up / Table view opened or closed over the level: the stage moves for that moment, then rests */
  let overKey = '';
  new MutationObserver(() => { const b = document.body.classList, k = (b.contains('hu-open') ? 'h' : '') + (b.contains('tv-open') ? 't' : '');
    if (k !== overKey){ overKey = k; if (on()) f3().wake(1200); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  /* ---------- emojis: neon ring + 3D spark burst on top of the app's own float-up ---------- */
  const _show = phones.showEmoji;
  phones.showEmoji = function(e, name){
    const r = _show.apply(this, arguments);
    if (on()) try {
      const L = $('emojiLayer'), f = L && L.lastElementChild;
      if (f){ const ring = document.createElement('i'); ring.className = 'nx-ering'; ring.dataset.th = NAME; f.appendChild(ring); f3().emoji(parseFloat(f.style.left) / 100 + .03); }
    } catch (err) {}
    return r;
  };

  /* ---------- the 3D stage: loaded on first need, never destroyed, only paused ---------- */
  function need3d(){
    if (themes.fx === 'off') return Promise.resolve();
    if (!fx3P) fx3P = import(new URL('themes/neon-3d.js', document.baseURI).href)
      .then(m => { fx3 = m.default; fx3.init({ stage, isActive: on }); })
      .catch(e => { console.warn('neon 3d unavailable', e); fx3P = null; });
    return fx3P;
  }

  /* ---------- PREVIEW 11 (contract B): GAME START on the cover. The grid floor surges, a neon "SHUFFLE UP & DEAL" sign
     flickers on, a glowing card shoots from the pot to every seat (a spark where it lands), a shockwave, the pot ignites.
     Resolves in <= 4 s (a timer, not only the timeline, so a hidden tab or a killed tween can never leave it waiting);
     leave() ends it at once and nothing stays behind. Effects Off = resolves at once. ---------- */
  let dealTl = null, dealT = 0, dealRes = null;
  function dealParts(){ const d = $('nxDeal'); return d ? { d, sign: $('nxSign'), cards: [...d.querySelectorAll('.nx-card')], sparks: [...d.querySelectorAll('.nx-spark')], rings: [...d.querySelectorAll('.nx-pot-ring')] } : null; }
  function dealEnd(){
    clearTimeout(dealT); dealT = 0;
    if (dealTl){ const t = dealTl; dealTl = null; t.kill(); }
    const P = dealParts();
    if (P){ const all = [P.sign, ...P.cards, ...P.sparks, ...P.rings]; G.killTweensOf(all); G.set(all, { opacity: 0 }); P.d.classList.remove('on'); }
    const amt = document.querySelector('#pokerTable .pot-amount'); if (amt){ G.killTweensOf(amt); G.set(amt, { clearProps: 'transform,opacity' }); }
    if (flash){ G.killTweensOf(flash); G.set(flash, { opacity: 0 }); }
    const r = dealRes; dealRes = null; if (r) r();
  }
  function startMoment(){
    if (dealRes) dealEnd();
    if (!on() || themes.fx === 'off' || !stage) return Promise.resolve();
    const P = dealParts(), table = $('pokerTable');
    if (!P || !table) return Promise.resolve();
    return new Promise(res => {
      dealRes = res; dealT = setTimeout(dealEnd, 3800);
      const tr = table.getBoundingClientRect(), cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
      const seats = [...table.querySelectorAll('.seat[data-seat]')].map(el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: +el.dataset.seat % 4 }; });
      const light = themes.fx === 'light';
      P.d.classList.add('on');
      P.sign.style.top = Math.max(8, cy - P.sign.offsetHeight / 2) + 'px';    /* centred on the table (layout set once, before anything moves) */
      G.set([...P.cards, ...P.sparks, ...P.rings], { x: cx, y: cy, opacity: 0, scale: .2, rotation: 0 });
      const tl = dealTl = G.timeline();
      /* 0 s: the floor surges, a tinted flash (never white), the sign buzzes on */
      tl.add(() => { f3().surge(1); doFlash(.3); }, 0);
      tl.fromTo(P.sign, { opacity: 0, scale: 1.9, y: -30 }, { opacity: 1, scale: 1, y: 0, duration: .42, ease: 'back.out(2.2)' }, .05)
        .to(P.sign, { opacity: .25, duration: .05 }, .55).to(P.sign, { opacity: 1, duration: .04 })
        .to(P.sign, { opacity: .45, duration: .05 }, '+=.08').to(P.sign, { opacity: 1, duration: .05 });
      /* .55 s on: one card per seat, round the table, a spark where each one lands */
      const step = seats.length > 8 ? .12 : .15, t0 = .55;
      seats.forEach((s, i) => {
        const c = P.cards[i], sp = P.sparks[i]; if (!c) return;
        c.className = 'nx-card k' + s.k; sp.className = 'nx-spark k' + s.k;
        const t = t0 + i * step, rot = (Math.random() - .5) * 50;
        tl.fromTo(c, { x: cx, y: cy, opacity: 1, scale: .35, rotation: -540 + rot }, { x: s.x, y: s.y, scale: 1, rotation: rot, duration: .36, ease: 'power3.out' }, t);
        tl.fromTo(sp, { x: s.x, y: s.y, opacity: 1, scale: .2 }, { scale: light ? 1.4 : 1.9, opacity: 0, duration: .45, ease: 'expo.out' }, t + .3);
      });
      /* after the last card: the sign goes out, the shockwave, the pot igniting */
      const tp = t0 + Math.max(0, seats.length - 1) * step + .5;
      tl.to(P.sign, { opacity: 0, scale: 1.25, duration: .28, ease: 'power2.in' }, tp - .3);
      tl.add(() => { shock(cx, cy, ['l', 'm']); f3().rebuy(); doFlash(.22); }, tp);
      tl.fromTo(P.rings, { x: cx, y: cy, opacity: 1, scale: .2 }, { scale: 2.4, opacity: 0, duration: .8, ease: 'expo.out', stagger: .12 }, tp);
      const amt = table.querySelector('.pot-amount');
      if (amt) tl.fromTo(amt, { scale: 1.8 }, { scale: 1, duration: .8, ease: 'elastic.out(1,.35)' }, tp);
      /* the sign and the cards go out together, then it is over */
      const te = Math.min(tp + .55, 3.15);
      tl.to(P.cards, { opacity: 0, scale: .6, duration: .3, ease: 'power2.in', stagger: .02 }, te);
      tl.add(dealEnd, te + .45);
    });
  }

  themes.register(NAME, {
    async enter(){
      G.config({ force3D: true });
      build(); decorateSeats(); snap(); lastSlide = activeSlide();
      await need3d();
      if (fx3){ fx3.setMode(themes.fx); fx3.setActive(true); }
      warm(); fit();
    },
    start: startMoment,
    leave(){
      dealEnd();
      if (fx3) fx3.setActive(false);
      clearTimeout(leavingT); leaving = null;
      document.querySelectorAll('#pokerTable .seat[data-seat]').forEach(s => s.classList.remove(...KS));
      presentation.slides.forEach(sl => { sl.classList.remove('nx-warm'); sl.style.removeProperty('--nx-fit'); if (sl.getAttribute('style') === '') sl.removeAttribute('style'); });
      document.querySelectorAll('.nx-busting').forEach(e => e.classList.remove('nx-busting'));
      document.querySelectorAll('[data-th="' + NAME + '"]').forEach(e => e.remove());
      potTw = null; bannerTl = null;
    },
    async setFx(m){ if (m !== 'off') await need3d(); if (fx3){ fx3.setMode(m); fx3.setActive(on()); } },   /* first load can happen here (theme saved with Off) */
    relayout(){ fit(); if (fx3) fx3.resize(); },
    debug(){ const d = fx3 ? fx3.debug() : {}; return Object.assign({ loop: false, gl: false }, d, { layers: !!stage }); }
  });
})();
