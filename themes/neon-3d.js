/* PREVIEW 10 theme NEON ARCADE: the 3D stage (three r170), from the approved mock-up poker-looks/neon/src/fx3d.js.
   One canvas behind the UI, created once and never destroyed (Off / another theme = loop stopped + canvas hidden).
   Perspective grid + stars + a few floating neon chips; bursts on events.
   DPR capped (1.5 full, 1 light), light = 30 fps and no floating chips, loop stops when the tab is hidden.
   PREVIEW 12 (battery): nothing runs while nothing changes. One frame is drawn when something changes (theme switch,
   Effects, resize, the page shown again) and the loop runs only during a moment (kick: surge, rebuy, bust, emoji,
   wake) until every effect has died down; then it draws the still frame and stops. */
import * as THREE from '../vendor/three.module.min.js';

let stage = null, isActive = () => true, frames = 0, active = false;
const BG = 0x07030f, MAG = new THREE.Color(0xff2bd6), CYA = new THREE.Color(0x22f2ff), RED = new THREE.Color(0xff3b5c), LIME = new THREE.Color(0xb4ff39);
let renderer = null, scene, camera, canvas = null;
let hLines, gridMat, vMat, stars, horizonGlow, floatChips = [], rainChips = [], floorRings = [], sparks = [];
let mode = null, raf = 0, last = 0, t = 0, speed = 1.2, surge = 0, tint = null, tintAmt = 0, shake = 0, busyUntil = 0;

