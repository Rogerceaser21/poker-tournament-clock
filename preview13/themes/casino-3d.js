/* PREVIEW 10 theme CASINO NIGHT: the 3D layer (from the approved mock-up poker-looks/casino/tools/look3d.js).
   Real chips and cards lying on the (CSS) felt, lit by a warm overhead key light. One canvas, created once and never
   destroyed (only paused + hidden), pointer-events none, DPR capped at 1.5, renders only while something moves, stops
   when the tab is hidden, when another theme is on, or when Effects = Off. PREVIEW 12 (battery): no ambient loop any
   more; the dust in 'full' drifts only while a moment runs and otherwise stands still in the last frame drawn.
   Props never cover text: a card pair or a pot stack that would sit on the pot, its label, the suits, the Start row or the
   bar moves out towards its seat or is left out (short screens: 1180x700 Safari with its address bar). */
import * as THREE from '../vendor/three.module.min.js';
const g = window.gsap;
let cfg = { layer: document.body, isActive: () => true, fx: () => 'full' };
const FX = () => cfg.fx();
const ACTIVE = () => cfg.isActive();
let frames = 0, built = false;
  let canvas = null, renderer = null, scene, camera, keyLight, shadowPlane, W = innerWidth, H = innerHeight;
  let running = false, activeUntil = 0, visibleKind = 'cover', rafId = 0, runT = 0, lastT = 0;   /* runT: time the loop has run (the dust drifts on it, no jump after a rest) */
  const now = () => performance.now();
  const S2W = (x, y) => ({ x: x - W / 2, y: H / 2 - y });

  /* ---------------- textures (canvas-drawn, no files) ---------------- */
  const CHIP = [
    { c: '#b3231d', d: '#e9dcc0', v: '5' }, { c: '#15633a', d: '#e9dcc0', v: '25' }, { c: '#161514', d: '#d8b062', v: '100' },
    { c: '#1d4796', d: '#e9dcc0', v: '50' }, { c: '#5a2675', d: '#e9dcc0', v: '500' }];
  function chipTop(spec){
    const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s; const x = cv.getContext('2d'), c = s / 2;
    x.fillStyle = spec.c; x.beginPath(); x.arc(c, c, c, 0, 7); x.fill();
    x.fillStyle = spec.d; for (let k = 0; k < 8; k++){ x.save(); x.translate(c, c); x.rotate(k * Math.PI / 4); x.fillRect(-14, -c, 28, 30); x.restore(); }
    x.strokeStyle = spec.d; x.lineWidth = 3; x.setLineDash([10, 7]); x.beginPath(); x.arc(c, c, c * .7, 0, 7); x.stroke(); x.setLineDash([]);
    const gr = x.createRadialGradient(c, c * .9, 4, c, c, c * .55); gr.addColorStop(0, '#fbf3e0'); gr.addColorStop(1, '#ddd0b0');
    x.fillStyle = gr; x.beginPath(); x.arc(c, c, c * .55, 0, 7); x.fill();
    x.strokeStyle = spec.c; x.lineWidth = 4; x.beginPath(); x.arc(c, c, c * .49, 0, 7); x.stroke();
    x.fillStyle = spec.c; x.font = '700 ' + (spec.v.length > 2 ? 52 : 64) + 'px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(spec.v, c, c + 3);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function chipSide(spec){
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 16; const x = cv.getContext('2d');
    x.fillStyle = spec.c; x.fillRect(0, 0, 256, 16); x.fillStyle = spec.d; for (let k = 0; k < 8; k++) x.fillRect(k * 32 + 6, 0, 14, 16);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function rr(x, w, h, r){ x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath(); }
  function cardBack(){
    const w = 256, h = 358, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
    x.fillStyle = '#d9cfb8'; rr(x, w, h, 20); x.fill();
    x.save(); x.translate(14, 14); const iw = w - 28, ih = h - 28; rr(x, iw, ih, 12); x.clip();
    const gr = x.createLinearGradient(0, 0, iw, ih); gr.addColorStop(0, '#5e0f1c'); gr.addColorStop(1, '#2e050c'); x.fillStyle = gr; x.fillRect(0, 0, iw, ih);
    x.strokeStyle = 'rgba(216,176,98,.28)'; x.lineWidth = 1.5;
    for (let k = -ih; k < iw + ih; k += 18){ x.beginPath(); x.moveTo(k, 0); x.lineTo(k + ih, ih); x.stroke(); x.beginPath(); x.moveTo(k, ih); x.lineTo(k + ih, 0); x.stroke(); }
    x.strokeStyle = '#d8b062'; x.lineWidth = 3; rr(x, iw, ih, 12); x.stroke(); x.strokeRect(10, 10, iw - 20, ih - 20);
    x.fillStyle = '#4a0a14'; x.beginPath(); x.ellipse(iw / 2, ih / 2, 54, 70, 0, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#e9c878'; x.font = '700 64px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♠', iw / 2, ih / 2 + 4);
    x.restore();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function cardAlpha(){ const cv = document.createElement('canvas'); cv.width = 128; cv.height = 179; const x = cv.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 128, 179); x.fillStyle = '#fff'; rr(x, 128, 179, 10); x.fill(); return new THREE.CanvasTexture(cv); }
  function dotTex(){ const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,235,200,1)'); gr.addColorStop(1, 'rgba(255,235,200,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(cv); }

  /* ---------------- chips: one InstancedMesh per colour per set ---------------- */
  const CH = 4.6, SHEAR = .42;   /* a slight oblique view: the felt plane stays pixel-exact, stacks show their sides */                 /* chip thickness (px) */
  let chipR = 17, chipGeo, chipMatsBase;
  class ChipSet {
    constructor(max){ this.recs = []; this.opacity = 1; this.group = new THREE.Group();
      this.meshes = chipMatsBase.map(mats => { const ms = mats.map(m => { const c = m.clone(); c.transparent = true; return c; });
        const im = new THREE.InstancedMesh(chipGeo, ms, max); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; this.group.add(im); return im; });
      this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3(1, 1, 1); }
    add(r){ this.recs.push(r); return r; }
    remove(r){ const i = this.recs.indexOf(r); if (i >= 0) this.recs.splice(i, 1); }
    setOpacity(o){ this.opacity = o; this.meshes.forEach(im => im.material.forEach(m => { m.opacity = o; })); this.group.visible = o > .01; }
    sync(){ const cnt = [0, 0, 0, 0, 0];
      for (const r of this.recs){ if (r.hide) continue; const im = this.meshes[r.col]; if (cnt[r.col] >= im.instanceMatrix.count) continue;
        this.e.set(r.rx || 0, r.ry || 0, r.rz || 0); this.q.setFromEuler(this.e); this.v.set(r.x, r.y, r.z); const s = r.s == null ? 1 : r.s; this.sc.set(s, s, s);
        this.m4.compose(this.v, this.q, this.sc); im.setMatrixAt(cnt[r.col]++, this.m4); }
      this.meshes.forEach((im, k) => { im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; }); }
  }

  /* ---------------- build ---------------- */
  let root, coverSet, levelSet, cardGroup, cardMats, cards = [], dust, potStacks = [], clusters = [];
  function build(){
    canvas = document.createElement('canvas'); canvas.id = 'cnCanvas'; canvas.setAttribute('aria-hidden', 'true');
    cfg.layer.appendChild(canvas);
    try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); }
    catch (e){ canvas.style.display = 'none'; renderer = null; return false; }
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   /* shadows redrawn only while things move */
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.classList.remove('on'); halt(); });
    canvas.addEventListener('webglcontextrestored', () => { kick(400); canvas.classList.add('on'); });
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, W / H, 10, 6000);
    /* soft reflections: a dark room with three warm lamp panels */
    const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: 0x140d08, side: THREE.BackSide })));
    [[0, 30, 10], [-25, 18, 20], [25, 18, 20]].forEach(([x, y, z], k) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(k ? 10 : 22, k ? 6 : 10), new THREE.MeshBasicMaterial({ color: k ? 0xffc890 : 0xffe2b0 }));
      p.position.set(x, y, z); p.lookAt(0, 0, 0); env.add(p); });
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .04).texture; scene.environmentIntensity = .55; pm.dispose();
    scene.add(new THREE.HemisphereLight(0xffe6c0, 0x1a0f08, .55));
    keyLight = new THREE.DirectionalLight(0xffdcae, 2.6); keyLight.castShadow = true; keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.radius = 4; keyLight.shadow.bias = -0.0008; scene.add(keyLight); scene.add(keyLight.target);
    shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: .5, color: 0x000000 }));
    shadowPlane.receiveShadow = true; scene.add(shadowPlane);
    /* chips */
    chipGeo = new THREE.CylinderGeometry(1, 1, 1, 44, 1); chipGeo.rotateX(Math.PI / 2);   /* axis along z (towards the camera) */
    chipMatsBase = CHIP.map(spec => { const top = chipTop(spec), side = chipSide(spec);
      const sm = new THREE.MeshStandardMaterial({ map: side, roughness: .42, metalness: .05 });
      const tm = new THREE.MeshStandardMaterial({ map: top, roughness: .38, metalness: .05 });
      return [sm, tm, tm]; });
    root = new THREE.Group(); root.matrixAutoUpdate = false; root.matrix.makeShear(0, 0, 0, 0, 0, SHEAR); scene.add(root);
    coverSet = new ChipSet(140); levelSet = new ChipSet(140); root.add(coverSet.group); root.add(levelSet.group);
    /* cards */
    const back = cardBack(), alpha = cardAlpha();
    cardMats = { back: new THREE.MeshStandardMaterial({ map: back, alphaMap: alpha, transparent: true, alphaTest: .5, roughness: .45, metalness: 0, toneMapped: false, emissive: 0xffffff, emissiveMap: back, emissiveIntensity: .45 }),
      edge: new THREE.MeshStandardMaterial({ color: 0xf1e8d4, transparent: true, roughness: .7 }) };
    cardGroup = new THREE.Group(); root.add(cardGroup);
    /* dust in the light ('full' only) */
    const n = 70, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++){ pos[i * 3] = (Math.random() - .5); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 4, map: dotTex(), transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 }));
    dust.userData.base = pos.slice(); scene.add(dust);
    resize();
    return true;
  }

  function resize(){
    W = innerWidth; H = innerHeight; if (!renderer) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.fov = 40; camera.position.set(0, 0, (H / 2) / Math.tan(THREE.MathUtils.degToRad(20))); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
    chipR = Math.max(13, Math.min(23, Math.min(W, H) * .021));
    chipGeo.dispose(); chipGeo = new THREE.CylinderGeometry(chipR, chipR, CH, 44, 1); chipGeo.rotateX(Math.PI / 2);
    [coverSet, levelSet].forEach(s => s.meshes.forEach(im => { im.geometry = chipGeo; }));
    shadowPlane.scale.set(W * 1.2, H * 1.2, 1);
    keyLight.position.set(-W * .22, H * .34, 1200); keyLight.target.position.set(0, 0, 0);
    const sc = keyLight.shadow.camera; sc.left = -W * .7; sc.right = W * .7; sc.top = H * .7; sc.bottom = -H * .7; sc.near = 200; sc.far = 2600; sc.updateProjectionMatrix();
    dust.scale.set(W * .7, H * .55, 380); dust.position.set(0, -H * .05, 60);
    layoutCover(); layoutLevel(); kick(120);
  }

  /* ---------------- cover: pot stacks + dealt cards ---------------- */
  function tableBox(){
    const t = document.getElementById('pokerTable'); if (!t) return null; const r = t.getBoundingClientRect();
    return { x: r.left + t.clientLeft, y: r.top + t.clientTop, w: t.clientWidth, h: t.clientHeight };
  }
  let seatK = [], seatHide = [];
  function seatPoints(){
    const b = tableBox(); if (!b) return [];
    const n = playerCount(), lay = seatLayout(n), cx = b.x + b.w / 2, cy = b.y + b.h / 2, k0 = n >= 7 ? .64 : .62;
    return lay.map((p, i) => { const sx = b.x + b.w * p.left / 100, sy = b.y + b.h * p.top / 100, k = seatK[i] || k0;
      return { x: cx + (sx - cx) * k, y: cy + (sy - cy) * k, ang: Math.atan2(-(sy - cy), sx - cx), hide: !!seatHide[i] }; });
  }
  /* ---- text the props must never cover ---- */
  function avoidRects(kind){
    const sel = kind === 'cover' ? ['#pokerTable .pot-label', '#pokerTable .pot-amount', '#pokerTable .pot .suits', '.slide[data-slide="1"] .cover-setup', '#fontScaleCtrl', '#keyHint:not(.hide)', '#pokerTable .seat']
      : ['.slide.active[data-type="level"] [data-strip]', '.slide.active[data-type="level"] .blinds', '.slide.active[data-type="level"] .next-up', '.slide.active[data-type="break"] [data-strip]', '.slide.active[data-type="break"] .next-up', '#fontScaleCtrl', '#slideCounter', '#previewTag'];
    const out = [];
    sel.forEach(s => document.querySelectorAll(s).forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.height) out.push({ l: r.left - 6, t: r.top - 6, r: r.right + 6, b: r.bottom + 6 }); }));
    return out;
  }
  const hits = (q, rs) => rs.some(r => !(q.r <= r.l || q.l >= r.r || q.b <= r.t || q.t >= r.b));
  function cardBox(x, y){ const h = chipR * 1.95 * .82; return { l: x - h, t: y - h, r: x + h, b: y + h }; }
  function stackBox(st, n){ return { l: st.sx - chipR * 1.1, r: st.sx + chipR * 1.1, t: st.sy - chipR * 1.1 - CH * Math.max(n, 8) * SHEAR * 1.15, b: st.sy + chipR * 1.1 }; }
  /* move each seat's card pair out (towards the seat) until it clears the text, else leave that pair out */
  function fitCards(){
    const b = tableBox(); if (!b) return; const av = avoidRects('cover'), n = playerCount(), lay = seatLayout(n), cx = b.x + b.w / 2, cy = b.y + b.h / 2, k0 = n >= 7 ? .64 : .62;
    seatK = []; seatHide = [];
    lay.forEach((p, i) => { const sx = b.x + b.w * p.left / 100, sy = b.y + b.h * p.top / 100; let ok = false;
      for (let k = k0; k <= .8 + 1e-6; k += .04){ const x = cx + (sx - cx) * k, y = cy + (sy - cy) * k;
        if (!hits(cardBox(x, y), av)){ seatK[i] = k; ok = true; break; } }
      seatHide[i] = !ok; });
    if (seatHide.filter(h => !h).length < Math.ceil(n / 2)) seatHide = seatHide.map(() => true);
  }
  function potCenter(){ const b = tableBox(); return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: W / 2, y: H / 2 }; }
  function layoutCover(){
    if (!coverSet) return; const b = tableBox(); if (!b || !b.w) return;
    const amt = document.querySelector('#pokerTable .pot-amount'); const ar = amt ? amt.getBoundingClientRect() : { left: b.x + b.w / 2 - 100, right: b.x + b.w / 2 + 100, top: b.y + b.h / 2 - 30, bottom: b.y + b.h / 2 + 30 };
    const cy = (ar.top + ar.bottom) / 2 + 6, gap = chipR * 2.25;
    /* two stacks either side of the amount */
    const L = ar.left - chipR * 2.4, R = ar.right + chipR * 2.4;
    const spots = [{ x: L, y: cy - chipR * .5 }, { x: L - gap, y: cy + chipR * .7 }, { x: R, y: cy - chipR * .5 }, { x: R + gap, y: cy + chipR * .7 }];
    potStacks = spots.map((p, i) => Object.assign(potStacks[i] || { recs: [], col: [0, 2, 1, 3][i] }, { sx: p.x, sy: p.y }));
    if (!potStacks.some(s => s.recs.length)) fillPot();
    const av = avoidRects('cover');
    potStacks.forEach(st => { st.hidden = st.sx - chipR < 4 || st.sx + chipR > W - 4 || hits(stackBox(st, st.recs.length), av); st.recs.forEach(r => { r.hide = st.hidden; }); });
    potStacks.forEach(st => st.recs.forEach((r, h) => { if (r.flying) return; const w = S2W(st.sx + r.jx, st.sy + r.jy); r.x = w.x; r.y = w.y; r.z = CH * (h + .5); }));
    fitCards();
    const sp = seatPoints(); cards.forEach(c => { if (c.flying) return; placeCard(c, sp[c.seat]); });
    coverSet.sync();
  }
  function chipRec(col){ return { col, jx: (Math.random() - .5) * 2.2, jy: (Math.random() - .5) * 2.2, rz: Math.random() * 6.3, x: 0, y: 0, z: 0 }; }
  function fillPot(){
    const total = Math.max(8, Math.min(60, Math.round(potTotal() / 60)));
    for (let i = 0; i < total; i++){ const st = potStacks[i % potStacks.length]; const r = coverSet.add(chipRec(st.recs.length % 5 === 4 ? 4 : st.col)); st.recs.push(r); }
  }
  function placeCard(c, p){
    if (!p) { c.mesh.visible = false; return; }
    const perp = c.ang + Math.PI / 2, off = (c.k ? 1 : -1) * chipR * .75;
    const w = S2W(p.x + Math.cos(perp) * off, p.y - Math.sin(perp) * off);
    c.mesh.position.set(w.x, w.y, 1.2 + c.k * .9); c.mesh.rotation.set(0, 0, c.ang - Math.PI / 2 + (c.k ? .14 : -.14)); c.mesh.visible = !c.mucked && !p.hide;
    c.sx = p.x; c.sy = p.y; c.hide = !!p.hide;
  }
  function cardMesh(){
    const cw = chipR * 1.95, chh = cw * 1.4; const geo = new THREE.BoxGeometry(cw, chh, .7);
    const m = new THREE.Mesh(geo, [cardMats.edge, cardMats.edge, cardMats.edge, cardMats.edge, cardMats.back, cardMats.back]); m.castShadow = visibleKind === 'cover'; m.receiveShadow = true; return m;
  }
  function deal(){
    if (!renderer) return;
    cards.forEach(c => { g.killTweensOf(c.mesh.position); g.killTweensOf(c.mesh.rotation); c.mesh.geometry.dispose(); cardGroup.remove(c.mesh); }); cards = [];
    fitCards();
    const sp = seatPoints(), n = sp.length, dealer = potCenter(), dw = S2W(dealer.x, dealer.y - chipR * 4);
    let t = .35;
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++){
      const c = { seat: i, k, ang: sp[i].ang, mesh: cardMesh(), flying: true }; cards.push(c); cardGroup.add(c.mesh);
      placeCard(c, sp[i]); const to = c.mesh.position.clone(), rz = c.mesh.rotation.z;
      c.mesh.position.set(dw.x, dw.y, 30); c.mesh.rotation.z = rz + 3.4; c.mesh.visible = visibleKind === 'cover' && !sp[i].hide;
      const lift = { h: 0 };
      g.to(c.mesh.position, { x: to.x, y: to.y, duration: .55, delay: t, ease: 'power3.out', onStart: () => kick(700) });
      g.fromTo(lift, { h: 0 }, { h: 1, duration: .55, delay: t, ease: 'none', onUpdate: () => { c.mesh.position.z = to.z + Math.sin(lift.h * Math.PI) * 70; }, onComplete: () => { c.flying = false; placeCard(c, seatPoints()[c.seat]); kick(120); } });   /* land where the CURRENT layout says (the table may have moved or shrunk mid-deal) */
      g.to(c.mesh.rotation, { z: rz, duration: .55, delay: t, ease: 'power3.out' });
      t += .045;
    }
    kick((t + .8) * 1000);
  }
  function muck(i){
    const p = potCenter(), w = S2W(p.x, p.y - chipR * 4);
    cards.filter(c => c.seat === i && !c.mucked).forEach((c, k) => { c.mucked = true; c.flying = true;
      g.to(c.mesh.position, { x: w.x + k * 6, y: w.y, z: 40, duration: .6, delay: k * .06, ease: 'power2.inOut', onStart: () => kick(900) });
      g.to(c.mesh.rotation, { z: c.mesh.rotation.z + 2.2, duration: .6, delay: k * .06, ease: 'power2.inOut' });
      g.to(c.mesh.scale, { x: .01, y: .01, duration: .3, delay: .45 + k * .06, ease: 'power2.in', onComplete: () => { c.mesh.visible = false; c.mesh.scale.set(1, 1, 1); c.flying = false; } }); });
  }
  function unmuck(i){
    const sp = seatPoints(); if (!sp[i]) return; const p = potCenter(), w = S2W(p.x, p.y - chipR * 4);
    cards = cards.filter(c => { if (c.seat === i){ c.mesh.geometry.dispose(); cardGroup.remove(c.mesh); return false; } return true; });
    [0, 1].forEach(k => { const c = { seat: i, k, ang: sp[i].ang, mesh: cardMesh(), flying: true }; cards.push(c); cardGroup.add(c.mesh); placeCard(c, sp[i]);
      const to = c.mesh.position.clone(), rz = c.mesh.rotation.z; c.mesh.position.set(w.x, w.y, 30); c.mesh.rotation.z = rz + 3;
      g.to(c.mesh.position, { x: to.x, y: to.y, z: to.z, duration: .55, delay: .9 + k * .08, ease: 'power3.out', onStart: () => kick(800), onComplete: () => { c.flying = false; } });
      g.to(c.mesh.rotation, { z: rz, duration: .55, delay: .9 + k * .08, ease: 'power3.out' }); });
  }
  /* rebuy: chips leave the player's spot, arc up towards the light and land on the pot */
  function rebuyToPot(i){
    if (!renderer) return; const sp = seatPoints()[i]; if (!sp) return;
    const n = 6, st = potStacks.filter(s => !s.hidden).sort((a, b) => a.recs.length - b.recs.length)[0]; if (!st) return;   /* one stack grows visibly */
    for (let k = 0; k < n; k++){
      const r = coverSet.add(chipRec(st.col)); r.flying = true; st.recs.push(r); const h = st.recs.length - 1;
      const from = S2W(sp.x, sp.y), to = S2W(st.sx + r.jx, st.sy + r.jy), tz = CH * (h + .5);
      Object.assign(r, { x: from.x, y: from.y, z: 6, rx: 0 });
      const o = { t: 0 };
      g.to(o, { t: 1, duration: .75, delay: .15 + k * .09, ease: 'power2.inOut', onStart: () => kick(1100), onUpdate: () => {
        r.x = from.x + (to.x - from.x) * o.t; r.y = from.y + (to.y - from.y) * o.t; r.z = 6 + (tz - 6) * o.t + Math.sin(o.t * Math.PI) * 260; r.rx = Math.sin(o.t * Math.PI) * 1.2; },
        onComplete: () => { r.flying = false; r.rx = 0; r.z = tz; } });
    }
    trim(coverSet, potStacks, 26);
  }
  function trim(set, stacks, cap){   /* keep stacks sane: drop resting chips from the bottom of over-tall stacks */
    stacks.forEach(st => { while (st.recs.length > cap){ const r = st.recs.shift(); set.remove(r); } st.recs.forEach((r, h) => { if (!r.flying) r.z = CH * (h + .5); }); });
  }

  /* ---------------- PREVIEW 11: the start of the game (themes.startMoment). The dealer sends two BIG cards to every seat,
     one seat after another (they fly in close to the camera, land large, then settle to their place on the felt together);
     chips drop onto the pot. Resolves when the last card has settled (<= 3.6 s with 10 players). ---------------- */
  let startTl = null, startRes = null;
  function cancelStart(){
    if (startTl){ const t = startTl; startTl = null; try { t.progress(1); } catch (e) {} t.kill(); }
    cards.forEach(c => { g.killTweensOf(c.mesh.scale); c.mesh.scale.set(1, 1, 1); c.flying = false; });
    if (renderer && coverSet) { const sp = seatPoints(); cards.forEach(c => placeCard(c, sp[c.seat])); kick(200); }
    if (startRes){ const r = startRes; startRes = null; r(false); }
  }
  function potDrop(){
    potStacks.filter(st => !st.hidden).forEach((st, k) => { const w = S2W(st.sx, st.sy);
      for (let j = 0; j < 3; j++) flyInto(coverSet, st, { x: w.x + (Math.random() - .5) * 20, y: w.y, z: 130 + j * 35 }, k * .07 + j * .1, 0, 26); });
  }
  function bigDeal(){
    return new Promise(res => {
      if (!renderer || visibleKind !== 'cover' || FX() === 'off'){ res(false); return; }
      cancelStart(); startRes = res;
      layoutCover();
      cards.forEach(c => { g.killTweensOf(c.mesh.position); g.killTweensOf(c.mesh.rotation); g.killTweensOf(c.mesh.scale); c.mesh.geometry.dispose(); cardGroup.remove(c.mesh); }); cards = [];
      fitCards();
      const sp = seatPoints(), n = sp.length, dealer = potCenter(), dw = S2W(dealer.x, dealer.y - chipR * 5);
      const step = Math.min(.16, 2.2 / Math.max(2, 2 * n)), fly = .5, BIG = 3.2, LAND = 1.7;
      const tl = g.timeline({ onComplete: () => { if (startTl === tl) startTl = null; const r = startRes; startRes = null; if (r) r(true); } });
      startTl = tl;
      let t = .2;
      for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++){
        const c = { seat: i, k, ang: sp[i].ang, mesh: cardMesh(), flying: true }; cards.push(c); cardGroup.add(c.mesh);
        placeCard(c, sp[i]); const to = c.mesh.position.clone(), rz = c.mesh.rotation.z;
        c.mesh.position.set(dw.x, dw.y, 260); c.mesh.rotation.z = rz + 4.2; c.mesh.scale.set(BIG, BIG, 1); c.mesh.visible = false;
        const lift = { h: 0 };
        tl.add(() => { c.mesh.visible = visibleKind === 'cover'; kick(900); }, t);
        tl.to(c.mesh.position, { x: to.x, y: to.y, duration: fly, ease: 'power3.out' }, t);
        tl.fromTo(lift, { h: 0 }, { h: 1, duration: fly, ease: 'power2.out', onUpdate: () => { c.mesh.position.z = to.z + (1 - lift.h) * 260 + Math.sin(lift.h * Math.PI) * 40; } }, t);
        tl.to(c.mesh.rotation, { z: rz, duration: fly, ease: 'power3.out' }, t);
        tl.to(c.mesh.scale, { x: LAND, y: LAND, duration: fly, ease: 'power2.out' }, t);
        t += step;
      }
      const end = t - step + fly;
      tl.add(() => potDrop(), Math.max(.4, end - .9));
      /* cards whose spot would cover text on this screen (short screens) were dealt anyway for the moment; they fold away now */
      const keep = cards.filter(c => !sp[c.seat].hide), fold = cards.filter(c => sp[c.seat].hide);
      if (keep.length) tl.to(keep.map(c => c.mesh.scale), { x: 1, y: 1, duration: .38, ease: 'back.out(2.2)', onStart: () => kick(700) }, end + .08);
      if (fold.length) tl.to(fold.map(c => c.mesh.scale), { x: .01, y: .01, duration: .3, ease: 'power2.in', onStart: () => kick(700) }, end + .08);
      tl.add(() => { cards.forEach(c => { c.flying = false; }); const p = seatPoints(); cards.forEach(c => placeCard(c, p[c.seat])); kick(250); }, end + .5);
      kick((end + .9) * 1000);
    });
  }

  /* ---------------- level: chip clusters in the two bottom corners ---------------- */
  function layoutLevel(){
    if (!levelSet) return;
    const bar = document.getElementById('fontScaleCtrl'), br = bar ? bar.getBoundingClientRect() : { left: W * .25, right: W * .75, top: H - 80 };
    /* sit below the chip strip and beside the control bar, never on top of either */
    const sl = document.querySelector('.slide.active[data-type="level"], .slide.active[data-type="break"]') || document.querySelector('.slide[data-type="level"]');
    const st = sl && sl.querySelector('[data-strip]'); let sb = H * .8;
    if (st){ const r = st.getBoundingClientRect(), o = sl.getBoundingClientRect(); sb = r.bottom - o.top; }
    /* the box a cluster can ever fill: its back stack at the cap height (stacks grow on every level) */
    const hw = chipR * 2.4, up = chipR * 1.85 + (stackBox({ sx: 0, sy: 0 }, LCAP).b - stackBox({ sx: 0, sy: 0 }, LCAP).t) - chipR * 1.1;
    const y = Math.min(H - chipR * 1.6 - 8, Math.max(sb + chipR * 3 + 34, sb + 10 + up));
    const cxL = br.left - hw - 12, cxR = br.right + hw + 12;
    const box = (x, yy) => ({ l: x - hw, r: x + hw, t: yy - up, b: yy + chipR * 1.3 });
    const avl = avoidRects('level'), cl = box(cxL, y), cr = box(cxR, y - 4);
    const ok = cxL - hw > 6 && cxR + hw < W - 6 && cl.t > sb && !hits(cl, avl) && !hits(cr, avl);
    levelBoxes = [cl, cr];
    const defs = [{ x: cxL, y }, { x: cxR, y: y - 4 }];
    clusters = defs.map((d, ci) => { const old = clusters[ci];
      const offs = [[-chipR * 1.15, 0], [chipR * 1.15, chipR * .2], [0, -chipR * 1.85]];
      const stacks = offs.map((o, k) => Object.assign((old && old.stacks[k]) || { recs: [], col: [[2, 0, 1], [1, 3, 2]][ci][k] }, { sx: d.x + o[0], sy: d.y + o[1] }));
      return { x: d.x, y: d.y, stacks }; });
    if (!clusters.some(c => c.stacks.some(s => s.recs.length))) clusters.forEach((c, ci) => c.stacks.forEach((st, k) => { const n = [11, 7, 14, 9, 13, 6][ci * 3 + k]; for (let i = 0; i < n; i++) st.recs.push(levelSet.add(chipRec(i % 6 === 5 ? 4 : st.col))); }));
    clusters.forEach(c => c.stacks.forEach(st => st.recs.forEach((r, h) => { if (r.flying) return; const w = S2W(st.sx + r.jx, st.sy + r.jy); r.x = w.x; r.y = w.y; r.z = CH * (h + .5); })));
    levelSet.hiddenByRoom = !ok;
    levelSet.sync();
  }
  let levelBoxes = []; const LCAP = 16;   /* level stacks never grow past this */
  function allLevelStacks(){ return [].concat(...clusters.map(c => c.stacks)); }
  function flyInto(set, st, from, delay, arc, cap){
    const r = set.add(chipRec(st.col)); r.flying = true; st.recs.push(r); const h = st.recs.length - 1;
    const to = S2W(st.sx + r.jx, st.sy + r.jy), tz = CH * (h + .5); Object.assign(r, { x: from.x, y: from.y, z: from.z });
    const o = { t: 0 };
    g.to(o, { t: 1, duration: .8, delay, ease: 'power2.inOut', onStart: () => kick(1200), onUpdate: () => {
      r.x = from.x + (to.x - from.x) * o.t; r.y = from.y + (to.y - from.y) * o.t; r.z = from.z + (tz - from.z) * o.t + Math.sin(o.t * Math.PI) * arc; r.rx = Math.sin(o.t * Math.PI) * 2.4; },
      onComplete: () => { r.flying = false; r.rx = 0; r.z = tz; } });
    if (st.recs.length > cap){ const old = st.recs.shift(); set.remove(old); }
  }
  /* a level begins: a few chips drop from above onto each corner, the stacks settle */
  function levelMoment(){
    if (!renderer || !clusters.length) return;
    clusters.forEach((c, ci) => c.stacks.forEach((st, k) => { const w = S2W(st.sx, st.sy);
      for (let j = 0; j < 2; j++) flyInto(levelSet, st, { x: w.x, y: w.y, z: 150 + j * 40 }, .5 + k * .12 + j * .14 + ci * .06, 0, LCAP); }));
  }
  /* rebuy on a level: chips jump off the player's card and fly to the nearer corner */
  function chipBurst(x, y, n){
    if (!renderer || !clusters.length || levelSet.hiddenByRoom) return;
    const c = x < W / 2 ? clusters[0] : clusters[1]; const f = S2W(x, y);
    for (let k = 0; k < n; k++){ const st = c.stacks.slice().sort((a, b) => a.recs.length - b.recs.length)[0];
      flyInto(levelSet, st, { x: f.x + (Math.random() - .5) * 30, y: f.y, z: 40 }, .1 + k * .08, 240, LCAP); }
  }

  /* ---------------- which screen ---------------- */
  function onSlide(kind){
    visibleKind = kind; if (!renderer) return;
    if (kind === 'cover'){ layoutCover(); }
    if (kind === 'level'){ layoutLevel(); }
    /* objects leaving stop casting shadows at once (their shadows must not linger on the felt) */
    shadows(coverSet.group, kind === 'cover'); shadows(cardGroup, kind === 'cover'); shadows(levelSet.group, kind === 'level');
    const o = { c: coverSet.opacity, l: levelSet.opacity }, tc = kind === 'cover' ? 1 : 0, tlv = kind === 'level' && !levelSet.hiddenByRoom ? 1 : 0;
    g.to(o, { c: tc, l: tlv, duration: .45, ease: 'power2.out', onUpdate: () => { coverSet.setOpacity(o.c); levelSet.setOpacity(o.l); setCardOpacity(o.c); }, onStart: () => kick(600) });
  }
  function shadows(grp, on){ grp.traverse(m => { if (m.isMesh) m.castShadow = on; }); }
  function setCardOpacity(o){ cardMats.back.opacity = o; cardMats.edge.opacity = o; cardGroup.visible = o > .01; }

  /* ---------------- loop: render only while something moves (PREVIEW 12: then one still frame, then nothing) ---------------- */
  function kick(ms){ activeUntil = Math.max(activeUntil, now() + (ms || 300)); if (!running && renderer && ACTIVE() && !document.hidden && FX() !== 'off'){ running = true; rafId = requestAnimationFrame(frame); } }
  function halt(){ running = false; if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
  function ambientOn(){ return FX() === 'full' && (visibleKind === 'cover' || visibleKind === 'level'); }
  function frame(t){
    rafId = 0;
    if (!renderer || !ACTIVE() || document.hidden || FX() === 'off'){ running = false; return; }
    const busy = t < activeUntil;
    runT += lastT ? Math.min(50, Math.max(0, t - lastT)) : 0; lastT = busy ? t : 0;
    renderer.shadowMap.needsUpdate = true; draw(runT);          /* not busy: this is the still frame (the last one drawn) */
    if (busy) rafId = requestAnimationFrame(frame); else running = false;
  }
  function draw(t){
    if (dust){ dust.visible = ambientOn(); if (dust.visible){ const a = dust.geometry.attributes.position, b = dust.userData.base, s = t * .00004;
      for (let i = 0; i < a.count; i++){ a.array[i * 3] = b[i * 3] + Math.sin(s * 7 + i) * .03; a.array[i * 3 + 1] = (b[i * 3 + 1] + s * (1 + (i % 5) * .3)) % 1; a.array[i * 3 + 2] = b[i * 3 + 2]; }
      a.needsUpdate = true; } }
    coverSet.sync(); levelSet.sync();
    renderer.render(scene, camera); frames++;
  }

  /* ---------------- mode ---------------- */
  function setMode(m){
    if (m === 'off'){ if (canvas){ canvas.classList.remove('on'); canvas.style.display = 'none'; } halt(); return; }
    if (!renderer){ if (canvas || !build()) return; onSlideInit(); }
    canvas.style.display = ''; canvas.classList.add('on');
    resize(); kick(400);
  }
  function onSlideInit(){
    const cur = presentation.current, sl = presentation.slides[cur];
    visibleKind = cur === 0 ? 'cover' : (sl && (sl.dataset.type === 'level' || sl.dataset.type === 'break') ? 'level' : 'other');   /* PREVIEW 13: a break shows the level's props */
    coverSet.setOpacity(visibleKind === 'cover' ? 1 : 0); levelSet.setOpacity(visibleKind === 'level' && !levelSet.hiddenByRoom ? 1 : 0); setCardOpacity(visibleKind === 'cover' ? 1 : 0);
  }

  let dirty = false;
  addEventListener('resize', () => { if (!renderer) return; if (!ACTIVE()){ dirty = true; return; } clearTimeout(rt); rt = setTimeout(() => { resize(); onSlide(visibleKind); }, 150); });
  let rt = null;
  /* DOM moves without a window resize (A+ / A-, the strip wrapping, players added): measure again */
  let lt = null; const relayout = () => { clearTimeout(lt); lt = setTimeout(() => { if (renderer && ACTIVE()){ layoutCover(); layoutLevel(); onSlide(visibleKind); } }, 120); };
  if (typeof ResizeObserver !== 'undefined'){ const ro = new ResizeObserver(relayout);
    ['pokerTable', 'fontScaleCtrl'].forEach(id => { const e = document.getElementById(id); if (e) ro.observe(e); });
    const pa = document.querySelector('#pokerTable .pot-amount'); if (pa) ro.observe(pa);
    document.querySelectorAll('[data-strip]').forEach(e => ro.observe(e)); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(300); });

  function rects(){
    const out = []; if (!renderer || !ACTIVE() || FX() === 'off' || canvas.style.display === 'none') return out;
    if (visibleKind === 'cover' && coverSet.opacity > .5){
      cards.forEach(c => { if (!c.mucked && !c.hide && !c.flying && c.mesh.visible) out.push(Object.assign({ kind: 'card', seat: c.seat }, cardBox(c.sx, c.sy))); });
      potStacks.forEach(st => { if (!st.hidden && st.recs.length) out.push(Object.assign({ kind: 'stack' }, stackBox(st, st.recs.length))); });
    }
    if (visibleKind === 'level' && levelSet.opacity > .5 && !levelSet.hiddenByRoom)
      levelBoxes.forEach(b => out.push(Object.assign({ kind: 'cluster' }, b)));
    return out;
  }

export default {
  init(c){ cfg = Object.assign(cfg, c); },
  setActive(on){
    if (!on){ halt(); return; }
    if (!renderer) return;
    if (dirty){ dirty = false; resize(); }
    [300, 900, 2200].forEach(ms => setTimeout(() => { if (renderer && ACTIVE()){ layoutCover(); layoutLevel(); kick(200); } }, ms));
    kick(400);
  },
  setMode, onSlide: k => onSlide(k), deal: () => { if (!renderer) return; layoutCover(); deal(); }, muck: i => renderer && muck(i), unmuck: i => renderer && unmuck(i),
  rebuyToPot, chipBurst, levelMoment,
  bigDeal, cancelStart,
  layout(redeal){ if (!renderer) return; resize(); if (redeal) deal(); onSlide(visibleKind); },
  debug: () => ({ loop: running, gl: !!renderer, frames, kind: visibleKind, shown: !!(canvas && canvas.style.display !== 'none' && canvas.classList.contains('on')), props: rects() })
};
