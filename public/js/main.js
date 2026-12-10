/* ============================================================
   ThreeStack — cinematic landing
   Three.js Digital Core scene (optional enhancement)
   ============================================================ */
let THREE;


const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let reduceMotion = motionPreference.matches;
const isDesktop = window.matchMedia("(min-width: 1020px)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;


/* ------------------------------------------------ three.js scene */
const heroEl = document.querySelector(".core-stage");
const canvas = document.getElementById("scene");


async function initScene() {
  THREE = await import("three");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isDesktop ? 1.5 : 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  camera.position.set(0, 1.4, 12);

  /* lights — ambient kept near zero, form from key + rim + layer points */
  scene.add(new THREE.HemisphereLight(0x8899ff, 0x0a0e17, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(-4, 8, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8b5cf6, 1.4);
  rim.position.set(3, 2, -6);
  scene.add(rim);
  const pCyan = new THREE.PointLight(0x22d3ee, 18, 20);
  const pViolet = new THREE.PointLight(0x8b5cf6, 14, 20);
  const pPink = new THREE.PointLight(0xf472b6, 14, 20);
  pCyan.position.set(2.5, 3.4, 2.5);
  pViolet.position.set(-3.2, 0.6, 2);
  pPink.position.set(0.5, -3.2, 3);
  scene.add(pCyan, pViolet, pPink);

  /* Digital Core model — fall back to procedural stack if it can't load */
  let core = null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let appJson;
    try {
      const res = await fetch("assets/models/ThreeStack-Digital-Core.json", { signal: controller.signal });
      if (!res.ok) throw new Error(`Model HTTP ${res.status}`);
      appJson = await res.json();
    } finally { clearTimeout(timeout); }

    const parsed = new THREE.ObjectLoader().parse(appJson.scene);
    core = parsed.getObjectByName("ThreeStack_Digital_Core") || parsed;
  } catch (err) {
    console.warn("Model load failed, using fallback stack", err);
    core = buildFallbackStack();
  }

  /* normalize scale + center */
  const box = new THREE.Box3().setFromObject(core);
  const size = box.getSize(new THREE.Vector3());
  const extent = Math.max(size.x, size.y, size.z);
  const scale = Number.isFinite(extent) && extent > 0 ? 4.6 / extent : 1;
  core.scale.setScalar(scale);
  box.setFromObject(core);
  const ctr = box.getCenter(new THREE.Vector3());
  core.position.sub(ctr);

  const rig = new THREE.Group(); // mouse parallax
  const spin = new THREE.Group(); // slow rotation
  spin.add(core);
  rig.add(spin);
  scene.add(rig);
  rig.position.x = 0;

  /* collect layer + orbit parts */
  const layers = ["Layer_01_Cyan", "Layer_02_Violet", "Layer_03_Magenta"]
    .map((n) => core.getObjectByName(n))
    .filter(Boolean)
    .sort((a, b) => b.position.y - a.position.y); // top → bottom
  const baseY = layers.map((l) => l.position.y);
  const orbits = ["Orbit_Cyan", "Orbit_Violet", "Orbit_Magenta"]
    .map((n) => core.getObjectByName(n))
    .filter(Boolean);

  /* particle field */
  const COUNT = isDesktop ? 1000 : 350;
  const pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const palette = [new THREE.Color(0x22d3ee), new THREE.Color(0x8b5cf6), new THREE.Color(0xf472b6), new THREE.Color(0x3b82f6)];
  for (let i = 0; i < COUNT; i++) {
    const r = 9 + Math.random() * 22;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 4;
    const c = palette[(Math.random() * palette.length) | 0];
    col.set([c.r, c.g, c.b], i * 3);
  }
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.045, vertexColors: true, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  scene.add(points);

  /* mouse parallax */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  if (finePointer) {
    window.addEventListener("pointermove", (e) => {
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    });
  }

  const scrollState = { sep: 0 };
  const centerY = core.position.y;
  let elapsed = 0, lastTime = null;
  let entranceDone = reduceMotion;
  let visible = true, frame = 0;
  function syncLoop() {
    if (!visible || document.hidden || reduceMotion) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastTime = null;
    } else if (!frame) frame = requestAnimationFrame(tick);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; syncLoop(); }, { threshold: 0 }).observe(heroEl);
  function renderStill() {
    entranceDone = true;
    layers.forEach((layer, i) => { layer.position.y = baseY[i]; });
    core.position.y = centerY;
    rig.rotation.x = 0;
    rig.rotation.y = 0;
    renderer.render(scene, camera);
    heroEl.classList.add("core-ready");
  }
  document.addEventListener('visibilitychange', () => {
    syncLoop();
    if (reduceMotion && visible && !document.hidden) renderStill();
  });
  motionPreference.addEventListener("change", e => {
    reduceMotion = e.matches;
    syncLoop();
    if (reduceMotion && visible && !document.hidden) renderStill();
  });

  function resize() {
    const w = Math.max(1, heroEl.clientWidth), h = Math.max(1, heroEl.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    rig.scale.setScalar(Math.min(1, camera.aspect) * 0.86);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    if (reduceMotion) renderStill();
  }
  resize();
  window.addEventListener("resize", resize);
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(heroEl);

  const applySep = (v) => {
    scrollState.sep = v;
    const spread = 3.0 * v;
    layers.forEach((l, i) => {
      const dir = i === 0 ? 1 : i === layers.length - 1 ? -1 : 0;
      l.position.y = baseY[i] + dir * spread;
    });
  };

  function tick(now) {
    frame = 0;
    if (reduceMotion) { renderStill(); return; }
    if (!visible || document.hidden) return;
    frame = requestAnimationFrame(tick);
    const dt = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;
    const t = elapsed;
    // The three layers settle into one stack once, rather than replaying on scroll.
    const progress = entranceDone ? 1 : Math.min(t / 0.7, 1);
    const remaining = Math.pow(1 - progress, 3);
    layers.forEach((layer, i) => {
      const direction = i === 0 ? 1 : i === layers.length - 1 ? -1 : 0;
      layer.position.y = baseY[i] + direction * (0.65 * remaining + 3 * scrollState.sep);
    });
    if (progress === 1) entranceDone = true;
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;

    spin.rotation.y = t * 0.15 + scrollState.sep * 1.4;
    core.position.y = centerY + Math.sin(t * 0.7) * 0.09;
    orbits.forEach((o, i) => { o.rotation.y = t * (0.35 + i * 0.14) * (i % 2 ? -1 : 1); });
    points.rotation.y = t * 0.02;
    rig.rotation.x = mouse.y * 0.08;
    rig.rotation.y = mouse.x * 0.16;
    camera.position.z = 12 - scrollState.sep * 5.5;
    camera.lookAt(rig.position.x * 0.85, 0, 0);
    renderer.render(scene, camera);
    heroEl.classList.add("core-ready");
  }
  if (reduceMotion) renderStill();
  else syncLoop();

  return {
    ready: Promise.resolve(),
    setScroll: applySep,
    get rig() { return rig; }, get spin() { return spin; }, get core() { return core; },
  };
}

/* procedural fallback — three glowing slabs + rings */
function buildFallbackStack() {
  const g = new THREE.Group();
  g.name = "ThreeStack_Digital_Core";
  const cols = [0x22d3ee, 0x8b5cf6, 0xf472b6];
  ["Layer_01_Cyan", "Layer_02_Violet", "Layer_03_Magenta"].forEach((n, i) => {
    const layer = new THREE.Group();
    layer.name = n;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.3, 0.28, 4, 1),
      new THREE.MeshStandardMaterial({ color: 0x0d1322, metalness: 0.6, roughness: 0.35, emissive: cols[i], emissiveIntensity: 0.25 })
    );
    mesh.rotation.y = Math.PI / 4;
    const edge = new THREE.Mesh(
      new THREE.CylinderGeometry(1.34, 1.34, 0.05, 4, 1),
      new THREE.MeshBasicMaterial({ color: cols[i] })
    );
    edge.rotation.y = Math.PI / 4;
    edge.position.y = -0.14;
    layer.add(mesh, edge);
    layer.position.y = 0.9 - i * 0.9;
    g.add(layer);
  });
  cols.forEach((c, i) => {
    const orbit = new THREE.Group();
    orbit.name = ["Orbit_Cyan", "Orbit_Violet", "Orbit_Magenta"][i];
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2 + i * 0.35, 0.012, 8, 90),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = Math.PI / 2 + (i - 1) * 0.28;
    orbit.add(ring);
    g.add(orbit);
  });
  return g;
}

/* ------------------------------------------------ boot sequence */
const scenePromise = new Promise(resolve => {
  const start = () => resolve(initScene());
  if (document.readyState === "complete") setTimeout(start, 0);
  else window.addEventListener("load", start, { once: true });
}).catch((e) => {
  console.warn("3D disabled:", e);
  canvas.style.display = "none";
  heroEl.classList.remove("core-ready");
  return { setScroll: () => {} };
});
