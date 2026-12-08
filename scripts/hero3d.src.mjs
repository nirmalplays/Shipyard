// Hero 3D scene for the public site: a real 3D phone playing the app video + floating iridescent crystals.
// Build: copy to a folder that has `three` and `esbuild` installed, then
//   npx esbuild hero3d.src.mjs --bundle --minify --format=iife --outfile=<repo>/website/hero3d.js
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, Shape, ExtrudeGeometry,
  ShapeGeometry, VideoTexture, TextureLoader, SRGBColorSpace, PointLight, AmbientLight, OctahedronGeometry, InstancedMesh, Object3D, PMREMGenerator, Color, ACESFilmicToneMapping,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const hero = document.querySelector('.hero');
const canvas = document.getElementById('h3d');
const video = document.querySelector('[data-h3d-video]');
if (hero && canvas) {
  try {
    boot();
  } catch (e) {
    console.warn('3D hero unavailable', e);
  }
}

function rounded(w, h, r) {
  const s = new Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function boot() {
  const mobile = window.matchMedia('(max-width: 900px)').matches;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene();
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 8);

  const violet = new PointLight(0x8b6bff, 60, 18); violet.position.set(-3, 2.5, 3.5); scene.add(violet);
  const lime = new PointLight(0xcdf54a, 34, 16); lime.position.set(3.5, -2, 2.5); scene.add(lime);
  scene.add(new AmbientLight(0xffffff, 0.25));

  // Phone: extruded rounded slab + screen plane carrying the video
  const W = 1.1, H = 2.3, D = 0.1;
  const phone = new Group();
  const body = new Mesh(
    new ExtrudeGeometry(rounded(W, H, 0.17), { depth: D, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 14 }),
    new MeshStandardMaterial({ color: 0x15151d, metalness: 0.85, roughness: 0.32 }),
  );
  body.position.z = -D / 2;
  phone.add(body);
  const sw = W - 0.1, sh = H - 0.1;
  const sg = new ShapeGeometry(rounded(sw, sh, 0.13), 14);
  const uv = sg.attributes.uv, pos = sg.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + sw / 2) / sw, (pos.getY(i) + sh / 2) / sh);
  // Show the poster still immediately; swap to the live video texture once it is really playing.
  const still = new TextureLoader().load('media/home.jpg');
  still.colorSpace = SRGBColorSpace;
  const screenMat = new MeshBasicMaterial({ map: still, toneMapped: false });
  if (video) {
    const goLive = () => {
      if (video.readyState < 2 || video.videoWidth === 0) return;
      const tex = new VideoTexture(video);
      tex.colorSpace = SRGBColorSpace;
      screenMat.map = tex; screenMat.needsUpdate = true;
    };
    video.addEventListener('playing', goLive, { once: true });
    if (!video.paused) goLive();
  }
  const screen = new Mesh(sg, screenMat);
  screen.position.z = D / 2 + 0.032;
  phone.add(screen);
  const rig = new Group();
  rig.add(phone);
  scene.add(rig);
  const cluster = new Group();
  scene.add(cluster);

  // Crystals
  const N = mobile ? 10 : 26;
  const crystals = new InstancedMesh(
    new OctahedronGeometry(0.2, 0),
    new MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.14, iridescence: 1, iridescenceIOR: 1.7, clearcoat: 1, clearcoatRoughness: 0.1 }),
    N,
  );
  const palette = [0x8b6bff, 0xcdf54a, 0xff8f6b, 0x7ad7ff, 0xc9baff].map((c) => new Color(c));
  const items = [];
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 1.9;
    items.push({
      x: Math.cos(a) * r * 1.15, y: Math.sin(a) * r * 1.2, z: -1.2 + Math.random() * 2.6,
      s: 0.22 + Math.random() * 0.85, rx: Math.random() * 6, ry: Math.random() * 6, sx: 0.2 + Math.random() * 0.5, sy: 0.2 + Math.random() * 0.5, ph: Math.random() * 6,
    });
    crystals.setColorAt(i, palette[i % palette.length]);
  }
  crystals.instanceColor.needsUpdate = true;
  cluster.add(crystals);
  const dummy = new Object3D();

  let px = 0, py = 0, tx = 0, ty = 0;
  window.addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; }, { passive: true });

  const fit = () => {
    const w = hero.clientWidth, h = hero.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const wide = w / h > 1.15;
    rig.position.set(wide ? 2.5 : 0, wide ? -0.1 : 1.2, 0);
    rig.scale.setScalar(wide ? 1.3 : 0.85);
    cluster.position.copy(rig.position);
    cluster.scale.setScalar(wide ? 1 : 0.8);
  };
  new ResizeObserver(fit).observe(hero);
  fit();

  let run = false, visible = true, raf = 0;
  const clock = { t: 0, last: performance.now() };
  const frame = (now) => {
    raf = 0;
    if (!run) return;
    const dt = Math.min(0.05, (now - clock.last) / 1000); clock.last = now; clock.t += dt * (calm ? 0.25 : 1);
    const t = clock.t;
    px += (tx - px) * 0.06; py += (ty - py) * 0.06;
    rig.rotation.y = -0.38 + px * 0.5 + Math.sin(t * 0.5) * 0.08;
    rig.rotation.x = py * 0.22 + Math.sin(t * 0.7) * 0.03;
    rig.rotation.z = 0.06;
    phone.position.y = Math.sin(t * 0.9) * 0.1;
    for (let i = 0; i < N; i++) {
      const it = items[i];
      dummy.position.set(it.x + Math.sin(t * it.sx + it.ph) * 0.25 + px * -0.25 * it.s, it.y + Math.cos(t * it.sy + it.ph) * 0.3, it.z + py * -0.1);
      dummy.rotation.set(it.rx + t * it.sx, it.ry + t * it.sy, 0);
      dummy.scale.setScalar(it.s);
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
    }
    crystals.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const sync = () => {
    const want = visible && !document.hidden;
    if (want && !run) { run = true; clock.last = performance.now(); if (video && video.paused) video.play().catch(() => {}); raf = requestAnimationFrame(frame); }
    if (!want && run) { run = false; if (raf) cancelAnimationFrame(raf); raf = 0; if (video) video.pause(); }
  };
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; sync(); }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  hero.classList.add('gl');
  sync();
}

