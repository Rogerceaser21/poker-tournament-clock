/* PREVIEW 10 theme: CASINO NIGHT. Motion layer, made from the approved mock-up (poker-looks/casino/tools/look.js).
   Display only: never changes what the app saves, times or plays. Hooks (installed once, stand down while another theme
   is on): clock.render (digits roll in place), renderStrips (FLIP + count-ups + chip bursts), presentation.onChange (the
   level-change moment), renderLevelSlides (felt edge + light pool on new level slides). The 3D layer (casino-3d.js,
   three.js) is loaded on first use unless Effects = Off. */
(function(){
  'use strict';
  const NAME = 'casino';
  const on = () => themes.current === NAME;
  const anim = () => on() && themes.fx !== 'off';
  const G = themes.anim();
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const fmt = n => fmtMoney(Math.round(n) || 0);
  let cn3d = null, cn3dP = null;
  const c3 = (fn, ...a) => { if (cn3d && on()) { try { return cn3d[fn](...a); } catch (e) { console.warn('casino 3d', e); } } };

  /* ---------- persistent layers (made on first entry, switched only by opacity/transform) ---------- */
  let room = null, dim, sweep, pops = [], popI = 0, startEl = null, cards2d = [];
  function build(){
    if (room) return;
    room = document.createElement('div'); room.className = 'cn-room';
    themes.layer(NAME, 'back').appendChild(room);
    const front = themes.layer(NAME, 'front');
    dim = document.createElement('div'); dim.className = 'cn-dim'; front.appendChild(dim);
    sweep = document.createElement('div'); sweep.className = 'cn-sweep'; sweep.innerHTML = '<i></i>'; front.appendChild(sweep);
    pops = Array.from({ length: 4 }, () => { const p = document.createElement('div'); p.className = 'cn-pop'; front.appendChild(p); return p; });
    /* PREVIEW 11: the start-of-game layer (gold swell, the line, a pool of 20 2D cards for Effects Light), made once, shown by opacity */
    startEl = document.createElement('div'); startEl.className = 'cn-start';
    startEl.innerHTML = '<div class="cn-swell"></div><div class="cn-start-line">Shuffle up and deal</div>';
    cards2d = Array.from({ length: 20 }, () => { const c = document.createElement('i'); c.className = 'cn-card2d'; startEl.appendChild(c); return c; });
    front.appendChild(startEl);
  }
  function pop(text, x, y, cls){
    if (!anim()) return; const p = pops[popI++ % pops.length]; G.killTweensOf(p);
    p.className = 'cn-pop' + (cls ? ' ' + cls : ''); p.textContent = text; p.style.left = x + 'px'; p.style.top = y + 'px';
    G.fromTo(p, { opacity: 0, y: 10, scale: .8 }, { opacity: 1, y: -18, scale: 1, duration: .45, ease: 'back.out(2)' });
    G.to(p, { opacity: 0, y: -56, duration: .7, delay: 1.3, ease: 'power2.in' });
  }

  /* ---------- level slides get the table edge + the light pool (removed again on leave) ---------- */
  function dressLevels(){
    $$('.slide[data-type="level"], .slide[data-type="break"]').forEach(sl => {   /* PREVIEW 13: a break is dressed like a level */
      if (sl.querySelector(':scope > .cn-edge')) return;
      const pool = document.createElement('div'); pool.className = 'cn-pool'; pool.setAttribute('aria-hidden', 'true'); pool.dataset.th = NAME;
      const edge = document.createElement('div'); edge.className = 'cn-edge'; edge.setAttribute('aria-hidden', 'true'); edge.dataset.th = NAME;
      sl.prepend(edge); sl.prepend(pool);
    });
  }
  const origRLS = renderLevelSlides;
  renderLevelSlides = function(){ const r = origRLS.apply(this, arguments); if (on()) dressLevels(); return r; };

  /* ---------- timer: patch digits in place (textContent stays e.g. "29:58"), roll the changed ones ---------- */
  const origRender = clock.render;
  clock.render = function(ms){
    const el = this.el;
    if (!on() || !el || this.type === 'transition') return origRender.call(this, ms);
    const cells = el.querySelectorAll(':scope > .cell');
    if (cells.length !== 5) return origRender.call(this, ms);
    const shadow = document.createElement('div'); this.el = shadow;
    try { origRender.call(this, ms); } finally { this.el = el; }
    const nc = shadow.querySelectorAll('.cell');
    if (nc.length !== 5){ el.innerHTML = shadow.innerHTML; return; }
    nc.forEach((c, i) => { if (cells[i].innerHTML !== c.innerHTML){ cells[i].innerHTML = c.innerHTML; roll(cells[i]); } });
  };
  /* PREVIEW 12 (battery): the once-a-second roll is a finite CSS animation (Web Animations), not a GSAP tween: the same
     move and timing, but it runs on the compositor and never wakes the page's animation-frame loop every second */
  const OUT3 = 'cubic-bezier(.215,.61,.355,1)';   /* = power3.out */
  function roll(cell){
    if (!anim() || cell.classList.contains('colon') || !cell.animate) return;
    try { cell.animate([{ transform: 'translateY(-14%)', opacity: .45 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 300, easing: OUT3 }); } catch (e) {}
  }

  /* ---------- chips / pot: every repaint of the strips (rebuys, busts, edits); the snapshot always follows ---------- */
  let prevChips = bank.chips.slice(), prevPot = potTotal(), prevNames = bank.names.length;
  const origStrips = renderStrips;
  renderStrips = function(){
    if (!on()){ const r = origStrips.apply(this, arguments); prevChips = bank.chips.slice(); prevNames = bank.names.length; prevPot = potTotal(); return r; }
    const strip = $('.slide.active[data-type="level"] [data-strip], .slide.active[data-type="break"] [data-strip]');
    const rects = {};
    if (strip && anim()) $$('.cs-pl[data-player]', strip).forEach(c => { rects[c.dataset.player] = c.getBoundingClientRect(); });
    const r = origStrips.apply(this, arguments);
    const before = prevChips, samePlayers = bank.names.length === prevNames;
    prevChips = bank.chips.slice(); prevNames = bank.names.length;
    const pot = potTotal();
    if (samePlayers) react(before, strip, rects, pot > prevPot);
    if (pot !== prevPot){ potTo(prevPot, pot); prevPot = pot; }
    return r;
  };
  function react(before, strip, rects, potUp){
    const changed = [];
    bank.chips.forEach((c, i) => { if ((before[i] || 0) !== (c || 0)) changed.push(i); });
    if (!changed.length || changed.length > 2) return;   /* a bulk change (reset, settings edits) is not a moment */
    const onCover = presentation.current === 0;
    if (strip && anim()){
      $$('.cs-pl[data-player]', strip).forEach(c => { const o = rects[c.dataset.player]; if (!o) return; const n = c.getBoundingClientRect();
        const dx = o.left - n.left, dy = o.top - n.top; if (Math.abs(dx) + Math.abs(dy) > 1) G.from(c, { x: dx, y: dy, duration: .7, ease: 'power3.inOut', clearProps: 'transform' }); });
    }
    changed.forEach(i => {
      const was = before[i] || 0, now = bank.chips[i] || 0;
      const card = strip && strip.querySelector('.cs-pl[data-player="' + i + '"]');
      if (now > was){
        if (card && anim()){
          const ct = card.querySelector('.cs-ct'), o = { v: was };
          G.to(o, { v: now, duration: 1.1, delay: .35, ease: 'power2.out', onUpdate: () => { ct.textContent = fmt(o.v); }, onComplete: () => { ct.textContent = fmt(now); } });
          card.classList.add('cn-flash'); setTimeout(() => card.classList.remove('cn-flash'), 1400);
          const r = card.getBoundingClientRect(); pop('+' + fmt(now - was), r.left + r.width / 2, r.top - 10);
          c3('chipBurst', r.left + r.width / 2, r.top + r.height / 2, Math.min(9, 3 + Math.round((now - was) / 250)));
        }
        if (onCover && potUp){ const seat = $('#pokerTable .seat[data-seat="' + i + '"]');
          if (seat){ const r = seat.getBoundingClientRect(); pop('Rebuy · AED ' + fmt(money.buyIn), r.left + r.width / 2, r.top - 16);
            c3('rebuyToPot', i); if (anim()) G.fromTo(seat, { scale: 1.08 }, { scale: 1, duration: .6, ease: 'elastic.out(1,.5)', clearProps: 'transform' }); }
        }
        if (onCover && was === 0) c3('unmuck', i);
      } else if (now === 0 && was > 0){
        if (card && anim()){
          const ct = card.querySelector('.cs-ct');
          G.timeline()
            .fromTo(card, { x: -6 }, { x: 6, duration: .06, repeat: 5, yoyo: true, ease: 'none' })
            .set(card, { x: 0, clearProps: 'transform' })
            .fromTo(ct, { scale: 2.6, rotation: -14, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: .45, ease: 'back.out(2.2)', clearProps: 'transform,opacity' }, '<.05');
          const r = card.getBoundingClientRect(); pop('Busted', r.left + r.width / 2, r.top - 10, 'bust');
        }
        if (onCover){ const seat = $('#pokerTable .seat[data-seat="' + i + '"]');
          if (seat){ const r = seat.getBoundingClientRect(); pop('Busted', r.left + r.width / 2, r.top - 16, 'bust'); } }
        c3('muck', i);
      }
    });
  }

  /* pot readout counts up (cover) */
  let potTween = null;
  function potTo(from, to){
    const el = document.getElementById('potAmount'); if (!el) return;
    if (!anim() || presentation.current !== 0){ if (el !== document.activeElement) el.textContent = fmt(to); return; }
    if (potTween) potTween.kill(); const o = { v: from };
    potTween = G.to(o, { v: to, duration: 1.4, delay: .5, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = fmt(potTotal()); } });
    G.fromTo('#pokerTable .pot-amount', { scale: 1 }, { scale: 1.12, duration: .25, delay: 1.7, yoyo: true, repeat: 1, ease: 'power2.out', clearProps: 'transform' });
  }

  /* ---------- arrivals: the cover intro and the level-change moment ---------- */
  const kindOf = () => { const sl = presentation.slides[presentation.current]; return presentation.current === 0 ? 'cover' : (sl && (sl.dataset.type === 'level' || sl.dataset.type === 'break') ? 'level' : 'other'); };   /* PREVIEW 13: a break = the level's look (props) */
  let lastIdx = presentation.current, lastKind = kindOf(), shownKind = lastKind;
  const origChange = presentation.onChange;
  presentation.onChange = function(){
    if (origChange) origChange.apply(this, arguments);
    const idx = presentation.current, moved = idx !== lastIdx; lastIdx = idx; lastKind = kindOf();
    if (!on() || !moved) return;
    const sl = presentation.slides[idx]; if (!sl) return;
    showKind();
    if (lastKind === 'level' && sl.dataset.type === 'level') levelMoment(sl);   /* the level-change moment (blinds up) stays level-only */
    if (lastKind === 'cover') coverIntro(false);
  };
  /* Heads up / Table view over the clock: the 3D props step aside */
  function showKind(){
    const over = document.body.classList.contains('hu-open') || document.body.classList.contains('tv-open');
    shownKind = over ? 'other' : lastKind; c3('onSlide', shownKind);
  }
  new MutationObserver(() => { if (on()) { const k = (document.body.classList.contains('hu-open') || document.body.classList.contains('tv-open')) ? 'other' : lastKind; if (k !== shownKind) showKind(); } })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function levelMoment(sl){
    if (!anim()) return;
    const lv = sl.querySelector('.lv'), cells = $$('.timer .cell', sl), tiles = $$('.blind-tile', sl), vals = $$('.bl-val', sl), nu = sl.querySelector('.next-up');
    const prevSl = presentation.slides.slice(0, presentation.current).reverse().find(s => s.dataset.type === 'level');
    const tl = G.timeline({ defaults: { ease: 'power3.out' } });
    tl.fromTo(dim, { opacity: 0 }, { opacity: .9, duration: .22, ease: 'power2.in' }, 0)
      .to(dim, { opacity: 0, duration: 1.1, ease: 'power2.out' }, .42)
      .fromTo(sweep, { opacity: 1 }, { opacity: 1, duration: 0 }, .3)
      .fromTo(sweep.firstChild, { x: '-60vw' }, { x: '140vw', duration: 1.25, ease: 'power2.inOut' }, .3)
      .set(sweep, { opacity: 0 }, 1.6);
    if (lv) tl.fromTo(lv, { scale: 1.5, opacity: 0, letterSpacing: '.25em' }, { scale: 1, opacity: 1, letterSpacing: '.01em', duration: .9, ease: 'expo.out', clearProps: 'transform,opacity,letterSpacing' }, .35);
    if (cells.length) tl.fromTo(cells, { yPercent: -40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .7, stagger: .07, ease: 'back.out(1.4)', clearProps: 'transform,opacity' }, .45);
    if (tiles.length) tl.fromTo(tiles, { y: -26, scaleY: .55, transformOrigin: '50% 0%', opacity: 0 },
      { y: 0, scaleY: 1, opacity: 1, duration: .75, stagger: .14, ease: 'back.out(1.6)', clearProps: 'transform,opacity,transformOrigin' }, .7);
    vals.forEach((v, k) => {
      const to = +(k ? sl.dataset.bb : sl.dataset.sb) || 0, from = prevSl ? (+(k ? prevSl.dataset.bb : prevSl.dataset.sb) || 0) : 0;
      if (to > from){ const o = { v: from }; tl.to(o, { v: to, duration: .9, ease: 'power2.out', onUpdate: () => { v.textContent = fmt(o.v); }, onComplete: () => { v.textContent = fmt(to); } }, .8 + k * .14); }
    });
    if (nu) tl.fromTo(nu, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .6, clearProps: 'transform,opacity' }, 1.05);
    c3('levelMoment');
  }

  function coverIntro(first){
    if (!anim()) return;
    const seats = $$('#pokerTable .seat'), pot = $('#pokerTable .pot');
    const tl = G.timeline({ defaults: { ease: 'power3.out' } });
    if (pot) tl.fromTo(pot, { opacity: 0, scale: .9 }, { opacity: 1, scale: 1, duration: .8, clearProps: 'transform,opacity' }, first ? .15 : .05);
    /* seats keep their translate(-50%,-50%) (GSAP reads it as x/y px): scale + fade only */
    if (seats.length) tl.fromTo(seats, { opacity: 0, scale: .82 }, { opacity: 1, scale: 1, duration: .6, stagger: .05, ease: 'back.out(1.6)', clearProps: 'opacity,transform' }, first ? .25 : .1);
    const el = document.getElementById('potAmount');
    if (el){ const to = potTotal(), o = { v: 0 }; tl.to(o, { v: to, duration: 1.1, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = fmt(potTotal()); } }, first ? .35 : .15); }
    c3('deal');
  }

  /* players added / removed: the seats move, the cards are dealt again */
  const origSeats = renderSeats;
  renderSeats = function(){ const r = origSeats.apply(this, arguments); if (on()) setTimeout(() => c3('layout', true), 60); return r; };

  /* ---------- the 3D layer (three.js): loaded on first need, never destroyed, only paused ---------- */
  function need3d(){
    if (themes.fx === 'off') return Promise.resolve();
    if (!cn3dP) cn3dP = import(new URL('themes/casino-3d.js', document.baseURI).href)
      .then(m => { cn3d = m.default; cn3d.init({ layer: themes.layer(NAME, 'front'), isActive: on, fx: () => themes.fx }); })
      .catch(e => { console.warn('casino 3d unavailable', e); cn3dP = null; });
    return cn3dP;
  }

  /* ---------- PREVIEW 11: the start of the game (themes.startMoment -> start()). On the cover: a gold light swell, the line,
     two cards dealt to every seat one after another (3D in Full, 2D cards in Light), the pot settles. Resolves in <= 4 s and
     leaves nothing extra behind (the 3D cards end as the cover's own dealt cards, the 2D ones fade out). Effects Off: at once. ---------- */
  let startTl = null, startDone = null;
  const clearStyle = e => e.setAttribute('style', '');
  function stopStart(){
    if (startTl){ const t = startTl; startTl = null; try { t.progress(1); } catch (e) {} t.kill(); }
    if (cn3d && cn3d.cancelStart) try { cn3d.cancelStart(); } catch (e) {}
    if (startEl){ startEl.style.opacity = ''; cards2d.forEach(clearStyle); startEl.querySelectorAll('.cn-swell, .cn-start-line').forEach(clearStyle); }
    if (startDone){ const r = startDone; startDone = null; r(); }
  }
  function deal2d(tl){
    const t = document.getElementById('pokerTable'); if (!t) return 0;
    const r = t.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const seats = $$('#pokerTable .seat'), n = Math.min(10, seats.length); if (!n) return 0;
    const cw = Math.max(46, Math.min(96, r.width * .068)); startEl.style.setProperty('--cw', cw + 'px');
    const step = Math.min(.16, 2.2 / (2 * n)), fly = .5;
    let at = .2, k2 = 0;
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++){
      const el = cards2d[k2++]; const s = seats[i].getBoundingClientRect(), sx = s.left + s.width / 2, sy = s.top + s.height / 2;
      const kx = n >= 7 ? .58 : .6, tx0 = cx + (sx - cx) * kx, ty0 = cy + (sy - cy) * kx, ang = Math.atan2(sy - cy, sx - cx), per = ang + Math.PI / 2, off = (k ? 1 : -1) * cw * .32;
      const x = tx0 + Math.cos(per) * off, y = ty0 + Math.sin(per) * off, rot = ang * 180 / Math.PI - 90 + (k ? 7 : -7);
      tl.fromTo(el, { x: cx, y: cy - r.height * .28, rotation: rot - 300, scale: 2.4, opacity: 0 },
        { x, y, rotation: rot, scale: 1, opacity: 1, duration: fly, ease: 'power3.out' }, at);
      at += step;
    }
    const end = at - step + fly;
    tl.to(cards2d.slice(0, k2), { opacity: 0, scale: .9, duration: .35, ease: 'power2.in', stagger: .01 }, end + .35);
    return end + .9;
  }
  function start(){
    if (!on() || themes.fx === 'off' || presentation.current !== 0) return Promise.resolve();
    build(); stopStart();
    return new Promise(res => {
      startDone = res;
      const swell = startEl.querySelector('.cn-swell'), line = startEl.querySelector('.cn-start-line');
      const tl = G.timeline(); startTl = tl;
      /* 3D whenever the 3D table is there (Full, and Light, which keeps the 3D cards); the 2D cards only when it is not */
      const use3d = !!(cn3d && cn3d.bigDeal && cn3d.debug().gl && cn3d.debug().shown) && !window.__cnForce2d;
      /* the line sits in the free band above the top seat photos; no room (short screens) = no line (the voice says it) */
      const tops = $$('#pokerTable .seat-avatar, #pokerTable .seat').map(e => e.getBoundingClientRect().top).filter(v => v > 0);
      const band = tops.length ? Math.min(...tops) : 0, lh = line.offsetHeight || 40;
      if (band - 12 >= lh + 8){ line.style.top = Math.round(band / 2 + 4) + 'px'; line.style.display = ''; } else line.style.display = 'none';
      let p3 = Promise.resolve(), end = 3.3;
      tl.set(startEl, { opacity: 1 }, 0)
        .fromTo(swell, { opacity: 0, scale: .85 }, { opacity: 1, scale: 1.05, duration: .8, ease: 'power2.out' }, 0)
        .fromTo(line, { opacity: 0, letterSpacing: '.9em' }, { opacity: 1, letterSpacing: '.5em', duration: .8, ease: 'expo.out' }, .05);
      if (use3d) p3 = cn3d.bigDeal().catch(() => {}); else end = Math.max(2.6, deal2d(tl));
      tl.fromTo('#pokerTable .pot-amount', { scale: 1 }, { scale: 1.14, duration: .28, yoyo: true, repeat: 1, ease: 'power2.out', clearProps: 'transform' }, Math.min(end - .9, 2.7))
        .to(swell, { opacity: 0, duration: .6, ease: 'power2.in' }, end - .6)
        .to(line, { opacity: 0, duration: .5, ease: 'power2.in' }, end - .55)
        .set(startEl, { opacity: 0 }, end);
      const tlDone = new Promise(r => tl.eventCallback('onComplete', r));
      const cap = new Promise(r => setTimeout(r, 3900));
      Promise.race([Promise.all([tlDone, p3]), cap]).then(() => { if (startTl === tl) stopStart(); else if (startDone === res){ startDone = null; res(); } });
    });
  }

  themes.register(NAME, {
    async enter({ initial } = {}){
      G.config({ force3D: false });
      build(); dressLevels();
      prevChips = bank.chips.slice(); prevNames = bank.names.length; prevPot = potTotal(); lastIdx = presentation.current; lastKind = kindOf();
      await need3d();
      if (cn3d){ cn3d.setMode(themes.fx); cn3d.setActive(true); showKind(); if (lastKind === 'cover') cn3d.deal(); }
      if (initial && lastKind === 'cover') requestAnimationFrame(() => coverIntro(true));
    },
    start,
    leave(){
      stopStart();
      if (cn3d) cn3d.setActive(false);
      $$('[data-th="' + NAME + '"]').forEach(e => e.remove());
      $$('.cs-pl.cn-flash').forEach(c => c.classList.remove('cn-flash'));
      potTween = null;
    },
    async setFx(m){ if (m !== 'off') await need3d(); if (cn3d) cn3d.setMode(m); },
    relayout(){ if (cn3d) cn3d.layout(false); },
    debug(){ const d = cn3d ? cn3d.debug() : {}; return Object.assign({ loop: false, gl: false }, d, { layers: !!room }); }
  });
})();
