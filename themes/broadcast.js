/* PREVIEW 10 theme: BROADCAST (televised-final graphics). Motion layer, made from the approved mock-up
   (poker-looks/broadcast/bc-look.js). Display only: it never changes what the app saves, times or plays.
   Hooks into the app (installed once, stand down while another theme is on): presentation.onChange (level sting),
   renderStrips (leaderboard bars, trends, FLIP, count tweens), syncBankUI (pot count-up, rebuy / bust lower thirds),
   renderSeats (initials). Persistent layers live in this theme's #themeBack / #themeFront hosts. */
(function(){
  'use strict';
  const NAME = 'broadcast';
  const on = () => themes.current === NAME;
  const fx = () => themes.fx;
  const G = themes.anim();
  const mk = (tag, attrs, html) => { const e = document.createElement(tag); Object.assign(e, attrs || {}); if (html != null) e.innerHTML = html; return e; };
  const ord = n => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

  /* ---------- persistent layers (made on first entry, never torn down) ---------- */
  let bg = null, sting = null, l3 = null, deal = null;
  function build(){
    if (bg) return;
    bg = mk('div', { id: 'bcBg' }, '<div class="bc-grid"></div><div class="bc-floor"></div><div class="bc-sweep"></div><div class="bc-vig"></div>');
    themes.layer(NAME, 'back').appendChild(bg);
    sting = mk('div', { id: 'bcSting' }, '<div class="bs-bar"></div><div class="bs-bar2"></div><div class="bs-panel">' +
      '<div class="bs-tag bs-in"><span class="bs-t1">BLINDS UP</span><small class="bs-t2">LIVE</small></div>' +
      '<div class="bs-lv bs-in"></div><div class="bs-bl bs-in"><span>BLINDS</span><b></b></div></div>');
    l3 = mk('div', { id: 'bcL3' }, '<div class="l3-tag"></div><div class="l3-body"><span class="l3-ava"></span><span class="l3-tx"><span class="l3-nm"></span><span class="l3-sub"></span></span></div>');
    deal = mk('div', { id: 'bcDeal' }, '<div class="bd-bar"></div><div class="bd-title"><div class="bd-tag"><i></i>LIVE<span>Tonight\'s final table</span></div>' +
      '<div class="bd-big"><span class="bd-w">SHUFFLE UP</span> <span class="bd-amp">&amp;</span> <span class="bd-w">DEAL</span></div></div><div class="bd-sweep"></div><div class="bd-cards"></div>');
    const cw = deal.querySelector('.bd-cards');
    for (let i = 0; i < 20; i++) cw.appendChild(mk('div', { className: 'bd-card' }, '<span class="sym">♠</span>'));
    const front = themes.layer(NAME, 'front'); front.appendChild(sting); front.appendChild(l3); front.appendChild(deal);
    restLayers();
  }
  function restLayers(){ G.set(l3, { xPercent: -115, x: 0, opacity: 0 }); G.set(sting, { opacity: 0 }); G.set(sting.querySelector('.bs-panel'), { x: '-120vw' }); restDeal(); }
  function restDeal(){
    if (!deal) return;
    G.set(deal, { opacity: 0 }); G.set(deal.querySelector('.bd-bar'), { scaleX: 0, transformOrigin: 'left center' }); G.set(deal.querySelector('.bd-title'), { x: 0, opacity: 0 });
    G.set(deal.querySelectorAll('.bd-w,.bd-amp,.bd-tag'), { y: 0, opacity: 1 }); G.set(deal.querySelector('.bd-sweep'), { x: '-60vw', opacity: 0 });
    G.set(deal.querySelectorAll('.bd-card'), { x: 0, y: 0, rotation: 0, scale: 1, opacity: 0 });
  }
  document.addEventListener('visibilitychange', () => { if (bg) bg.classList.toggle('bc-paused', document.hidden); });

  /* ---------- COUNTDOWN: persistent roll digits, mirrored from the app's own [data-clock] ---------- */
  const built = new Set();
  function buildClock(slide){
    if (slide._bc || (slide.dataset.type !== 'level' && slide.dataset.type !== 'break')) return;   /* PREVIEW 13: a break wears the roll clock too */
    const t = slide.querySelector('.timer[data-clock]'); if (!t) return;
    const w = mk('div', { className: 'bc-clock' }); w.setAttribute('aria-hidden', 'true'); w.dataset.th = NAME;
    t.after(w);
    const mo = new MutationObserver(() => { if (on()) syncClock(slide, true); });
    mo.observe(t, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    slide._bc = { w, t, mo, str: null, cells: [] };
    slide.classList.add('bc-on'); built.add(slide);
    syncClock(slide, false);
  }
  function unbuildClock(slide){
    const b = slide._bc; if (!b) return;
    b.mo.disconnect(); b.w.remove(); delete slide._bc; slide.classList.remove('bc-on'); built.delete(slide);
  }
  function cellsFor(b, n){
    if (b.cells.length === n) return;
    b.w.innerHTML = '';
    b.cells = Array.from({ length: n }, (_, i) => {
      const isColon = i === n - 3;
      const c = mk('span', { className: 'bc-cell' + (isColon ? ' bc-colon' : '') }, isColon ? '<span class="bc-d bc-cur">:</span>' : '<span class="bc-d bc-cur"></span><span class="bc-d bc-old"></span>');
      b.w.appendChild(c);
      return { cur: c.querySelector('.bc-cur'), old: c.querySelector('.bc-old'), ch: isColon ? ':' : '' };
    });
  }
  /* PREVIEW 12 (battery): the digit roll is a finite CSS animation (Web Animations), not a GSAP tween: the same move and
     timing (.48 s, power3.out), but it runs on the compositor and never wakes the animation-frame loop every second. The
     end state is written as the element's own style, so nothing is left running. */
  const OUT3 = 'cubic-bezier(.215,.61,.355,1)';
  function slideDigit(el, y0, y1, o0, o1, now){
    if (el.getAnimations) el.getAnimations().forEach(a => a.cancel());
    el.style.transform = 'translateY(' + y1 + '%)'; el.style.opacity = String(o1);
    if (!now && el.animate) try { el.animate([{ transform: 'translateY(' + y0 + '%)', opacity: o0 }, { transform: 'translateY(' + y1 + '%)', opacity: o1 }], { duration: 480, easing: OUT3 }); } catch (e) {}
  }
  function syncClock(slide, animate){
    const b = slide._bc; if (!b) return;
    b.w.classList.toggle('paused', b.t.classList.contains('paused'));
    const raw = b.t.textContent.replace(/[\s ]/g, '');
    const m = raw.match(/^(\d+):(\d\d)$/); if (!m) return;
    let mins = m[1]; if (mins.length < 2) mins = ' ' + mins;
    const str = mins + ':' + m[2];
    const secs = (+m[1]) * 60 + (+m[2]);
    const live = slide.classList.contains('active') && clock.activeSlide === slide;
    const lv = slide.dataset.type === 'level';                 /* PREVIEW 13: the last-minutes colours stay level-only (as the bar) */
    b.w.classList.toggle('danger', lv && live && secs <= 60);
    b.w.classList.toggle('warn', lv && live && secs > 60 && secs <= 300);
    if (str === b.str) return;
    cellsFor(b, str.length);
    const anim = animate && live && fx() !== 'off';
    for (let i = 0; i < str.length; i++){
      const c = b.cells[i], ch = str[i] === ' ' ? '' : str[i];
      if (!c.old || c.ch === ch) continue;
      const prev = c.ch; c.ch = ch;
      c.cur.textContent = ch;
      if (anim && prev !== ''){
        c.old.textContent = prev;
        slideDigit(c.cur, -100, 0, 0, 1); slideDigit(c.old, 0, 100, 1, 0);
      } else { slideDigit(c.cur, 0, 0, 1, 1, true); slideDigit(c.old, 100, 100, 0, 0, true); }
    }
    b.str = str;
  }
  const box = document.getElementById('slidesContainer');
  new MutationObserver(() => { if (on()) box.querySelectorAll('.slide[data-type="level"], .slide[data-type="break"]').forEach(buildClock); }).observe(box, { childList: true });

  /* ---------- LEVEL STING (TV wipe) on arrival at a higher level ---------- */
  let lastLevel = 0, stingTl = null;
  function levelInfo(slide){
    const lv = slide.querySelector('.lv'), n = parseInt((lv && lv.textContent || '').replace(/\D/g, ''), 10) || 0;
    return { n, sb: fmtMoney(+slide.dataset.sb || 0), bb: fmtMoney(+slide.dataset.bb || 0) };
  }
  function curLevel(){ const s = presentation.slides[presentation.current]; return s && s.dataset.type === 'level' ? levelInfo(s).n : (s && !s.dataset.type ? 0 : lastLevel); }
  function playSting(info){
    if (stingTl) stingTl.progress(1).kill();
    sting.querySelector('.bs-lv').textContent = 'Level ' + info.n;
    sting.querySelector('.bs-bl b').textContent = info.sb + ' / ' + info.bb;
    const dealt = info.n === 1 && Date.now() - dealtAt < 12000;     /* the opening already said "Shuffle up & deal" */
    sting.querySelector('.bs-t1').textContent = info.n === 1 ? (dealt ? 'CARDS IN THE AIR' : 'SHUFFLE UP') : 'BLINDS UP';
    sting.querySelector('.bs-t2').textContent = info.n === 1 ? (dealt ? 'LIVE' : '& DEAL') : 'LEVEL ' + (info.n - 1) + ' ▸ ' + info.n;
    const bar = sting.querySelector('.bs-bar'), bar2 = sting.querySelector('.bs-bar2'), panel = sting.querySelector('.bs-panel'), ins = sting.querySelectorAll('.bs-in');
    const quick = fx() === 'off';
    stingTl = G.timeline({ onComplete: () => G.set(sting, { opacity: 0 }) })
      .set(sting, { opacity: 1 })
      .set(bar, { transformOrigin: 'left center' }).set(bar2, { transformOrigin: 'left center' })
      .fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: quick ? .2 : .45, ease: 'expo.inOut' })
      .fromTo(bar2, { scaleX: 0 }, { scaleX: 1, duration: quick ? .2 : .5, ease: 'expo.inOut' }, '<.08')
      .fromTo(panel, { x: '-120vw' }, { x: 0, duration: quick ? .25 : .6, ease: 'expo.out' }, '<.1')
      .fromTo(ins, { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: .45, stagger: .08, ease: 'power3.out' }, '<.15')
      .to({}, { duration: 1.0 })
      .set(bar, { transformOrigin: 'right center' }).set(bar2, { transformOrigin: 'right center' })
      .to(panel, { x: '120vw', duration: .5, ease: 'expo.in' })
      .to([bar, bar2], { scaleX: 0, duration: .45, ease: 'expo.in' }, '<.12')
      .to(sting, { opacity: 0, duration: .2 });
  }
  function popLevel(slide){
    if (fx() === 'off') return;
    const vals = slide.querySelectorAll('.bl-val');
    G.fromTo(vals, { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .6, stagger: .1, delay: 1.5, ease: 'back.out(1.6)', overwrite: true, clearProps: 'transform,opacity' });
  }
  const origChange = presentation.onChange;
  presentation.onChange = function(){
    if (origChange) origChange.apply(this, arguments);
    const s = presentation.slides[presentation.current]; if (!s) return;
    if (presentation.current !== 0 && (dealTl || dealDone)) finishDeal();
    if (s.dataset.type === 'level'){
      const info = levelInfo(s);
      if (on()){ buildClock(s); if (info.n > lastLevel){ playSting(info); popLevel(s); } }
      lastLevel = info.n;
    } else if (s.dataset.type === 'break'){ if (on()) buildClock(s); }   /* PREVIEW 13: the roll clock, no sting (no blinds change) */
    else if (!s.dataset.type) lastLevel = 0;      /* cover: Start replays "Shuffle up & deal" */
  };

  /* ---------- LOWER THIRD (rebuy / bust) ---------- */
  let l3Tl = null;
  function lowerThird(kind, i, sub, potFrom, potTo){
    if (l3Tl) l3Tl.progress(1).kill();
    l3.classList.toggle('bust', kind === 'bust');
    l3.querySelector('.l3-tag').textContent = kind === 'bust' ? 'ELIMINATED' : 'REBUY';
    l3.querySelector('.l3-nm').textContent = bank.names[i] || '';
    const ava = l3.querySelector('.l3-ava'); setAvatarEl(ava, bank.photos[i]); ava.textContent = bank.photos[i] ? '' : initialOf(bank.names[i]);
    const subEl = l3.querySelector('.l3-sub'); subEl.innerHTML = sub;
    l3Tl = G.timeline({ onComplete: () => G.set(l3, { opacity: 0 }) })
      .set(l3, { opacity: 1 })
      .fromTo(l3, { xPercent: -115 }, { xPercent: 0, duration: fx() === 'off' ? .2 : .6, ease: 'expo.out' })
      .fromTo(l3.querySelectorAll('.l3-ava,.l3-nm,.l3-sub'), { x: -18, opacity: 0 }, { x: 0, opacity: 1, duration: .4, stagger: .07, ease: 'power3.out' }, '<.15');
    if (potTo != null){
      const b = subEl.querySelector('b'), o = { v: potFrom };
      l3Tl.to(o, { v: potTo, duration: 1.1, ease: 'power2.out', onUpdate: () => { if (b) b.textContent = fmtMoney(Math.round(o.v)); } }, '<.1');
    }
    l3Tl.to({}, { duration: 2.6 }).to(l3, { xPercent: -115, duration: .5, ease: 'expo.in' });
  }

  /* ---------- POT count-up + events from every bank change (the snapshot always follows; only the show is gated) ---------- */
  const potEl = document.getElementById('potAmount');
  let potTw = null;
  function countPot(from, to){
    if (!potEl || from === to) return;
    if (potTw) potTw.kill();
    const o = { v: from };
    potTw = G.to(o, { v: to, duration: fx() === 'off' ? .01 : 1.4, ease: 'power2.out',
      onUpdate: () => { if (document.activeElement !== potEl) potEl.textContent = fmtMoney(Math.round(o.v)); },
      onComplete: () => { if (document.activeElement !== potEl) potEl.textContent = fmtMoney(potTotal()); } });
    if (fx() !== 'off') G.fromTo(potEl.parentNode, { scale: 1.12 }, { scale: 1, duration: .9, ease: 'elastic.out(1,.5)', overwrite: true, clearProps: 'transform' });
  }
  const snapBank = () => ({ n: bank.names.length, chips: bank.chips.slice(), buyins: bank.buyins.map(Number), pot: potTotal() });
  let snap = snapBank();
  const origSync = syncBankUI;
  syncBankUI = function(){
    const before = snap;
    const r = origSync.apply(this, arguments);
    const after = snap = snapBank();
    if (!on()) return r;
    if (before.pot !== after.pot) countPot(before.pot, after.pot);
    if (before.n === after.n){
      for (let i = 0; i < after.n; i++){
        if (after.buyins[i] > before.buyins[i]){ lowerThird('rebuy', i, 'Pot AED <b>' + fmtMoney(before.pot) + '</b>', before.pot, after.pot); break; }
        const ae = document.activeElement, typing = ae && (ae.isContentEditable || /^(INPUT|TEXTAREA)$/.test(ae.tagName));
        if (!typing && before.chips[i] > 0 && !(after.chips[i] > 0)){
          const left = after.chips.filter(c => c > 0).length;
          lowerThird('bust', i, 'Finishes <b>' + ord(left + 1) + '</b> · ' + left + ' left'); break;
        }
      }
    }
    return r;
  };

  /* ---------- LEADERBOARD strip: rank bars, trends, FLIP re-order, count tweens ---------- */
  let lastChips = null; const trend = {};
  function decorateStrips(){
    const max = Math.max(1, ...bank.chips.map(c => +c || 0));
    document.querySelectorAll('[data-strip]').forEach(strip => strip.querySelectorAll('.cs-pl[data-player]').forEach(b => {
      if (b.querySelector('.bc-bar')) return;                       /* strip skipped by the app (someone typing) */
      const i = +b.dataset.player;
      b.style.setProperty('--pct', ((+bank.chips[i] || 0) / max * 100).toFixed(1) + '%');
      const bar = mk('i', { className: 'bc-bar' }); bar.dataset.th = NAME; b.appendChild(bar);
      if (trend[i] && bank.chips[i] > 0){ const tr = mk('i', { className: 'bc-tr ' + trend[i], textContent: trend[i] === 'up' ? '▲' : '▼' }); tr.dataset.th = NAME; b.querySelector('.cs-nm').appendChild(tr); }
    }));
  }
  function undecorateStrips(){
    document.querySelectorAll('[data-strip] [data-th="' + NAME + '"]').forEach(e => e.remove());
    document.querySelectorAll('[data-strip] .cs-pl[data-player]').forEach(b => { b.style.removeProperty('--pct'); if (b.getAttribute('style') === '') b.removeAttribute('style'); });
  }
  const origStrips = renderStrips;
  renderStrips = function(){
    if (!on()){ const r = origStrips.apply(this, arguments); lastChips = bank.chips.slice(); return r; }
    const act = document.querySelector('.slide.active [data-strip]');
    const rects = new Map();
    if (act && fx() !== 'off') act.querySelectorAll('.cs-pl[data-player]').forEach(b => rects.set(b.dataset.player, b.getBoundingClientRect()));
    const r = origStrips.apply(this, arguments);
    const n = bank.chips.length, prev = lastChips && lastChips.length === n ? lastChips : null;
    if (!prev) Object.keys(trend).forEach(k => delete trend[k]);
    else for (let i = 0; i < n; i++) if (bank.chips[i] !== prev[i]) trend[i] = bank.chips[i] > prev[i] ? 'up' : 'down';
    decorateStrips();
    if (act && rects.size){
      act.querySelectorAll('.cs-pl[data-player]').forEach(b => {
        const i = b.dataset.player, o = rects.get(i); if (!o) return;
        const nr = b.getBoundingClientRect(), dx = o.left - nr.left, dy = o.top - nr.top;
        if (Math.abs(dx) + Math.abs(dy) > 1) G.fromTo(b, { x: dx, y: dy }, { x: 0, y: 0, duration: .85, ease: 'power3.inOut', clearProps: 'transform' });
        if (prev && bank.chips[+i] > 0 && prev[+i] !== bank.chips[+i]){
          const ct = b.querySelector('.cs-ct'), ob = { v: prev[+i] || 0 }, to = bank.chips[+i];
          G.to(ob, { v: to, duration: 1, ease: 'power2.out', onUpdate: () => { ct.textContent = fmtMoney(Math.round(ob.v)); }, onComplete: () => { ct.textContent = fmtMoney(to); } });
        }
      });
    }
    lastChips = bank.chips.slice();
    return r;
  };

  /* ---------- COVER seats: initials ---------- */
  function decorateSeats(){ document.querySelectorAll('#pokerTable .seat-avatar[data-seat]').forEach(a => a.setAttribute('data-initial', initialOf(bank.names[+a.dataset.seat]))); }
  const origSeats = renderSeats;
  renderSeats = function(){ const r = origSeats.apply(this, arguments); if (on()) decorateSeats(); return r; };
  document.addEventListener('input', e => { if (on() && e.target.matches && e.target.matches('#pokerTable [data-name]')) decorateSeats(); });

  /* ---------- START OF THE GAME (contract B): a TV opening on the cover. Title sting "SHUFFLE UP & DEAL", then two cards
     dealt to every seat one after another (each name card lights up as its first card lands), a light sweep, the pot
     counter locks in. Resolves in <= 4 s (a wall-clock timer backs the timeline up); finish() leaves nothing behind and is
     also called by leave(), by a second start() and when the cover is left early (second tap on Start). ---------- */
  let dealTl = null, dealT = 0, dealDone = null, dealtAt = 0;
  function finishDeal(){
    if (dealTl){ const t = dealTl; dealTl = null; t.kill(); }
    clearTimeout(dealT); dealT = 0;
    document.querySelectorAll('#pokerTable .seat.bc-lit').forEach(e => e.classList.remove('bc-lit'));
    if (deal) restDeal();
    if (potEl && document.activeElement !== potEl) potEl.textContent = fmtMoney(potTotal());
    const r = dealDone; dealDone = null; if (r) r();
  }
  function start(){
    finishDeal();
    if (!on() || !deal || fx() === 'off' || presentation.current !== 0 || themes.switching) return Promise.resolve();
    const seats = Array.from(document.querySelectorAll('#pokerTable .seat'));
    const table = document.getElementById('pokerTable');
    if (!seats.length || !table) return Promise.resolve();
    dealtAt = Date.now();
    const p = new Promise(r => { dealDone = r; });
    const tr = table.getBoundingClientRect(), cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
    const cards = Array.from(deal.querySelectorAll('.bd-card'));
    const c0 = cards[0].getBoundingClientRect(), cw = c0.width || 70, ch = c0.height || 98;
    const n = seats.length, gap = Math.min(.2, 1.45 / (2 * n)), t0 = 1.15;
    const bar = deal.querySelector('.bd-bar'), title = deal.querySelector('.bd-title'), words = deal.querySelectorAll('.bd-tag,.bd-w,.bd-amp'), sweep = deal.querySelector('.bd-sweep');
    restDeal();
    const tl = dealTl = G.timeline({ onComplete: () => { if (dealTl === tl) finishDeal(); } });
    tl.set(deal, { opacity: 1 })
      .fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: .45, ease: 'expo.inOut' }, 0)
      .fromTo(title, { x: '-40vw', opacity: 0 }, { x: 0, opacity: 1, duration: .55, ease: 'expo.out' }, .12)
      .fromTo(words, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .4, stagger: .07, ease: 'power3.out' }, .22)
      .to(title, { x: '45vw', opacity: 0, duration: .38, ease: 'expo.in' }, t0 - .2)
      .to(bar, { scaleX: 0, transformOrigin: 'right center', duration: .4, ease: 'expo.in' }, t0 - .14);
    if (potEl) potEl.textContent = '0';
    const total = potTotal(), o = { v: 0 };
    tl.to(o, { v: total, duration: 1.75, ease: 'power1.inOut', onUpdate: () => { if (potEl && document.activeElement !== potEl) potEl.textContent = fmtMoney(Math.round(o.v)); } }, t0);
    for (let k = 0; k < 2 * n; k++){
      const i = k % n, round = k < n ? 0 : 1, seat = seats[i], card = cards[k]; if (!card) break;
      const r = seat.getBoundingClientRect(), sx = r.left + r.width / 2, sy = r.top + r.height / 2;
      let dx = cx - sx, dy = cy - sy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const reach = Math.abs(dy) * (r.height / 2 + ch * .62) + Math.abs(dx) * (r.width / 2 + cw * .6);
      const tx = sx + dx * reach + (round ? cw * .32 : -cw * .1) - cw / 2, ty = sy + dy * reach - ch / 2 + (round ? -2 : 2);
      const at = t0 + k * gap;
      tl.fromTo(card, { x: cx - cw / 2, y: cy - ch / 2, rotation: -40 + 80 * ((k * 37) % 10) / 10, scale: .55, opacity: 0 },
        { x: tx, y: ty, rotation: (round ? 7 : -5) + ((i % 3) - 1) * 3, scale: 1, opacity: 1, duration: .36, ease: 'power3.out' }, at);
      if (!round) tl.call(() => seat.classList.add('bc-lit'), null, at + .3);
    }
    const endDeal = t0 + 2 * n * gap + .36;
    if (fx() === 'full') tl.fromTo(sweep, { x: '-60vw', opacity: 1 }, { x: '130vw', duration: .62, ease: 'power2.inOut' }, Math.max(endDeal - .2, 2.4));
    if (potEl) tl.fromTo(potEl.parentNode, { scale: 1.16 }, { scale: 1, duration: .5, ease: 'back.out(2.2)', clearProps: 'transform' }, t0 + 1.75);
    tl.to(cards.slice(0, 2 * n), { opacity: 0, y: '-=14', duration: .26, stagger: .012, ease: 'power2.in' }, Math.max(endDeal + .2, 3.32))
      .set(deal, { opacity: 0 });
    dealT = setTimeout(finishDeal, 3900);
    return p;
  }

  function entrance(){
    if (fx() === 'off' || presentation.current !== 0) return;
    const seats = document.querySelectorAll('#pokerTable .seat');
    G.fromTo(seats, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .05, ease: 'power3.out', delay: .25, clearProps: 'transform,opacity' });
    const total = potTotal(), o = { v: 0 };
    if (potEl) G.to(o, { v: total, duration: 1.3, delay: .3, ease: 'power2.out', onUpdate: () => { if (document.activeElement !== potEl) potEl.textContent = fmtMoney(Math.round(o.v)); },
      onComplete: () => { if (document.activeElement !== potEl) potEl.textContent = fmtMoney(potTotal()); } });
  }

  /* ---------- sound hint: on the level screen it would sit on the chip strip, so lift it into the band above the
     CHIP COUNTS label (and across the level's free width when the big music panel is open). Polled while the hint shows;
     leave() puts it back exactly as it was. ---------- */
  let hintIv = null;
  function dropHint(h){ if (h && h.classList.contains('bc-lift')){ h.classList.remove('bc-lift'); h.style.removeProperty('bottom'); h.style.removeProperty('left'); } }
  function placeHint(){
    const h = document.getElementById('sndHint'); if (!h) return;
    const lv = document.querySelector('.slide[data-type="level"].active, .slide[data-type="break"].active'), strip = lv && lv.querySelector('.chip-strip');
    if (!on() || !h.classList.contains('show') || !strip || document.querySelector('.table-view.open') || document.body.classList.contains('hu-open')) return dropHint(h);   /* P11 merge: not under Heads up (the page's own free spot places it there) */
    const r = strip.getBoundingClientRect(); if (!r.height) return dropHint(h);
    const ps = getComputedStyle(strip, '::before');                    /* the CHIP COUNTS label above the strip, when shown */
    const labTop = r.top - (ps.content && ps.content !== 'none' && ps.display !== 'none' ? (parseFloat(ps.fontSize) || 14) * 1.5 : 0);
    let above = 0;                                                      /* lowest bottom of the level content above the strip */
    strip.parentElement.querySelectorAll(':scope > *').forEach(e => { if (e === strip) return; const b = e.getBoundingClientRect(); if (b.height && b.bottom <= r.top + 1) above = Math.max(above, b.bottom); });
    h.classList.add('bc-lift');
    const hh = h.offsetHeight || 32, mid = above ? (above + labTop) / 2 : labTop - hh / 2 - 8;
    const bottom = Math.round(innerHeight - mid - hh / 2) + 'px';
    const left = Math.round(r.left + r.width / 2) + 'px';
    if (h.style.bottom !== bottom) h.style.bottom = bottom;
    if (h.style.left !== left) h.style.left = left;
  }

  themes.register(NAME, {
    enter({ initial } = {}){
      G.config({ force3D: true });
      build(); restLayers(); bg.classList.toggle('bc-paused', document.hidden);
      box.querySelectorAll('.slide[data-type="level"], .slide[data-type="break"]').forEach(buildClock);
      decorateSeats();
      snap = snapBank(); lastChips = bank.chips.slice(); Object.keys(trend).forEach(k => delete trend[k]);
      origStrips(); decorateStrips();                         /* repaint once, with the leaderboard bars */
      lastLevel = curLevel();                                 /* entering mid-level: no sting */
      if (initial) entrance();
      clearInterval(hintIv); hintIv = setInterval(placeHint, 300); placeHint();
    },
    leave(){
      finishDeal();
      clearInterval(hintIv); hintIv = null; dropHint(document.getElementById('sndHint'));
      Array.from(built).forEach(unbuildClock);
      undecorateStrips();
      document.querySelectorAll('#pokerTable .seat-avatar[data-initial]').forEach(a => a.removeAttribute('data-initial'));
      stingTl = null; l3Tl = null; potTw = null;
    },
    start,
    setFx(){ /* the sweep follows html[data-fx] in CSS; the sting / lower thirds read themes.fx when they play */ },
    relayout(){},
    debug(){ return { loop: false, gl: false, clocks: built.size, layers: !!bg, dealing: !!dealTl }; }
  });
})();