function radialTex(inner, outer){
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, inner); gr.addColorStop(.35, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function chipFaceTex(col, suit){
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#12081f'; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.strokeStyle = col; g.lineWidth = 22; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#f4f0ff'; g.lineWidth = 22;
  for (let k = 0; k < 8; k++){ const a = k * Math.PI / 4; g.beginPath(); g.arc(128, 128, 112, a - .14, a + .14); g.stroke(); }
  g.strokeStyle = col; g.lineWidth = 5; g.setLineDash([10, 8]); g.beginPath(); g.arc(128, 128, 78, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = col; g.font = 'bold 96px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(suit + '\uFE0E', 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function chipSideTex(col){
  const c = document.createElement('canvas'); c.width = 256; c.height = 16; const g = c.getContext('2d');
  for (let k = 0; k < 16; k++){ g.fillStyle = k % 2 ? '#f4f0ff' : col; g.fillRect(k * 16, 0, 16, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function build(){
  canvas = document.createElement('canvas'); canvas.id = 'nxCanvas';
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  } catch (e) { renderer = null; return false; }
  canvas.addEventListener('webglcontextrestored', () => kick(0));   /* PREVIEW 12: no running loop to repaint it any more */
  renderer.setClearColor(BG, 1);
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(BG, 14, 62);
  camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .1, 140);
  camera.position.set(0, 1.5, 8); camera.lookAt(0, 3.4, -30);

  /* grid floor: cross lines (move toward camera) + long lines (static) */
  gridMat = new THREE.LineBasicMaterial({ color: MAG.clone(), transparent: true, opacity: .85, fog: true });
  vMat = new THREE.LineBasicMaterial({ color: MAG.clone(), transparent: true, opacity: .6, fog: true });
  const hp = [], vp = [];
  for (let z = -70; z <= 12; z += 2.5) hp.push(-70, 0, z, 70, 0, z);
  for (let x = -70; x <= 70; x += 2.5) vp.push(x, 0, -80, x, 0, 12);
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
  hLines = new THREE.LineSegments(hg, gridMat); scene.add(hLines);
  scene.add(new THREE.LineSegments(vg, vMat));
  /* dark floor plane under the grid so stars never show through the ground */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 120), new THREE.MeshBasicMaterial({ color: 0x0a0418 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -.02, -40); scene.add(floor);

  /* horizon glow band (additive) */
  horizonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(255,90,230,.9)', 'rgba(255,43,214,.35)'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: .75 }));
  horizonGlow.scale.set(150, 26, 1); horizonGlow.position.set(0, 0, -64); scene.add(horizonGlow);

  /* stars */
  const sp = [], N = 520;
  for (let k = 0; k < N; k++) sp.push((Math.random() - .5) * 160, 2 + Math.random() * 46, -30 - Math.random() * 50);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xe8e0ff, size: .18, sizeAttenuation: true, transparent: true, opacity: .8, fog: false, depthWrite: false }));
  scene.add(stars);

  /* chips: shared geometry, one material set per colour */
  const cols = ['#22f2ff', '#ff2bd6', '#b4ff39', '#ffbb2e'], suits = ['♠', '♥', '♦', '♣'];
  const geo = new THREE.CylinderGeometry(.75, .75, .16, 40);
  const mats = cols.map((c, k) => { const side = chipSideTex(c); side.wrapS = THREE.RepeatWrapping; side.repeat.set(2, 1);
    const face = new THREE.MeshBasicMaterial({ map: chipFaceTex(c, suits[k]) });
    return [new THREE.MeshBasicMaterial({ map: side }), face, face]; });
  const glowTex = cols.map(c => radialTex(c, c.replace('#', '#') + '55'));
  const makeChip = (k) => {
    const g = new THREE.Group(), m = new THREE.Mesh(geo, mats[k % 4]);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex[k % 4], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .55 }));
    halo.scale.set(3.4, 3.4, 1); g.add(halo); g.add(m); g.userData.mesh = m; g.userData.halo = halo; return g;
  };
  const spots = [[-8.3, 1.3, -4], [8.6, 2.3, -5], [-14, 12.5, -14], [14.5, 11.5, -15], [-17.5, 5.5, -20], [17.5, 7.2, -22], [-24, 15, -30], [25, 3.5, -30]];
  spots.forEach((p, k) => { const c = makeChip(k); c.position.set(p[0], p[1], p[2]); c.userData.base = p; c.userData.ph = Math.random() * 6.28;
    c.userData.spin = .3 + Math.random() * .5; c.userData.mesh.rotation.set(1.1 + Math.random() * .6, Math.random() * 6, .3); scene.add(c); floatChips.push(c); });
  for (let k = 0; k < 18; k++){ const c = makeChip(k); c.visible = false; c.userData.v = new THREE.Vector3(); scene.add(c); rainChips.push(c); }

  /* floor shock rings */
  const rg = new THREE.RingGeometry(.92, 1, 96);
  for (let k = 0; k < 3; k++){ const r = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: CYA.clone(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    r.rotation.x = -Math.PI / 2; r.position.set(0, .03, -10); r.visible = false; r.userData.age = 99; scene.add(r); floorRings.push(r); }

  /* spark bursts for emojis (2 pooled point clouds) */
  const sparkTex = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,.5)');
  for (let k = 0; k < 2; k++){
    const M = 70, pos = new Float32Array(M * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, map: sparkTex, size: .3, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    p.visible = false; p.userData = { age: 99, vel: new Float32Array(M * 3), M }; scene.add(p); sparks.push(p);
  }
  addEventListener('resize', () => { if (active) resize(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (active && mode !== 'off') kick(0); });
  return true;
}

function resize(){
  if (!renderer) return;
  const dpr = Math.min(window.devicePixelRatio || 1, mode === 'light' ? 1 : 1.5);
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 74 : 60;      /* portrait: a wider view so the floor still shows */
  camera.updateProjectionMatrix();
  clearChips();
  kick(0);                                        /* setSize clears the canvas: draw the still frame again */
}
/* a floating chip never sits over the slide dots (right edge) or the edges of the screen: such a chip stays out for this
   screen size. Its box = the chip's halo projected, through its whole bob (+-.35). */
const chipBox = c => { const b = c.userData.base, v = new THREE.Vector3(), out = [];
  [[0, -.6], [0, .6], [1.7, .6], [-1.7, .6], [1.7, -.6], [-1.7, -.6]].forEach(([dx, dy]) => { v.set(b[0] + dx, b[1] + dy, b[2]).project(camera); out.push([(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]); });
  const xs = out.map(q => q[0]), ys = out.map(q => q[1]); return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }; };
function clearChips(){
  if (!floatChips.length) return;
  camera.updateMatrixWorld(); const nd = document.getElementById('navDots'), q = nd ? nd.getBoundingClientRect() : null;
  floatChips.forEach(c => { const r = chipBox(c);
    c.userData.blocked = (q && q.height > 0 && r.r > q.left - 10 && r.l < q.right + 10 && r.b > q.top - 10 && r.t < q.bottom + 10) || r.r > innerWidth - 4;
    c.visible = mode === 'full' && !c.userData.blocked; });
}
function start(){ if (!raf && renderer && active && isActive() && mode !== 'off' && !document.hidden){ last = performance.now(); raf = requestAnimationFrame(frame); } }
function stop(){ if (raf) cancelAnimationFrame(raf); raf = 0; }
/* run for at least ms (0 = one frame), and on while any effect is still fading */
function kick(ms){ busyUntil = Math.max(busyUntil, performance.now() + (ms || 0)); start(); }
const fading = () => surge > 0 || tintAmt > 0 || shake > 0 || rainChips.some(c => c.visible) || floorRings.some(r => r.visible) || sparks.some(p => p.visible);
const canRun = () => !!renderer && active && isActive() && mode !== 'off';

function frame(now){
  if (!active || !isActive() || mode === 'off' || document.hidden){ raf = 0; return; }
  const busy = now < busyUntil || fading();
  raf = busy ? requestAnimationFrame(frame) : 0;   /* not busy: this frame is the still frame, then the loop stops */
  if (busy && mode === 'light' && now - last < 32) return;
  const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; t += dt;
  surge = Math.max(0, surge - dt * .9);
  const sp = speed * (1 + 9 * surge * surge);
  hLines.position.z = (hLines.position.z + sp * dt) % 2.5;
  /* grid colour: magenta, flashes to the event colour and back */
  tintAmt = Math.max(0, tintAmt - dt * 1.1);
  if (tint){ gridMat.color.copy(MAG).lerp(tint, tintAmt); vMat.color.copy(gridMat.color); }
  gridMat.opacity = .8 + .2 * tintAmt;
  horizonGlow.material.opacity = .7 + .3 * Math.sin(t * .8) * .3 + tintAmt * .5;
  stars.rotation.y = Math.sin(t * .02) * .05;
  shake = Math.max(0, shake - dt * 2.5);
  camera.position.x = (Math.random() - .5) * shake * .25; camera.position.y = 1.5 + (Math.random() - .5) * shake * .2;
  if (mode === 'full') floatChips.forEach(c => { const b = c.userData.base;
    c.position.y = b[1] + Math.sin(t * .7 + c.userData.ph) * .35; c.userData.mesh.rotation.y += dt * c.userData.spin * (1 + 4 * surge);
    c.userData.mesh.rotation.x = 1.1 + Math.sin(t * .4 + c.userData.ph) * .35; });
  rainChips.forEach(c => { if (!c.visible) return; const v = c.userData.v; v.y -= 9.8 * dt;
    c.position.addScaledVector(v, dt); c.userData.mesh.rotation.x += dt * 5; c.userData.mesh.rotation.z += dt * 3;
    if (c.position.y < -1.5) c.visible = false; });
  floorRings.forEach(r => { if (!r.visible) return; r.userData.age += dt; const a = r.userData.age / 1.4;
    if (a >= 1){ r.visible = false; return; } const s = 1 + a * 38; r.scale.set(s, s, s); r.material.opacity = (1 - a) * .95; });
  sparks.forEach(p => { if (!p.visible) return; const u = p.userData; u.age += dt; if (u.age > 1.1){ p.visible = false; return; }
    const pos = p.geometry.attributes.position.array; for (let k = 0; k < u.M * 3; k += 3){ u.vel[k + 1] -= 3 * dt; pos[k] += u.vel[k] * dt; pos[k + 1] += u.vel[k + 1] * dt; pos[k + 2] += u.vel[k + 2] * dt; }
    p.geometry.attributes.position.needsUpdate = true; p.material.opacity = 1 - u.age / 1.1; });
  renderer.render(scene, camera); frames++;
}

function ring(color, z){ const r = floorRings.find(x => !x.visible) || floorRings[0]; r.material.color.copy(color); r.userData.age = 0; r.position.z = z; r.scale.set(1, 1, 1); r.visible = true; }

function setMode(m){
  mode = m;
  if (m === 'off'){ stop(); if (canvas) canvas.style.display = 'none'; stage.classList.remove('nx-canvas'); return; }
  if (!renderer){ if (canvas || !build()){ stage.classList.remove('nx-canvas'); return; } }
  if (!canvas.parentNode) stage.appendChild(canvas);
  canvas.style.display = ''; stage.classList.add('nx-canvas');
  floatChips.forEach(c => { c.visible = m === 'full' && !c.userData.blocked; });
  stars.visible = true;
  resize(); kick(600);
}

export default {
  init(c){ stage = c.stage; isActive = c.isActive || isActive; },
  setActive(on){ active = on; if (on){ if (renderer && mode !== 'off'){ resize(); kick(1000); } } else stop(); },   /* theme switch: a short moment */
  setMode, resize,
  wake(ms){ if (canRun()) kick(ms == null ? 1200 : ms); },
  debug: () => ({ loop: !!raf, gl: !!renderer, frames, shown: !!(canvas && canvas.parentNode && canvas.style.display !== 'none'),
    chips: renderer && active && mode === 'full' ? floatChips.filter(c => c.visible).map(c => Object.assign({ kind: 'chip' }, chipBox(c))) : [] }),
  surge(amount){ if (!canRun()) return; surge = Math.min(1, amount == null ? 1 : amount); tint = CYA; tintAmt = amount == null ? 1 : amount; ring(CYA, -8); setTimeout(() => { if (canRun()){ ring(MAG, -8); kick(0); } }, 160); kick(0); },
  rebuy(){ if (!canRun()) return; kick(0); tint = LIME; tintAmt = .8; surge = Math.max(surge, .35);
    rainChips.forEach((c, k) => { c.visible = true; c.position.set((Math.random() - .5) * 16, 9 + Math.random() * 5, -2 - Math.random() * 8);
      c.userData.v.set((Math.random() - .5) * 2, -Math.random() * 3, 0); c.userData.mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0); }); },
  bust(){ if (!canRun()) return; tint = RED; tintAmt = 1; shake = 1; ring(RED, -6); kick(0); },
  emoji(xFrac){ if (!canRun()) return; kick(0); const p = sparks.find(s => !s.visible) || sparks[0], u = p.userData, pos = p.geometry.attributes.position.array;
    /* screen x (bottom of the screen) -> a point in front of the camera */
    const v = new THREE.Vector3(xFrac * 2 - 1, -.55, .5).unproject(camera), dir = v.sub(camera.position).normalize(), at = camera.position.clone().addScaledVector(dir, 7);
    for (let k = 0; k < u.M * 3; k += 3){ pos[k] = at.x; pos[k + 1] = at.y; pos[k + 2] = at.z;
      const a = Math.random() * 6.283, s = .8 + Math.random() * 1.6; u.vel[k] = Math.cos(a) * s; u.vel[k + 1] = Math.abs(Math.sin(a)) * s + 1.5; u.vel[k + 2] = (Math.random() - .5) * 2; }
    p.material.color.setHSL(Math.random(), 1, .72); u.age = 0; p.visible = true; p.geometry.attributes.position.needsUpdate = true; }
};
