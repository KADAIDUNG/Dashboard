import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { registerGlbSlot, applyAvailableGlbModels, updateGlbMixers } from './glbModels.js';

const params = new URLSearchParams(window.location.search);
const isEmbedded = params.get('embed') === '1';

const backBtn = document.getElementById('btn-back-global');
if (isEmbedded && backBtn) {
  backBtn.style.display = 'inline-flex';
  backBtn.addEventListener('click', () => {
    window.parent?.postMessage({ type: 'CLOSE_OFFICE_3D' }, '*');
  });
}

// =========================================================================
// 1. SCENE, CAMERA, RENDERERS & POST-PROCESSING BLOOM
// =========================================================================
const host = document.getElementById('canvas-host');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090f1c);
scene.fog = new THREE.FogExp2(0x090f1c, 0.0068);

const isMobileDevice = window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches;
const getResponsiveFov = () => (window.innerWidth < window.innerHeight ? 46 : 34);

const camera = new THREE.PerspectiveCamera(getResponsiveFov(), window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(-18.5, 19.5, 22.5);

const renderer = new THREE.WebGLRenderer({ antialias: !isMobileDevice || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.15 : 1.25)); // crisp + 2.5x smoother GPU FPS
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // Bake static shadows once -> huge 60fps boost with AAA GLBs!
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.78;
host.appendChild(renderer.domElement);

// True PBR Image-Based Lighting (IBL) — controlled intensity for rich cinematic contrast
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.28;
pmremGenerator.dispose();

// CSS2D Renderer for razor-sharp glassmorphic labels
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.style.position = 'fixed';
labelRenderer.domElement.style.top = '0';
labelRenderer.domElement.style.left = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
labelRenderer.domElement.style.zIndex = '15';
host.appendChild(labelRenderer.domElement);

// Post-processing Composer with UnrealBloomPass for real LED glow
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.28, // strength — subtle cinematic glow on monitors & warm highlights
  0.42, // radius
  0.95  // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

let bloomEnabled = false;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0.2, 0.6, 0.4);
controls.minDistance = 7;
controls.maxDistance = 48;
controls.maxPolarAngle = Math.PI / 2.08;

// =========================================================================
// 2. CINEMATIC GOLDEN-HOUR ARCHITECTURAL LIGHTING (Warm Key + Cool Shadows)
// =========================================================================
const hemiLight = new THREE.HemisphereLight(0x7aa2d4, 0x202736, 0.30);
scene.add(hemiLight);

// Dramatic warm golden-hour raking sunlight casting long crisp architectural shadows
const keyLight = new THREE.DirectionalLight(0xffdca3, 1.55);
keyLight.position.set(-20, 16, 14);
keyLight.castShadow = true;
const officeShadowRes = isMobileDevice ? 1024 : 2048;
keyLight.shadow.mapSize.set(officeShadowRes, officeShadowRes);
keyLight.shadow.camera.left = -17;
keyLight.shadow.camera.right = 17;
keyLight.shadow.camera.top = 16;
keyLight.shadow.camera.bottom = -16;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.022;
scene.add(keyLight);

// Subtle cool twilight sky bounce fill (creates rich warm-key / cool-shadow depth)
const frontFill = new THREE.DirectionalLight(0x6b9be8, 0.18);
frontFill.position.set(16, 12, 18);
scene.add(frontFill);

// Crisp cyan-blue cinematic back rim separating silhouettes from dark backdrop
const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.28);
rimLight.position.set(14, 12, -18);
scene.add(rimLight);

// Focused warm architectural pendant pools over Meeting Table & Boss Executive Desk
const meetingPoolLight = new THREE.PointLight(0xffcb85, 2.2, 14, 1.6);
meetingPoolLight.position.set(-3.8, 4.4, 6.2);
scene.add(meetingPoolLight);

const bossPoolLight = new THREE.PointLight(0xffd49a, 2.4, 13, 1.6);
bossPoolLight.position.set(7.5, 4.4, 5.2);
scene.add(bossPoolLight);

// =========================================================================
// 3. PHOTOREALISTIC PROCEDURAL PBR TEXTURES (PORCELAIN, WOOD, RUG, AO)
// =========================================================================
function createPorcelainFloorPBR() {
  const size = 1024;
  const cCol = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  const cBmp = document.createElement('canvas');
  cCol.width = cRgh.width = cBmp.width = size;
  cCol.height = cRgh.height = cBmp.height = size;

  const ctx = cCol.getContext('2d');
  const rCtx = cRgh.getContext('2d');
  const bCtx = cBmp.getContext('2d');

  // Grout base
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8'; // matte grout
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040'; // recessed grout
  bCtx.fillRect(0, 0, size, size);

  const step = 256; // 4x4 porcelain tiles per repeat
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const x0 = tx * step + 3;
      const y0 = ty * step + 3;
      const w = step - 6;
      const shade = 232 + ((tx * 3 + ty * 5) % 5);

      // Subtle warm-neutral porcelain tile base
      ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 3})`;
      ctx.fillRect(x0, y0, w, w);

      // Delicate natural Carrara stone veining per tile
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, w, w);
      ctx.clip();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
      ctx.lineWidth = 1.6;
      for (let v = 0; v < 3; v++) {
        const seed = tx * 11 + ty * 17 + v * 7;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + ((seed * 37) % w));
        ctx.bezierCurveTo(
          x0 + w * 0.35, y0 + ((seed * 53) % w),
          x0 + w * 0.7, y0 + ((seed * 29) % w),
          x0 + w, y0 + ((seed * 41) % w)
        );
        ctx.stroke();
      }
      ctx.restore();

      // Satin porcelain roughness (0.36 — soft realistic reflection, zero glare!)
      rCtx.fillStyle = '#5c5c5c';
      rCtx.fillRect(x0, y0, w, w);

      // Raised flat tile surface on bump map
      bCtx.fillStyle = '#d8d8d8';
      bCtx.fillRect(x0, y0, w, w);
    }
  }

  const map = new THREE.CanvasTexture(cCol);
  const roughnessMap = new THREE.CanvasTexture(cRgh);
  const bumpMap = new THREE.CanvasTexture(cBmp);
  [map, roughnessMap, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 6);
    t.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, roughnessMap, bumpMap };
}

function createContactShadowTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function createRugTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#243044';
  ctx.fillRect(0, 0, 512, 512);
  // Fine woven carpet texture
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 6) {
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(x, 0, 2, 512);
  }
  // Subtle executive stitched border
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 476, 476);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const floorPBR = createPorcelainFloorPBR();
const contactShadowTex = createContactShadowTex();
const rugTex = createRugTexture();

function createScreenTexture(accent = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 144;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#091426';
  ctx.fillRect(0, 0, 256, 144);

  // Top bar
  ctx.fillStyle = '#132644';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillStyle = accent;
  ctx.fillRect(8, 6, 48, 6);

  // CAD / Dashboard wireframe blocks
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(12, 28, 132, 98);
  ctx.beginPath();
  ctx.moveTo(12, 78); ctx.lineTo(144, 78);
  ctx.moveTo(78, 28); ctx.lineTo(78, 126);
  ctx.stroke();

  // Right sidebar metrics
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i === 0 ? accent : '#334155';
    ctx.fillRect(156, 30 + i * 18, 84 - i * 8, 9);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlueprintTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e4c8a';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 192); ctx.stroke(); }
  for (let y = 0; y < 192; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 140, 110);
  ctx.strokeRect(44, 44, 100, 70);
  ctx.beginPath();
  ctx.arc(204, 80, 26, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodTexture(baseHex, grainHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = grainHex;
  for (let i = 0; i < 65; i++) {
    ctx.globalAlpha = 0.08 + (i % 5) * 0.03;
    ctx.lineWidth = 1 + (i % 3);
    const y = (i / 65) * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const oakWoodTex = createWoodTexture('#e8b63a', '#9a610c');
const walnutWoodTex = createWoodTexture('#6b3e26', '#331a0d');
const screenTexCyan = createScreenTexture('#38bdf8');
const screenTexAmber = createScreenTexture('#fbbf24');
const screenTexEmerald = createScreenTexture('#34d399');
const blueprintTex = createBlueprintTexture();

// Shared Materials (ArchViz PBR — Satin Porcelain + Oak Yellow + Walnut Brown + Anodized Aluminum)
const matDarkPlinth = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.35 });
const matWall = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.88, metalness: 0.0 });
const matWallTrim = new THREE.MeshStandardMaterial({ color: 0xb8c4d4, roughness: 0.34, metalness: 0.55 });
const matDeskTop = new THREE.MeshStandardMaterial({
  map: oakWoodTex,
  bumpMap: oakWoodTex,
  bumpScale: 0.008,
  roughness: 0.38,
  metalness: 0.05,
}); // Bàn nhân viên vân gỗ sồi vàng
const matBossDesk = new THREE.MeshStandardMaterial({
  map: walnutWoodTex,
  bumpMap: walnutWoodTex,
  bumpScale: 0.01,
  roughness: 0.28,
  metalness: 0.08,
}); // Bàn sếp vân gỗ óc chó nâu bóng mờ
const matBossPedestal = new THREE.MeshStandardMaterial({ color: 0x452414, roughness: 0.45, metalness: 0.08 });
const matDeskMetal = new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.34, metalness: 0.65 });
const matLeather = new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.38, metalness: 0.08 });
const matPaperWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
const matDivider = new THREE.MeshPhysicalMaterial({
  color: 0xe2e8f0,
  roughness: 0.22,
  metalness: 0.05,
  transparent: true,
  opacity: 0.78,
});
const matGlassWindow = new THREE.MeshStandardMaterial({
  color: 0xcbe8fb,
  roughness: 0.08,
  metalness: 0.22,
  transparent: true,
  opacity: 0.30,
});
const matChairFabric = new THREE.MeshStandardMaterial({ color: 0x222c3c, roughness: 0.78, metalness: 0.04 });
const matChrome = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.14, metalness: 0.92 });

// =========================================================================
// 4. ARCHITECTURAL CUTAWAY SHELL (24m x 18m)
// =========================================================================
const W = 24;
const D = 18;
const wallH = 3.5;

const officeGroup = new THREE.Group();
scene.add(officeGroup);

// Thick beveled architectural base plinth
const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 1.0, 0.9, D + 1.0), matDarkPlinth);
plinth.position.set(0, -0.45, 0);
plinth.receiveShadow = true;
officeGroup.add(plinth);

// Subtle cyan tech accent strip embedded on front-right plinth face
const plinthStripMat = new THREE.MeshStandardMaterial({
  color: 0x7dd3fc,
  emissive: 0x38bdf8,
  emissiveIntensity: 1.5,
  roughness: 0.2,
});
const plinthStrip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.06, 0.05), plinthStripMat);
plinthStrip.position.set(3.8, -0.25, D / 2 + 0.51);
officeGroup.add(plinthStrip);

// Satin-matte Porcelain Ceramic Floor (PBR map + roughnessMap + bumpMap -> soft natural reflections!)
const floor = new THREE.Mesh(
  new THREE.BoxGeometry(W, 0.08, D),
  new THREE.MeshStandardMaterial({
    map: floorPBR.map,
    roughnessMap: floorPBR.roughnessMap,
    bumpMap: floorPBR.bumpMap,
    bumpScale: 0.012,
    roughness: 0.92,
    metalness: 0.05,
  })
);
floor.position.set(0, 0.0, 0);
floor.receiveShadow = true;
officeGroup.add(floor);

// Woven Executive Carpet Rug under Trưởng Phòng Văn Hưng's desk
const bossRug = new THREE.Mesh(
  new THREE.BoxGeometry(6.8, 0.016, 5.8),
  new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92, metalness: 0.0 })
);
bossRug.position.set(7.6, 0.048, 5.1);
bossRug.receiveShadow = true;
officeGroup.add(bossRug);

// Back & Left Panoramic Curtain Walls with Baseboard Skirting & Roller Blinds
const matSkirting = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.2 });
const matBlind = new THREE.MeshStandardMaterial({
  color: 0xf1f5f9,
  roughness: 0.82,
  transparent: true,
  opacity: 0.78,
});

function buildWindowWall(length, pos, rotY) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  // Lower solid knee wall + architectural baseboard skirting trim (len chân tường)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(length, 0.75, 0.36), matWall);
  lower.position.y = 0.375;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  const skirting = new THREE.Mesh(new THREE.BoxGeometry(length - 0.1, 0.11, 0.03), matSkirting);
  skirting.position.set(0, 0.095, 0.19);
  g.add(skirting);

  // Upper cornice header
  const upper = new THREE.Mesh(new THREE.BoxGeometry(length, 0.42, 0.40), matWall);
  upper.position.y = wallH - 0.21;
  upper.castShadow = true;
  g.add(upper);

  // Top metallic trim cap
  const cap = new THREE.Mesh(new THREE.BoxGeometry(length + 0.04, 0.06, 0.44), matWallTrim);
  cap.position.y = wallH + 0.03;
  g.add(cap);

  // Tinted glass curtain panel + slim aluminum window sill
  const glassH = wallH - 1.17;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(length - 0.4, glassH, 0.06), matGlassWindow);
  glass.position.y = 0.75 + glassH / 2;
  g.add(glass);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(length - 0.3, 0.04, 0.42), matWallTrim);
  sill.position.y = 0.76;
  g.add(sill);

  // Vertical architectural mullions + realistic partially lowered roller blinds
  const bays = Math.max(3, Math.round(length / 3.4));
  const bayW = length / bays;
  for (let i = 0; i <= bays; i++) {
    const x = -length / 2 + i * bayW;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.20, wallH, 0.38), matWall);
    mullion.position.set(x, wallH / 2, 0);
    mullion.castShadow = true;
    g.add(mullion);

    // Subtle roller blind per window bay (varied natural drop height)
    if (i < bays) {
      const dropH = 0.48 + ((i * 7) % 3) * 0.24;
      const blind = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.26, dropH, 0.02), matBlind);
      blind.position.set(x + bayW / 2, wallH - 0.42 - dropH / 2, 0.10);
      g.add(blind);
      const blindBar = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.24, 0.025, 0.03), matWallTrim);
      blindBar.position.set(x + bayW / 2, wallH - 0.42 - dropH, 0.10);
      g.add(blindBar);
    }
  }
  officeGroup.add(g);
}

buildWindowWall(W + 0.4, new THREE.Vector3(0, 0, -D / 2), 0);
buildWindowWall(D + 0.4, new THREE.Vector3(-W / 2, 0, 0), Math.PI / 2);

// Low cutaway framing walls on front-right & right side
const rightLowWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, D), matWall);
rightLowWall.position.set(W / 2, 0.45, 0);
rightLowWall.castShadow = true;
officeGroup.add(rightLowWall);

const frontLowWall = new THREE.Mesh(new THREE.BoxGeometry(W, 0.55, 0.30), matWall);
frontLowWall.position.set(0, 0.275, D / 2);
frontLowWall.castShadow = true;
officeGroup.add(frontLowWall);

// =========================================================================
// 5. LED GREEN PLANTER BOXES ALONG WALLS + MOVABLE REGISTRY
// =========================================================================
const movableItems = new Map();
const dragHitMeshes = [];
let spareWsCounter = 0;
let planterCounter = 0;

function registerMovable(id, label, group, hitW, hitH, hitD, hitOffset = [0, 0.7, 0], staffMeta = null, cloneSpec = null, defaultScale = 1) {
  const isFlatZone = id.startsWith('zone-');
  if (defaultScale !== 1) {
    if (isFlatZone) group.scale.set(defaultScale, 1, defaultScale);
    else group.scale.set(defaultScale, defaultScale, defaultScale);
  }
  const rec = {
    id,
    label,
    defaultLabel: label,
    group,
    defaultPos: group.position.clone(),
    defaultRot: group.rotation.y,
    defaultScale,
    scale: defaultScale,
    deleted: false,
    isFlatZone,
    isTag: id.startsWith('tag-'),
    isClone: id.startsWith('clone-'),
    ringRadius: Math.max(hitW, hitD) * 0.56,
    staffMeta,
    cloneSpec,
  };
  movableItems.set(id, rec);

  const dragHit = new THREE.Mesh(
    new THREE.BoxGeometry(hitW, hitH, hitD),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  dragHit.position.set(hitOffset[0], hitOffset[1], hitOffset[2]);
  dragHit.userData = { movableId: id };
  group.add(dragHit);
  dragHitMeshes.push(dragHit);

  // Soft grounded Ambient Occlusion contact shadow decal beneath every physical object!
  if (!isFlatZone && !id.startsWith('tag-')) {
    const aoShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(hitW * 1.15, hitD * 1.15),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    aoShadow.rotation.x = -Math.PI / 2;
    aoShadow.position.set(hitOffset[0], 0.046, hitOffset[2]);
    group.add(aoShadow);
  }
  return rec;
}

const matLeaf1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
const matLeaf2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });
const matLeaf3 = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.72 });
const matGreenLed = new THREE.MeshStandardMaterial({
  color: 0x86efac,
  emissive: 0x22c55e,
  emissiveIntensity: 1.85,
  roughness: 0.2,
});

function addLedPlanter(x, z, lenX, lenZ, customId = null) {
  planterCounter += 1;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const box = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.46, lenZ), matDarkPlinth);
  box.position.y = 0.23;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);

  // Glowing emerald LED rim
  const rim = new THREE.Mesh(new THREE.BoxGeometry(lenX + 0.04, 0.045, lenZ + 0.04), matGreenLed);
  rim.position.y = 0.46;
  g.add(rim);

  // Lush foliage clusters
  const count = Math.max(4, Math.round(Math.max(lenX, lenZ) * 2.4));
  const leafGeo = new THREE.ConeGeometry(0.24, 0.62, 5);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const lx = lenX > lenZ ? -lenX / 2 + 0.35 + t * (lenX - 0.7) : (Math.random() - 0.5) * (lenX * 0.4);
    const lz = lenZ > lenX ? -lenZ / 2 + 0.35 + t * (lenZ - 0.7) : (Math.random() - 0.5) * (lenZ * 0.4);

    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(leafGeo, k % 3 === 0 ? matLeaf2 : k % 2 === 0 ? matLeaf1 : matLeaf3);
      const ang = (k / 5) * Math.PI * 2 + i * 0.7;
      m.position.set(lx + Math.cos(ang) * 0.14, 0.62 + (k % 2) * 0.1, lz + Math.sin(ang) * 0.14);
      m.rotation.set(Math.sin(ang) * 0.45, ang, Math.cos(ang) * 0.45);
      m.scale.set(0.75 + (k % 3) * 0.14, 0.8 + ((i + k) % 3) * 0.18, 0.75);
      g.add(m);
    }
  }
  const pid = customId || `planter-${planterCounter}`;
  registerMovable(pid, `Bồn cây LED #${planterCounter}`, g, lenX + 0.2, 1.1, lenZ + 0.2, [0, 0.55, 0], null, {
    type: 'planter', lenX, lenZ,
  });
  officeGroup.add(g);
  return movableItems.get(pid);
}

// (Planters & old LED floor zones removed to match clean Phòng Bộ Phận Kho layout)

// =========================================================================
// 6. GLOWING ROUNDED-RECTANGLE LED FLOOR ZONES
// =========================================================================
function addGlowingZoneOutline(cx, cz, width, depth, hexColor, label = 'Khu LED', radius = 0.65) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);

  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.4, hd * 0.4);
  const pts = [];
  const segs = 8;

  const corners = [
    { x: hw - r, z: -hd + r, a0: -Math.PI / 2, a1: 0 },
    { x: hw - r, z: hd - r, a0: 0, a1: Math.PI / 2 },
    { x: -hw + r, z: hd - r, a0: Math.PI / 2, a1: Math.PI },
    { x: -hw + r, z: -hd + r, a0: Math.PI, a1: Math.PI * 1.5 },
  ];

  corners.forEach((c) => {
    for (let i = 0; i <= segs; i++) {
      const a = c.a0 + ((c.a1 - c.a0) * i) / segs;
      pts.push(new THREE.Vector3(c.x + Math.cos(a) * r, 0.065, c.z + Math.sin(a) * r));
    }
  });

  const curve = new THREE.CatmullRomCurve3(pts, true);
  const tubeGeo = new THREE.TubeGeometry(curve, 96, 0.042, 8, true);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: hexColor,
    emissive: hexColor,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  g.add(new THREE.Mesh(tubeGeo, tubeMat));

  // Subtle floor tint pad inside the zone
  const padMat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.15, depth - 0.15), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.046, 0);
  g.add(pad);

  const zid = `zone-${label}`;
  registerMovable(zid, `Khung LED: ${label}`, g, width, 0.14, depth, [0, 0.07, 0], null, {
    type: 'zone', width, depth, hexColor, label, radius,
  });
  officeGroup.add(g);
  return movableItems.get(zid);
}

// (Old 4 LED floor zones omitted for clean Phòng Bộ Phận Kho layout)

// =========================================================================
// 7. WORKSTATION, ERGONOMIC CHAIR & STYLIZED SEATED STAFF BUILDERS
// =========================================================================
const interactiveHits = [];
const animatedStaff = [];
const animatedGlbStaff = [];

function registerGlbSeatedIdle(wrapper) {
  wrapper.matrixAutoUpdate = true;
  animatedGlbStaff.push({
    wrapper,
    baseY: wrapper.position.y,
    phase: Math.random() * Math.PI * 2,
  });
}

const matChairOrange = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.72, metalness: 0.04 }); // Tựa ghế nhân viên màu cam đậm
const matChairIvory = new THREE.MeshStandardMaterial({ color: 0xeae6de, roughness: 0.42, metalness: 0.05 });  // Ghế sếp màu trắng đục sang trọng

function createChair(isExecutive = false) {
  const g = new THREE.Group();
  const matSeat = isExecutive ? matChairIvory : matChairFabric;
  const matBack = isExecutive ? matChairIvory : matChairOrange;
  const matArmPad = isExecutive ? matChairIvory : matChairFabric;

  // Pneumatic center cylinder + adjustment lever
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.36, 12), matChrome);
  stem.position.y = 0.23;
  g.add(stem);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.02), matDeskMetal);
  lever.position.set(0.10, 0.39, 0.02);
  g.add(lever);

  // 5-star chrome base with actual black rolling caster wheels
  const wheelGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.036), matChrome);
    leg.position.set(Math.cos(a) * 0.14, 0.065, Math.sin(a) * 0.14);
    leg.rotation.y = -a;
    g.add(leg);

    const wheel = new THREE.Mesh(wheelGeo, matDeskMetal);
    wheel.rotation.z = Math.PI / 2;
    wheel.rotation.y = -a;
    wheel.position.set(Math.cos(a) * 0.26, 0.03, Math.sin(a) * 0.26);
    g.add(wheel);
  }

  // Contoured seat cushion + under-seat mechanism
  const mech = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.22), matDeskMetal);
  mech.position.y = 0.40;
  g.add(mech);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(isExecutive ? 0.54 : 0.48, 0.075, isExecutive ? 0.50 : 0.46), matSeat);
  seat.position.y = 0.445;
  seat.castShadow = true;
  g.add(seat);

  // Curved spine connector & lumbar support bar
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.04), matDeskMetal);
  spine.position.set(0, 0.60, -0.235);
  spine.rotation.x = -0.08;
  g.add(spine);

  const backH = isExecutive ? 0.68 : 0.54;
  const back = new THREE.Mesh(new THREE.BoxGeometry(isExecutive ? 0.50 : 0.44, backH, 0.055), matBack);
  back.position.set(0, 0.48 + backH / 2, -0.215);
  back.rotation.x = -0.10;
  back.castShadow = true;
  g.add(back);

  const lumbar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.03), matChrome);
  lumbar.position.set(0, 0.66, -0.245);
  g.add(lumbar);

  // Contoured ergonomic headrest
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.05), matBack);
  headrest.position.set(0, isExecutive ? 1.24 : 1.10, -0.245);
  headrest.rotation.x = 0.08;
  g.add(headrest);

  // T-shaped padded armrests with vertical risers
  const armX = isExecutive ? 0.275 : 0.245;
  [-armX, armX].forEach((ax) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.20, 0.04), isExecutive ? matChrome : matDeskMetal);
    post.position.set(ax, 0.53, -0.04);
    g.add(post);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.032, 0.28), matArmPad);
    pad.position.set(ax, 0.635, -0.02);
    g.add(pad);
  });
  registerGlbSlot(isExecutive ? 'chair_boss' : 'chair_staff', g, { targetHeight: isExecutive ? 1.32 : 1.22 });
  return g;
}

function createLaptop(screenTex = screenTexCyan) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.014, 0.24), matChrome);
  base.position.y = 0.007;
  g.add(base);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.004, 0.12), matDeskMetal);
  kb.position.set(0, 0.015, -0.02);
  g.add(kb);

  const lid = new THREE.Group();
  lid.position.set(0, 0.014, -0.115);
  lid.rotation.x = -0.35;
  const lidBack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.01), matChrome);
  lidBack.position.y = 0.11;
  lid.add(lidBack);
  const lidScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.31, 0.19),
    new THREE.MeshStandardMaterial({ map: screenTex, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0.7 })
  );
  lidScreen.position.set(0, 0.11, 0.006);
  lid.add(lidScreen);
  g.add(lid);
  return g;
}

// =========================================================================
// HIGH-CRAFT PROCEDURAL FACE TEXTURE & SCULPTED HEAD / TORSO BUILDERS
// =========================================================================
const faceTexCache = {};
function getFaceTexture(isF) {
  const key = isF ? 'f' : 'm';
  if (faceTexCache[key]) return faceTexCache[key];

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Warm natural skin base
  const baseSkin = isF ? '#f2ccb0' : '#e6ba97';
  const shadeSkin = isF ? '#dfa986' : '#cf9b76';
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, baseSkin);
  g.addColorStop(0.75, baseSkin);
  g.addColorStop(1, shadeSkin);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Front face center on equirectangular sphere (u = 0.5 -> x = 256, v = 0.52 -> y = 134)
  const cx = 256;
  const cy = 134;

  // Soft natural cheek blush
  [-42, 42].forEach((ox) => {
    const cg = ctx.createRadialGradient(cx + ox, cy + 16, 2, cx + ox, cy + 16, 22);
    cg.addColorStop(0, isF ? 'rgba(235, 120, 110, 0.28)' : 'rgba(210, 115, 95, 0.16)');
    cg.addColorStop(1, 'rgba(235, 120, 110, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + 16, 22, 0, Math.PI * 2);
    ctx.fill();
  });

  // Eyebrows (clean natural arch high above eyes)
  ctx.strokeStyle = '#1c1917';
  ctx.lineCap = 'round';
  ctx.lineWidth = isF ? 4.2 : 5.6;
  [-28, 28].forEach((ox) => {
    const s = Math.sign(ox);
    ctx.beginPath();
    ctx.moveTo(cx + ox - s * 14, cy - 20);
    ctx.quadraticCurveTo(cx + ox, cy - 26, cx + ox + s * 14, cy - 19);
    ctx.stroke();
  });

  // Expressive Eyes (sclera + espresso iris + pupil + white catchlight + upper lash)
  [-27, 27].forEach((ox) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx + ox, cy - 4, 12, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#291b12';
    ctx.beginPath();
    ctx.arc(cx + ox, cy - 4, 6.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx + ox, cy - 4, 3.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + ox + 2.2, cy - 6.2, 2.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = isF ? 3.0 : 2.4;
    ctx.beginPath();
    ctx.arc(cx + ox, cy - 2, 12.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  });

  // Subtle nose bridge shadow
  ctx.strokeStyle = 'rgba(145, 92, 62, 0.42)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 2, cy - 1);
  ctx.lineTo(cx - 4, cy + 13);
  ctx.quadraticCurveTo(cx, cy + 17, cx + 4, cy + 13);
  ctx.stroke();

  // Friendly natural smile
  ctx.strokeStyle = isF ? '#b45353' : '#944f40';
  ctx.lineWidth = isF ? 3.8 : 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 28);
  ctx.quadraticCurveTo(cx, cy + 37, cx + 15, cy + 28);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTexCache[key] = tex;
  return tex;
}

function buildSculptedHead({ isF, hairColor = 0x181920, hairStyle = 'short', hasGlasses = false }) {
  const headGroup = new THREE.Group();
  const faceTex = getFaceTexture(isF);
  const matFace = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.56, metalness: 0.02 });
  const matSkinPlain = new THREE.MeshStandardMaterial({ color: isF ? 0xf2ccb0 : 0xe6ba97, roughness: 0.56, metalness: 0.02 });
  const matHair = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.44, metalness: 0.08 });

  // Smooth oval cranium (rotated -90 deg Y so equirectangular u=0.5 faces +Z!)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.102, 28, 22), matFace);
  cranium.rotation.y = -Math.PI / 2;
  cranium.scale.set(0.97, 1.07, 0.91);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Subtle sculpted ears
  [-0.092, 0.092].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), matSkinPlain);
    ear.scale.set(0.48, 1.15, 0.78);
    ear.position.set(ex, -0.005, -0.004);
    headGroup.add(ear);
  });

  // Optional sleek office glasses (thin dark metallic frames + bridge + temples)
  if (hasGlasses) {
    const matFrame = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.7 });
    const matLens = new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.05, transparent: true, opacity: 0.24 });
    [-0.035, 0.035].forEach((gx) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0032, 8, 18), matFrame);
      rim.scale.set(1.15, 0.85, 1);
      rim.position.set(gx, 0.006, 0.098);
      headGroup.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 14), matLens);
      lens.scale.set(1.12, 0.82, 1);
      lens.position.set(gx, 0.006, 0.098);
      headGroup.add(lens);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.004), matFrame);
    bridge.position.set(0, 0.009, 0.099);
    headGroup.add(bridge);
    [-0.062, 0.062].forEach((tx) => {
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.095), matFrame);
      temple.position.set(tx, 0.008, 0.050);
      headGroup.add(temple);
    });
  }

  // Smooth multi-layered hair — tilted cleanly back above forehead (exposes brows, eyes & glasses!)
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.110, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.38),
    matHair
  );
  crown.scale.set(0.95, 1.07, 1.01);
  crown.rotation.x = -0.24; // exposes full natural forehead hairline
  crown.position.set(0, 0.008, -0.008);
  crown.castShadow = true;
  headGroup.add(crown);

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.109, 20, 14, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.18, Math.PI * 0.56),
    matHair
  );
  backHair.scale.set(0.96, 1.06, 1.02);
  backHair.rotation.y = Math.PI;
  backHair.position.set(0, 0.004, -0.010);
  headGroup.add(backHair);

  if (isF) {
    // Silky curved side-parted bangs high on forehead
    const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.020, 0.088, 6, 10), matHair);
    bang.rotation.z = Math.PI / 2 - 0.20;
    bang.position.set(0.014, 0.088, 0.060);
    headGroup.add(bang);

    if (hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.054, 16, 12), matHair);
      bun.position.set(0, 0.025, -0.122);
      headGroup.add(bun);
    } else {
      // Layered flowing shoulder-length back & side locks
      const longBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.17, 8, 14), matHair);
      longBack.scale.set(1.36, 1.0, 0.52);
      longBack.position.set(0, -0.10, -0.068);
      longBack.castShadow = true;
      headGroup.add(longBack);

      [-0.084, 0.084].forEach((sx) => {
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.15, 6, 10), matHair);
        lock.position.set(sx, -0.08, -0.012);
        headGroup.add(lock);
      });
    }
  } else {
    // Modern neat side-parted swept male hair high above forehead
    const sweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.095, 8, 12), matHair);
    sweep.rotation.z = Math.PI / 2 - 0.14;
    sweep.position.set(0.008, 0.102, 0.036);
    headGroup.add(sweep);

    // Subtle tapered sideburns
    [-0.088, 0.088].forEach((sx) => {
      const sb = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.022), matHair);
      sb.position.set(sx, 0.014, 0.012);
      headGroup.add(sb);
    });
  }

  return headGroup;
}

// Official Đại Dũng Corp (DDC) Yellow-Red-White Polo Uniform Texture (Front Logo + Curved Back Text)
let ddcPoloTexCache = null;
function getDdcPoloTexture() {
  if (ddcPoloTexCache) return ddcPoloTexCache;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Bright yellow pique polo fabric base (#F9D71C)
  ctx.fillStyle = '#F9D71C';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle pique knit micro-texture
  ctx.fillStyle = 'rgba(180, 130, 0, 0.06)';
  for (let y = 0; y < 512; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < 1024; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Note on LatheGeometry UV: u=0.25 is +Z (Front), u=0.75 is -Z (Back)
  // FRONT (x = 256): Red 2-button placket + Left Chest DAI DUNG Logo
  const fx = 256;
  ctx.fillStyle = '#D32F2F';
  ctx.fillRect(fx - 12, 0, 24, 150);
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 2;
  ctx.strokeRect(fx - 12, 0, 24, 150);
  // 2 Red buttons
  [65, 115].forEach((by) => {
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.arc(fx, by, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.2; ctx.stroke();
  });

  // Left chest embroidered logo (viewer's right -> fx + 72)
  const lx = fx + 78;
  const ly = 132;
  ctx.fillStyle = '#D32F2F';
  ctx.beginPath();
  ctx.moveTo(lx, ly - 28);
  ctx.lineTo(lx + 22, ly + 4);
  ctx.lineTo(lx, ly + 18);
  ctx.lineTo(lx - 22, ly + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F9D71C';
  ctx.fillRect(lx - 4, ly - 16, 8, 18);
  ctx.fillStyle = '#D32F2F';
  ctx.font = '900 18px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAI DUNG', lx, ly + 38);

  // BACK (x = 768): Curved "ĐẠI DŨNG CORP" in red + Slogan in dark navy (#1A2B4C)
  const bx = 768;
  ctx.save();
  ctx.font = '900 42px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#D32F2F';
  ctx.strokeStyle = '#1A2B4C';
  ctx.lineWidth = 2.5;
  ctx.textAlign = 'center';
  const curvedText = 'ĐẠI DŨNG CORP';
  const radius = 340;
  const startAngle = -0.36;
  const stepAngle = 0.72 / (curvedText.length - 1);
  for (let i = 0; i < curvedText.length; i++) {
    const a = startAngle + i * stepAngle;
    ctx.save();
    ctx.translate(bx + Math.sin(a) * radius, 490 - Math.cos(a) * radius);
    ctx.rotate(a);
    ctx.strokeText(curvedText[i], 0, 0);
    ctx.fillText(curvedText[i], 0, 0);
    ctx.restore();
  }
  // Slogan line below
  ctx.fillStyle = '#1A2B4C';
  ctx.font = '800 18px "Be Vietnam Pro", sans-serif';
  ctx.fillText('GIẢI PHÁP - DỊCH VỤ VÀ NIỀM TIN', bx, 212);
  ctx.restore();

  // Side hem red reinforcement slits (x = 0, 512, 1024)
  ctx.fillStyle = '#D32F2F';
  [0, 506, 1018].forEach((sx) => ctx.fillRect(sx, 452, 8, 60));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  ddcPoloTexCache = tex;
  return tex;
}

const matDdcPolo = new THREE.MeshStandardMaterial({ map: getDdcPoloTexture(), roughness: 0.68, metalness: 0.02 });
const matDdcYellow = new THREE.MeshStandardMaterial({ color: 0xF9D71C, roughness: 0.68, metalness: 0.02 });
const matDdcRed = new THREE.MeshStandardMaterial({ color: 0xD32F2F, roughness: 0.62, metalness: 0.02 });
const matDdcWhiteTrim = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.55 });

function addTailoredShirtDetails(parent, { isF, hasTie, isBlazer, isUniform = false, yOffset = 0 }) {
  const matWhiteShirt = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.52 });
  const matTie = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.40, metalness: 0.08 });
  const matBelt = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42 });

  if (isUniform) {
    // Official DDC Red Polo Collar + Crisp White Stripe Trim
    const collarRed = new THREE.Mesh(new THREE.TorusGeometry(isF ? 0.064 : 0.074, 0.018, 8, 20), matDdcRed);
    collarRed.rotation.x = Math.PI / 2 + 0.14;
    collarRed.position.set(0, yOffset + (isF ? 0.44 : 0.46), 0.01);
    parent.add(collarRed);

    const collarWhite = new THREE.Mesh(new THREE.TorusGeometry(isF ? 0.074 : 0.084, 0.005, 6, 20), matDdcWhiteTrim);
    collarWhite.rotation.x = Math.PI / 2 + 0.14;
    collarWhite.position.set(0, yOffset + (isF ? 0.432 : 0.452), 0.014);
    parent.add(collarWhite);
  } else {
    // Folded V-collar for executive blazer
    const collar = new THREE.Mesh(new THREE.TorusGeometry(isF ? 0.062 : 0.072, 0.016, 8, 18), matWhiteShirt);
    collar.rotation.x = Math.PI / 2 + 0.14;
    collar.position.set(0, yOffset + (isF ? 0.44 : 0.46), 0.01);
    parent.add(collar);
  }

  // Front shirt placket / V-insert for blazer
  if (isBlazer) {
    const vShirt = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.02), matWhiteShirt);
    vShirt.position.set(0, yOffset + 0.33, 0.108);
    parent.add(vShirt);
  }
  if (!isF && hasTie) {
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.022), matTie);
    knot.position.set(0, yOffset + 0.425, 0.114);
    parent.add(knot);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.24, 0.014), matTie);
    tie.position.set(0, yOffset + 0.29, 0.118);
    tie.rotation.x = -0.05;
    parent.add(tie);
  }

  // Waist belt + silver buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(isF ? 0.125 : 0.142, 0.016, 8, 20), matBelt);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.12, 0.72, 1);
  belt.position.set(0, yOffset + 0.035, 0);
  parent.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.012), matChrome);
  buckle.position.set(0, yOffset + 0.035, isF ? 0.095 : 0.108);
  parent.add(buckle);
}

// Shared sculpted torso LatheGeometry (organic chest/waist/shoulders — zero flat cylinder!)
const torsoProfileMale = [
  new THREE.Vector2(0.01, 0.00),
  new THREE.Vector2(0.135, 0.02),
  new THREE.Vector2(0.145, 0.14),
  new THREE.Vector2(0.175, 0.34),
  new THREE.Vector2(0.165, 0.43),
  new THREE.Vector2(0.085, 0.47),
  new THREE.Vector2(0.01, 0.475),
];
const torsoProfileFemale = [
  new THREE.Vector2(0.01, 0.00),
  new THREE.Vector2(0.125, 0.02),
  new THREE.Vector2(0.118, 0.16),
  new THREE.Vector2(0.148, 0.33),
  new THREE.Vector2(0.140, 0.41),
  new THREE.Vector2(0.072, 0.45),
  new THREE.Vector2(0.01, 0.455),
];
const geoTorsoMale = new THREE.LatheGeometry(torsoProfileMale, 24);
const geoTorsoFemale = new THREE.LatheGeometry(torsoProfileFemale, 24);

function createSeatedPerson(opts = {}) {
  const {
    shirt = 0x334155,
    hairColor = 0x181920,
    gender = 'm',
    hasTie = false,
    isBlazer = false,
    hasGlasses = false,
    hairStyle = 'short',
  } = typeof opts === 'number' ? { shirt: opts } : opts;

  const isF = gender === 'f';
  const isUniform = !isBlazer;
  const g = new THREE.Group();

  const matSkin = new THREE.MeshStandardMaterial({ color: isF ? 0xf2ccb0 : 0xe6ba97, roughness: 0.56, metalness: 0.02 });
  const matShirt = isUniform ? matDdcYellow : new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.65, metalness: 0.04 });
  const matTorso = isUniform ? matDdcPolo : matShirt;
  const matCollar = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.52 });
  const matPants = new THREE.MeshStandardMaterial({ color: isF ? 0x1e293b : 0x111827, roughness: 0.74 });
  const matShoe = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.28, metalness: 0.18 });

  // ---- 1. PELVIS, SEATED THIGHS, KNEES, SHINS & SHOES ----
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.142 : 0.152, 18, 12), matPants);
  pelvis.scale.set(1.16, 0.62, 0.94);
  pelvis.position.set(0, 0.52, -0.02);
  g.add(pelvis);

  const legSpread = isF ? 0.075 : 0.095;
  [-legSpread, legSpread].forEach((lx) => {
    const sign = Math.sign(lx);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(isF ? 0.056 : 0.064, 0.24, 8, 14), matPants);
    thigh.rotation.x = Math.PI / 2;
    thigh.rotation.z = -sign * 0.06;
    thigh.position.set(lx, 0.53, 0.15);
    thigh.castShadow = true;
    g.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.054 : 0.060, 12, 10), matPants);
    knee.position.set(lx * 1.08, 0.51, 0.28);
    g.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(isF ? 0.046 : 0.053, isF ? 0.034 : 0.040, 0.40, 14), matPants);
    shin.position.set(lx * 1.08, 0.28, 0.28);
    shin.rotation.x = 0.04;
    shin.castShadow = true;
    g.add(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.11, 8, 12), matShoe);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.0, 1.0, 0.65);
    shoe.position.set(lx * 1.08, 0.062, 0.33);
    g.add(shoe);
  });

  // ---- 2. SCULPTED UPPER BODY WITH TAILORED ATTIRE ----
  const upper = new THREE.Group();
  upper.position.set(0, 0.55, -0.05);
  upper.rotation.x = 0.06;

  const torso = new THREE.Mesh(isF ? geoTorsoFemale : geoTorsoMale, matTorso);
  torso.scale.set(1.16, 1.0, 0.70);
  torso.castShadow = true;
  upper.add(torso);

  addTailoredShirtDetails(upper, { isF, hasTie, isBlazer, isUniform, yOffset: 0 });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(isF ? 0.039 : 0.045, isF ? 0.045 : 0.053, 0.095, 16), matSkin);
  neck.position.set(0, isF ? 0.48 : 0.50, 0.005);
  upper.add(neck);

  // ---- 3. ARTICULATED 2-SEGMENT ARMS + WRISTWATCH + HANDS ----
  const shoulderX = isF ? 0.172 : 0.205;
  const shoulderY = isF ? 0.37 : 0.39;
  const forearms = [];

  [-1, 1].forEach((side) => {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.050 : 0.058, 14, 10), matShirt);
    shoulder.position.set(side * shoulderX, shoulderY, 0.0);
    upper.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(isF ? 0.036 : 0.042, 0.18, 8, 12), matShirt);
    upperArm.position.set(side * (shoulderX + 0.012), shoulderY - 0.11, 0.06);
    upperArm.rotation.x = -0.36;
    upperArm.rotation.z = side * 0.08;
    upperArm.castShadow = true;
    upper.add(upperArm);

    // Short-sleeve red + white ribbed cuff for DDC Polo Uniform
    if (isUniform) {
      const cuffRed = new THREE.Mesh(new THREE.CylinderGeometry(isF ? 0.040 : 0.046, isF ? 0.040 : 0.046, 0.034, 12), matDdcRed);
      cuffRed.position.set(side * (shoulderX + 0.013), shoulderY - 0.185, 0.092);
      cuffRed.rotation.x = -0.36;
      cuffRed.rotation.z = side * 0.08;
      upper.add(cuffRed);
      const cuffWhite = new THREE.Mesh(new THREE.CylinderGeometry(isF ? 0.041 : 0.047, isF ? 0.041 : 0.047, 0.010, 12), matDdcWhiteTrim);
      cuffWhite.position.set(side * (shoulderX + 0.013), shoulderY - 0.192, 0.095);
      cuffWhite.rotation.x = -0.36;
      cuffWhite.rotation.z = side * 0.08;
      upper.add(cuffWhite);
    }

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(side * (shoulderX + 0.012), shoulderY - 0.20, 0.12);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.035 : 0.040, 10, 8), isUniform ? matSkin : matShirt);
    elbowGroup.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(isF ? 0.030 : 0.034, 0.19, 8, 12), isUniform ? matSkin : matShirt);
    forearm.rotation.x = Math.PI / 2 - 0.14;
    forearm.rotation.z = side * 0.18;
    forearm.position.set(-side * 0.03, 0.02, 0.11);
    forearm.castShadow = true;
    elbowGroup.add(forearm);

    if (!isUniform) {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 12), matCollar);
      cuff.rotation.x = Math.PI / 2 - 0.14;
      cuff.position.set(-side * 0.055, 0.035, 0.21);
      elbowGroup.add(cuff);
    }

    // Subtle wristwatch on left wrist
    if (side === -1) {
      const watch = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.005, 6, 14), matChrome);
      watch.position.set(0.058, 0.038, 0.222);
      elbowGroup.add(watch);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.033 : 0.037, 12, 10), matSkin);
    hand.scale.set(1.0, 0.52, 1.38);
    hand.position.set(-side * 0.065, 0.04, 0.25);
    elbowGroup.add(hand);

    upper.add(elbowGroup);
    forearms.push(elbowGroup);
  });

  // ---- 4. SCULPTED HEAD WITH PAINTED FACE & HAIR ----
  const headGroup = buildSculptedHead({ isF, hairColor, hairStyle, hasGlasses });
  headGroup.position.set(0, isF ? 0.60 : 0.625, 0.015);
  headGroup.rotation.x = 0.06;
  upper.add(headGroup);
  g.add(upper);

  animatedStaff.push({
    upper,
    headGroup,
    forearms,
    phase: Math.random() * Math.PI * 2,
  });
  return g;
}

function addWorkstation(cfg) {
  const {
    x, z, rotY = 0, name, role, zone, tasks = 0, taskDesc = '',
    shirt = 0x334155, screenTex = screenTexCyan, isChief = false,
    gender = 'm', hairColor = 0x181920, hairStyle = 'short', hasTie = false, hasGlasses = false, isBlazer = false,
  } = cfg;

  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  // Desk top (1.48m x 0.78m — vân gỗ vàng ấm + nẹp cạnh)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.052, 0.78), matDeskTop);
  desk.position.y = 0.75;
  desk.castShadow = true;
  desk.receiveShadow = true;
  g.add(desk);

  // Sleek steel A-frame legs + cross beam
  [-0.69, 0.69].forEach((lx) => {
    const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.73, 0.042), matDeskMetal);
    legFront.position.set(lx, 0.365, -0.32);
    g.add(legFront);
    const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.73, 0.042), matDeskMetal);
    legBack.position.set(lx, 0.365, 0.32);
    g.add(legBack);
    const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.032, 0.70), matDeskMetal);
    footBar.position.set(lx, 0.02, 0);
    g.add(footBar);
  });
  const modesty = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.28, 0.025), matDeskTop);
  modesty.position.set(0, 0.56, 0.34);
  g.add(modesty);

  // Under-desk 3-drawer rolling pedestal cabinet (right side)
  const drawerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.48), matWall);
  drawerUnit.position.set(0.47, 0.30, -0.04);
  drawerUnit.castShadow = true;
  g.add(drawerUnit);
  [0.14, 0.31, 0.48].forEach((dy) => {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.02), matChrome);
    handle.position.set(0.47, dy, -0.29);
    g.add(handle);
  });

  // Under-desk PC workstation tower (left side) with glowing power LED
  const pcTower = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.44, 0.42), matDeskMetal);
  pcTower.position.set(-0.54, 0.24, 0.04);
  pcTower.castShadow = true;
  g.add(pcTower);
  const pcLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.014, 0.01),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  pcLed.position.set(-0.54, 0.40, -0.172);
  g.add(pcLed);

  // Frosted privacy partition with aluminum frame at back edge
  const divider = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.38, 0.026), matDivider);
  divider.position.set(0, 0.96, 0.36);
  g.add(divider);
  const divTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.024, 0.034), matChrome);
  divTrim.position.set(0, 1.155, 0.36);
  g.add(divTrim);

  // Dual curved-angle glowing monitors on articulated monitor arm
  const matScreen = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.78,
    roughness: 0.15,
  });

  const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.34, 10), matDeskMetal);
  armPost.position.set(0, 0.92, 0.30);
  g.add(armPost);

  [-0.30, 0.30].forEach((mx, idx) => {
    const mon = new THREE.Group();
    mon.position.set(mx, 1.02, 0.20);
    mon.rotation.y = idx === 0 ? 0.18 : -0.18;

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.024), matDeskMetal);
    bezel.castShadow = true;
    mon.add(bezel);

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.30), matScreen);
    panel.position.z = -0.014;
    panel.rotation.y = Math.PI;
    mon.add(panel);

    g.add(mon);
  });

  // Mousepad, mechanical keyboard & sculpted mouse
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.005, 0.26), matLeather);
  pad.position.set(0.02, 0.779, -0.10);
  g.add(pad);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.016, 0.12), matDeskMetal);
  kb.position.set(-0.07, 0.789, -0.09);
  g.add(kb);
  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 8), matDeskMetal);
  mouse.rotation.x = Math.PI / 2;
  mouse.scale.set(1, 1, 0.55);
  mouse.position.set(0.22, 0.788, -0.10);
  g.add(mouse);

  // Desk accessories: coffee mug, pen cup with pens, A4 notebook
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.032, 0.09, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
  );
  mug.position.set(-0.56, 0.82, -0.16);
  g.add(mug);

  const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.095, 10), matDeskMetal);
  penCup.position.set(0.55, 0.822, 0.16);
  g.add(penCup);
  [0xef4444, 0x2563eb, 0x10b981].forEach((pc, i) => {
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.13, 6), new THREE.MeshStandardMaterial({ color: pc }));
    pen.position.set(0.54 + i * 0.01, 0.86, 0.15 + (i % 2) * 0.012);
    pen.rotation.z = (i - 1) * 0.14;
    g.add(pen);
  });

  const notebook = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.014, 0.30), matPaperWhite);
  notebook.position.set(-0.48, 0.784, 0.08);
  notebook.rotation.y = 0.12;
  g.add(notebook);

  // Ergonomic Chair + Seated Staff (clean clearance + hands raised cleanly ON TOP of desk & keyboard!)
  const chair = createChair(false);
  chair.position.set(0, 0, -0.68);
  g.add(chair);

  const wsId = cfg.customId || (name ? `ws-${name}` : `ws-spare-${++spareWsCounter}`);
  let staffMeta = null;

  if (name) {
    const person = createSeatedPerson({ shirt, gender, hairColor, hairStyle, hasTie, hasGlasses, isBlazer });
    person.position.set(0, 0, -0.50);
    g.add(person);
    registerGlbSlot(gender === 'f' ? 'staff_female' : 'staff_male', person, {
      targetHeight: 1.36,
      yOffset: 0.05,
      zOffset: 0.14,
      onReplaced: (wrapper) => registerGlbSeatedIdle(wrapper),
    });

    const info = { id: wsId, name, role, zone, tasks, taskDesc, isChief };

    // Invisible click hitbox for smooth raycasting
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.5, 1.5),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(0, 0.75, -0.2);
    hit.userData = { info };
    g.add(hit);
    interactiveHits.push(hit);

    // Floating CSS2D Staff Tag
    const el = document.createElement('div');
    el.className = `staff-tag ${isChief ? 'is-chief' : tasks > 0 ? 'has-task' : ''}`;
    el.textContent = isChief
      ? `★ ${name}`
      : tasks > 0
      ? `${tasks} việc · ${name}`
      : name;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openInspector(info);
    });

    const lbl = new CSS2DObject(el);
    lbl.position.set(0, 1.62, -0.45);
    g.add(lbl);

    staffMeta = { info, defaultInfo: { ...info }, tagEl: el };
  }

  const wsLabel = name ? `Bàn: ${name} (${zone})` : `Bàn trống #${spareWsCounter}`;
  const cloneCfg = {
    type: 'workstation',
    name: name || '',
    role: role || '',
    zone: zone || 'VĂN PHÒNG',
    tasks,
    taskDesc,
    shirt,
    gender,
    hairColor,
    hairStyle,
    hasTie,
    screenKey: screenTex === screenTexAmber ? 'amber' : screenTex === screenTexEmerald ? 'emerald' : 'cyan',
  };
  registerMovable(wsId, wsLabel, g, 1.55, 1.45, 1.45, [0, 0.72, -0.18], staffMeta, cloneCfg, cfg.scale || 1);
  officeGroup.add(g);
  return movableItems.get(wsId);
}

// =========================================================================
// 8. BỐ CỤC CHÍNH THỨC — VĂN PHÒNG BỘ PHẬN KHO (10 NHÂN SỰ KHO, TỈ LỆ 200%)
// =========================================================================
// Hàng cột 1 (x = -5.75)
addWorkstation({
  x: -5.75, z: -6.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Văn Hải', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Quản lý nhập – xuất vật tư & đối chiếu tồn kho ZMM07.',
  shirt: 0x1e3a5f, gender: 'm', screenTex: screenTexCyan,
});
addWorkstation({
  x: -5.75, z: -3.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Anh Kiệt', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Tổng hợp báo cáo kho & điều phối dữ liệu hệ thống.',
  shirt: 0x334155, gender: 'm', hasGlasses: true, screenTex: screenTexCyan,
});
addWorkstation({
  x: -5.75, z: -0.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Tuấn Anh', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Kiểm soát cấp phát vật tư phụ & chứng từ MB51.',
  shirt: 0x3b5284, gender: 'm', screenTex: screenTexAmber,
});

// Hàng cột 2 (x = -1.00)
addWorkstation({
  x: -1.00, z: -6.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Cẩm Ly', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Theo dõi hồ sơ giao dịch Sơn – Khí – Vật liệu hàn.',
  shirt: 0x94a3b8, gender: 'f', hairStyle: 'long', screenTex: screenTexEmerald,
});
addWorkstation({
  x: -1.00, z: -3.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Tấn Tài', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Quản lý xuất nhập Kho Thép tấm & Thép hình.',
  shirt: 0x1f2937, gender: 'm', screenTex: screenTexCyan,
});
addWorkstation({
  x: -1.00, z: -0.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Đức Cảnh', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Kiểm kê lô tồn Block & cân đối phôi cho xưởng.',
  shirt: 0x273449, gender: 'm', screenTex: screenTexAmber,
});

// Hàng cột 3 (x = 3.00)
addWorkstation({
  x: 3.00, z: -6.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Vũ', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Cập nhật phiếu nhập kho & kiểm tra quy cách thép.',
  shirt: 0x334155, gender: 'm', screenTex: screenTexEmerald,
});
addWorkstation({
  x: 3.00, z: -3.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Phú Lương', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Điều phối cấp phát vật tư theo dự án trọng điểm.',
  shirt: 0x1e293b, gender: 'm', screenTex: screenTexCyan,
});
addWorkstation({
  x: 3.00, z: -0.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Ngọc Huy', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Theo dõi tồn kho VTP & đối chiếu chứng từ hàng ngày.',
  shirt: 0x3b5284, gender: 'm', screenTex: screenTexEmerald,
});

// Hàng cột 4 (x = 7.00)
addWorkstation({
  x: 7.00, z: -6.50, rotY: -Math.PI / 2, scale: 2.0,
  name: 'Như Ý', role: 'Nhân viên Kho', zone: 'Kho',
  tasks: 0, taskDesc: 'Tổng hợp chứng từ, báo cáo ngày & so sánh kỳ 3 kho.',
  shirt: 0xcbd5e1, gender: 'f', hairStyle: 'long', screenTex: screenTexCyan,
});

// =========================================================================
// 9. TRƯỞNG PHÒNG (L-SHAPED EXECUTIVE DESK — ★ VĂN HƯNG, TỈ LỆ 200%)
// =========================================================================
function buildChiefOffice() {
  const g = new THREE.Group();
  g.position.set(7.50, 0, 5.25);
  g.rotation.y = Math.PI / 2;

  // Main executive desk (màu nâu gỗ sang trọng)
  const mainDesk = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.95), matBossDesk);
  mainDesk.position.set(0, 0.76, 0);
  mainDesk.castShadow = true;
  g.add(mainDesk);

  // Side return L-wing
  const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 1.55), matBossDesk);
  sideWing.position.set(1.15, 0.76, 0.30);
  sideWing.castShadow = true;
  g.add(sideWing);

  // Pedestal base panels (màu nâu đậm)
  const ped1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.74, 0.85), matBossPedestal);
  ped1.position.set(-0.78, 0.37, 0);
  g.add(ped1);
  const ped2 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.74, 0.55), matBossPedestal);
  ped2.position.set(1.15, 0.37, 0.78);
  g.add(ped2);

  // Leather executive desk blotter pad
  const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.008, 0.44), matLeather);
  blotter.position.set(-0.08, 0.804, 0.14);
  g.add(blotter);

  // Ultrawide curved executive monitor + stand
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.16), matChrome);
  monStand.position.set(-0.15, 0.81, -0.22);
  g.add(monStand);
  const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.04), matChrome);
  monNeck.position.set(-0.15, 0.93, -0.23);
  g.add(monNeck);
  const mon = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 0.03), matDeskMetal);
  mon.position.set(-0.15, 1.07, -0.22);
  g.add(mon);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.38),
    new THREE.MeshStandardMaterial({ map: screenTexCyan, emissive: 0xffffff, emissiveMap: screenTexCyan, emissiveIntensity: 0.78 })
  );
  screen.position.set(-0.15, 1.07, -0.20);
  g.add(screen);

  // Open laptop on side wing + Office IP desk phone + Executive lamp + Nameplate
  const bossLaptop = createLaptop(screenTexAmber);
  bossLaptop.position.set(1.12, 0.80, 0.22);
  bossLaptop.rotation.y = -Math.PI / 2.2;
  g.add(bossLaptop);

  const phoneBase = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.18), matDeskMetal);
  phoneBase.position.set(0.62, 0.83, -0.18);
  g.add(phoneBase);
  const handset = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.14, 6, 8), matLeather);
  handset.rotation.x = Math.PI / 2;
  handset.position.set(0.56, 0.875, -0.18);
  g.add(handset);

  // Executive wooden nameplate ("TRƯỞNG PHÒNG")
  const nameplate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.06), matBossPedestal);
  nameplate.position.set(-0.55, 0.835, -0.34);
  g.add(nameplate);

  // Architectural desk lamp on left corner
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.02, 14), matDeskMetal);
  lampBase.position.set(-0.92, 0.81, -0.22);
  g.add(lampBase);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), matChrome);
  lampArm.position.set(-0.92, 1.02, -0.22);
  g.add(lampArm);
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.07), matDeskMetal);
  lampHead.position.set(-0.82, 1.22, -0.18);
  lampHead.rotation.z = -0.15;
  g.add(lampHead);

  // Executive High-Back Ivory Chair + Chief seated facing -Z (clean clearance & hands on walnut desk)
  const chair = createChair(true);
  chair.position.set(0.05, 0, 0.72);
  chair.rotation.y = Math.PI;
  g.add(chair);

  const chief = createSeatedPerson({ shirt: 0x1e293b, hairColor: 0x0f172a, gender: 'm', hasTie: true, isBlazer: true, hasGlasses: true });
  chief.position.set(0.05, 0, 0.56);
  chief.rotation.y = Math.PI;
  g.add(chief);
  registerGlbSlot('boss', chief, {
    targetHeight: 1.40,
    yOffset: 0.09,
    zOffset: 0.14,
    onReplaced: (wrapper) => registerGlbSeatedIdle(wrapper),
  });

  const info = {
    id: 'chief-office',
    name: 'Văn Hưng',
    role: 'Trưởng Phòng Bộ Phận Kho',
    zone: 'TRƯỞNG PHÒNG',
    tasks: 3,
    taskDesc: 'Điều hành tổng thể 3 Kho Thép – Sơn – VTP & phê duyệt kế hoạch cấp phát vật tư toàn nhà máy.',
    isChief: true,
  };

  const hit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 2.0), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0.2, 0.8, 0.2);
  hit.userData = { info };
  g.add(hit);
  interactiveHits.push(hit);

  const el = document.createElement('div');
  el.className = 'staff-tag is-chief';
  el.textContent = '★ Văn Hưng';
  el.addEventListener('click', (e) => { e.stopPropagation(); openInspector(info); });
  const lbl = new CSS2DObject(el);
  lbl.position.set(0.1, 1.68, 0.55);
  g.add(lbl);

  const staffMeta = { info, defaultInfo: { ...info }, tagEl: el };
  registerMovable('chief-office', 'Bàn Trưởng Phòng (Văn Hưng)', g, 2.8, 1.55, 2.1, [0.25, 0.78, 0.25], staffMeta, {
    type: 'chief',
  }, 2.0);
  officeGroup.add(g);
}
buildChiefOffice();

// =========================================================================
// 10. BÀN HỌP KỸ THUẬT + GLOWING BLUEPRINT + ROTATING 3D HOLOGRAM
// =========================================================================
let hologramGroup = null;

function buildConferenceArea() {
  const g = new THREE.Group();
  g.position.set(5.2, 0, 6.2);

  // Large executive conference table (5.2m x 2.0m — mặt nâu gỗ)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.09, 2.0), matBossDesk);
  tableTop.position.y = 0.76;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  g.add(tableTop);

  // Sculptural metal legs
  [-1.8, 1.8].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 1.45), matDeskMetal);
    leg.position.set(lx, 0.37, 0);
    g.add(leg);
  });

  // 8 Ergonomic conference chairs (4 top, 4 bottom)
  [-1.75, -0.58, 0.58, 1.75].forEach((cx) => {
    const cTop = createChair();
    cTop.position.set(cx, 0, -1.32);
    g.add(cTop);

    const cBot = createChair();
    cBot.position.set(cx, 0, 1.32);
    cBot.rotation.y = Math.PI;
    g.add(cBot);
  });

  // Glowing technical blueprint sheet on table
  const bpMat = new THREE.MeshStandardMaterial({
    map: blueprintTex,
    emissive: 0x38bdf8,
    emissiveMap: blueprintTex,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const bpSheet = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.95), bpMat);
  bpSheet.rotation.x = -Math.PI / 2;
  bpSheet.rotation.z = -0.14;
  bpSheet.position.set(0.85, 0.812, 0.05);
  g.add(bpSheet);

  // Recessed central aluminum power/HDMI cable box
  const powerBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.015, 0.22), matChrome);
  powerBox.position.set(0, 0.808, 0);
  g.add(powerBox);

  // 2 Open laptops + coffee mugs + rolled CAD blueprint tubes on conference table
  const confLap1 = createLaptop(screenTexCyan);
  confLap1.position.set(-1.65, 0.808, -0.52);
  confLap1.rotation.y = 0.22;
  g.add(confLap1);

  const confLap2 = createLaptop(screenTexEmerald);
  confLap2.position.set(1.75, 0.808, 0.50);
  confLap2.rotation.y = Math.PI - 0.18;
  g.add(confLap2);

  [[-1.1, -0.62], [0.4, 0.65], [2.1, -0.45]].forEach(([mx, mz]) => {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.09, 12), matPaperWhite);
    mug.position.set(mx, 0.85, mz);
    g.add(mug);
  });

  // Rolled white blueprint tubes
  const tubeRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 12), matPaperWhite);
  tubeRoll.rotation.z = Math.PI / 2;
  tubeRoll.rotation.y = 0.28;
  tubeRoll.position.set(0.15, 0.84, -0.55);
  g.add(tubeRoll);

  // White paper sheets
  [[-1.7, 0.25, 0.12], [-0.45, -0.35, -0.08], [1.95, 0.28, 0.18]].forEach(([px, pz, rz]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.30), matPaperWhite);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rz;
    p.position.set(px, 0.812, pz);
    g.add(p);
  });

  // Floating rotating 3D translucent wireframe building hologram!
  hologramGroup = new THREE.Group();
  hologramGroup.position.set(-0.95, 1.28, 0.02);

  const holoWireMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  });
  const holoGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
  });

  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 0.62), holoWireMat);
  const mainHallFill = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.36, 0.60), holoGlowMat);
  const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.45), holoWireMat);
  sideWing.position.set(0.62, -0.05, 0.04);
  const holoRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.62, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  holoRing.rotation.x = -Math.PI / 2;
  holoRing.position.y = -0.38;

  hologramGroup.add(mainHall, mainHallFill, sideWing, holoRing);
  g.add(hologramGroup);

  registerMovable('conference-table', 'Bàn Họp Kỹ Thuật (8 ghế)', g, 5.4, 1.4, 3.2, [0, 0.7, 0], null, {
    type: 'conference',
  });
  officeGroup.add(g);
}
// (Bàn Họp Kỹ Thuật omitted per custom Phòng Bộ Phận Kho layout)

// =========================================================================
// 10B. DÃY KỆ HỒ SƠ VĂN PHÒNG & MÁY PHOTOCOPY A3 CÔNG NGHIỆP
// =========================================================================
function addFilingShelf(id, label, x, z, rotY = 0, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const matCabinet = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.25 });
  const matCabinetSide = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.3 });

  // Outer tall steel frame (1.5m W x 1.9m H x 0.44m D)
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 0.04), matCabinetSide);
  back.position.set(0, 0.95, -0.20);
  back.castShadow = true;
  g.add(back);

  [-0.73, 0.73].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.44), matCabinetSide);
    side.position.set(sx, 0.95, 0);
    side.castShadow = true;
    g.add(side);
  });

  // 5 horizontal shelves
  const shelfYs = [0.08, 0.52, 0.96, 1.40, 1.88];
  shelfYs.forEach((sy) => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.035, 0.42), matCabinet);
    board.position.set(0, sy, 0);
    board.receiveShadow = true;
    g.add(board);
  });

  // Lower lockable double-door cabinet section with vertical metallic handles
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.44, 0.025), matCabinet);
  doorL.position.set(-0.36, 0.30, 0.21);
  g.add(doorL);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.44, 0.025), matCabinet);
  doorR.position.set(0.36, 0.30, 0.21);
  g.add(doorR);
  [-0.06, 0.06].forEach((hx) => {
    const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.025), matChrome);
    hdl.position.set(hx, 0.32, 0.23);
    g.add(hdl);
  });

  // Colorful vertical office lever-arch binders on upper 3 open shelves
  const binderColors = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x1e293b, 0x0284c7, 0x4f46e5];
  const binderMats = binderColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
  const spineWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });

  for (let row = 1; row < 4; row++) {
    const baseY = shelfYs[row] + 0.02;
    let cx = -0.64;
    let idx = row * 5;
    while (cx < 0.62) {
      const bw = 0.075 + ((idx % 3) * 0.012);
      const bh = 0.31 + ((idx % 2) * 0.03);
      const binder = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.28), binderMats[idx % binderMats.length]);
      binder.position.set(cx + bw / 2, baseY + bh / 2, 0.02);
      binder.castShadow = true;
      g.add(binder);

      // White spine label tag
      const tag = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.6, 0.07, 0.01), spineWhite);
      tag.position.set(cx + bw / 2, baseY + bh * 0.68, 0.162);
      g.add(tag);

      cx += bw + 0.018 + (idx % 4 === 0 ? 0.05 : 0);
      idx += 1;
    }
  }

  // Archive document box + detailed mini snake-plant rosette on top of cabinet
  const archBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.32), new THREE.MeshStandardMaterial({ color: 0xd6b588, roughness: 0.78 }));
  archBox.position.set(-0.36, 2.02, 0);
  g.add(archBox);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.072, 0.14, 16), matPaperWhite);
  pot.position.set(0.44, 1.97, 0.02);
  g.add(pot);
  const miniLeafGeo = new THREE.ConeGeometry(0.022, 0.24, 5);
  for (let li = 0; li < 9; li++) {
    const ang = (li / 9) * Math.PI * 2;
    const tilt = 0.15 + (li % 3) * 0.14;
    const ml = new THREE.Mesh(miniLeafGeo, li % 2 === 0 ? matLeaf2 : matLeaf1);
    ml.scale.set(1.3, 0.85 + (li % 3) * 0.2, 0.35);
    ml.position.set(0.44 + Math.cos(ang) * 0.03, 2.10, 0.02 + Math.sin(ang) * 0.03);
    ml.rotation.set(Math.sin(ang) * tilt, -ang, -Math.cos(ang) * tilt);
    g.add(ml);
  }

  registerGlbSlot('shelf', g, { targetHeight: 1.95 });
  registerMovable(id, label, g, 1.65, 1.95, 0.6, [0, 0.95, 0], null, { type: 'shelf', label }, scale);
  officeGroup.add(g);
  return movableItems.get(id);
}

// Dãy 3 kệ hồ sơ đặt gọn dọc tường trái (tỉ lệ 170%)
addFilingShelf('shelf-1', 'Kệ Hồ Sơ #1', -11.20, -6.50, Math.PI / 2, 1.7);
addFilingShelf('shelf-2', 'Kệ Hồ Sơ #2', -11.20, -4.00, Math.PI / 2, 1.7);
addFilingShelf('shelf-3', 'Kệ Hồ Sơ #3', -11.20, -1.50, Math.PI / 2, 1.7);

function addPhotocopier(id, label, x, z, rotY = 0, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const matBody = new THREE.MeshStandardMaterial({ color: 0x1c212b, roughness: 0.42, metalness: 0.22 }); // Máy photocopy màu đen nhám sang trọng
  const matTrim = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.30 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.38, metalness: 0.35 });
  const matTouch = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const matPaper = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  // Main copier chassis (0.76m W x 0.96m H x 0.68m D — thân đen)
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, 0.68), matBody);
  base.position.set(0, 0.48, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Dark wheeled base plinth
  const plinthBox = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.66), matDark);
  plinthBox.position.set(0, 0.04, 0);
  g.add(plinthBox);

  // 3 stacked A4/A3 paper drawers on front face (tay nắm bạc nổi trên nền đen)
  [0.20, 0.40, 0.60].forEach((ty) => {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.04), matBody);
    tray.position.set(0, ty, 0.34);
    g.add(tray);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.03), matChrome);
    handle.position.set(0, ty + 0.03, 0.365);
    g.add(handle);
  });

  // Recessed dark paper output cavity
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.56), matDark);
  cavity.position.set(-0.04, 0.84, 0.06);
  g.add(cavity);

  // White paper stack inside output tray
  const outPaper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.24), matPaper);
  outPaper.position.set(-0.08, 0.78, 0.14);
  g.add(outPaper);

  // Top scanner bed & ADF document feeder lid
  const scannerBed = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.10, 0.70), matTrim);
  scannerBed.position.set(0, 0.99, 0);
  scannerBed.castShadow = true;
  g.add(scannerBed);

  const adfLid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.11, 0.58), matBody);
  adfLid.position.set(0, 1.10, -0.02);
  adfLid.castShadow = true;
  g.add(adfLid);

  // Side bypass tray (right side)
  const sideTray = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.38), matTrim);
  sideTray.position.set(0.49, 0.72, 0);
  sideTray.rotation.z = -0.22;
  g.add(sideTray);

  // Tilted touchscreen control panel + green Start button
  const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.03), matDark);
  panelFrame.position.set(0.22, 1.03, 0.39);
  panelFrame.rotation.x = -0.55;
  g.add(panelFrame);

  const panelScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.095), matTouch);
  panelScreen.position.set(0.19, 1.045, 0.405);
  panelScreen.rotation.x = -0.55;
  g.add(panelScreen);

  const startBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.7 })
  );
  startBtn.rotation.x = Math.PI / 2 - 0.55;
  startBtn.position.set(0.32, 1.03, 0.406);
  g.add(startBtn);

  // Left-side paper finisher output stacker + A4 paper ream carton next to copier
  const finisher = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.56), matBody);
  finisher.position.set(-0.50, 0.42, 0);
  finisher.castShadow = true;
  g.add(finisher);
  const finTray = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.38), matTrim);
  finTray.position.set(-0.66, 0.68, 0);
  finTray.rotation.z = 0.25;
  g.add(finTray);

  const paperBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.28, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
  );
  paperBox.position.set(0.62, 0.14, 0.14);
  paperBox.castShadow = true;
  g.add(paperBox);
  const boxStripe = new THREE.Mesh(new THREE.BoxGeometry(0.364, 0.06, 0.264), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
  boxStripe.position.set(0.62, 0.18, 0.14);
  g.add(boxStripe);

  registerGlbSlot('photocopier', g, { targetHeight: 1.18 });
  registerMovable(id, label, g, 1.45, 1.3, 0.95, [0, 0.65, 0], null, { type: 'photocopier', label }, scale);
  officeGroup.add(g);
  return movableItems.get(id);
}

// Máy Photocopy A3 màu đen góc sau trái (tỉ lệ 200%)
addPhotocopier('photocopier-1', 'Máy Photocopy A3', -9.00, -7.50, 0, 2.0);

// =========================================================================
// 10B2. BẢNG TRẮNG VIẾT LÔNG LÊN KẾ HOẠCH & MÁY LỌC NƯỚC NÓNG LẠNH
// =========================================================================
function createWhiteboardTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 320);

  // Header bar in blue marker
  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'bold 20px "Be Vietnam Pro", sans-serif';
  ctx.fillText('KẾ HOẠCH NHẬP XUẤT KHO — TUẦN 50', 22, 34);
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(20, 44);
  ctx.lineTo(490, 44);
  ctx.stroke();

  // Planning table grid
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.4;
  const cols = [20, 155, 265, 375, 490];
  cols.forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, 255); ctx.stroke(); });
  for (let y = 58; y <= 255; y += 39) {
    ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(490, y); ctx.stroke();
  }

  // Column headings
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px "Be Vietnam Pro", sans-serif';
  ctx.fillText('DỰ ÁN', 32, 82);
  ctx.fillText('THÉP (TẤN)', 168, 82);
  ctx.fillText('SƠN / VTP', 278, 82);
  ctx.fillText('TIẾN ĐỘ', 392, 82);

  // Sample handwritten-style marker rows
  const rows = [
    ['Xưởng Chính', '145 Tấn', 'Đủ 100%', '✓ Đang cấp', '#15803d'],
    ['Đóng Tàu', '82 Tấn', 'Chờ Sơn', '● Ưu tiên', '#dc2626'],
    ['Xuất Khẩu', '210 Tấn', 'MB51 OK', '✓ Hoàn tất', '#15803d'],
    ['Bãi Thép', '95 Tấn', 'ZMM07', '● Kiểm kê', '#d97706'],
  ];
  ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
  rows.forEach((r, i) => {
    const ry = 122 + i * 39;
    ctx.fillStyle = '#1e293b';
    ctx.fillText(r[0], 30, ry);
    ctx.fillText(r[1], 172, ry);
    ctx.fillText(r[2], 278, ry);
    ctx.fillStyle = r[4];
    ctx.fillText(r[3], 388, ry);
  });

  // Colorful sticky notes at bottom
  const notes = [
    { x: 26, y: 268, bg: '#fef08a', txt: 'Kiểm kê ZMM07' },
    { x: 148, y: 268, bg: '#fbcfe8', txt: 'Chốt MB51 16h' },
    { x: 270, y: 268, bg: '#bbf7d0', txt: 'Xe cẩu 08:00' },
  ];
  notes.forEach((n) => {
    ctx.fillStyle = n.bg;
    ctx.fillRect(n.x, n.y, 108, 38);
    ctx.strokeStyle = 'rgba(15,23,42,0.15)';
    ctx.strokeRect(n.x, n.y, 108, 38);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(n.txt, n.x + 8, n.y + 23);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const whiteboardTex = createWhiteboardTexture();

function addWhiteboard(id, label, x, z, rotY = 0, scale = 1.6) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const matFrame = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.65 });
  const matBoard = new THREE.MeshStandardMaterial({ map: whiteboardTex, roughness: 0.35, metalness: 0.02 });
  const matBack = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });

  // Aluminum rolling stand (H-legs + vertical uprights + 4 caster wheels)
  [-0.86, 0.86].forEach((lx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.88, 0.045), matFrame);
    post.position.set(lx, 0.96, 0);
    post.castShadow = true;
    g.add(post);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.56), matFrame);
    foot.position.set(lx, 0.06, 0);
    g.add(foot);

    [-0.24, 0.24].forEach((wz) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.026, 10), matDeskMetal);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(lx, 0.03, wz);
      g.add(wheel);
    });
  });

  // Lower cross brace
  const brace = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.036, 0.036), matFrame);
  brace.position.set(0, 0.35, 0);
  g.add(brace);

  // Whiteboard panel (1.68m W x 1.06m H)
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.06, 0.036), matBack);
  panel.position.set(0, 1.36, 0);
  panel.castShadow = true;
  g.add(panel);

  // Front & back planning face
  const faceFront = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.00), matBoard);
  faceFront.position.set(0, 1.36, 0.02);
  g.add(faceFront);

  // Aluminum outer bezel frame
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.04, 0.048), matFrame);
  topBar.position.set(0, 1.89, 0);
  g.add(topBar);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.04, 0.048), matFrame);
  botBar.position.set(0, 0.83, 0);
  g.add(botBar);

  // Aluminum marker tray + 3 markers (black, blue, red) + eraser
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.09), matFrame);
  tray.position.set(0, 0.81, 0.06);
  g.add(tray);

  [0x0f172a, 0x2563eb, 0xdc2626].forEach((mc, i) => {
    const marker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: mc, roughness: 0.4 })
    );
    marker.rotation.z = Math.PI / 2;
    marker.position.set(-0.28 + i * 0.18, 0.832, 0.068);
    g.add(marker);
  });

  const eraser = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.032, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
  );
  eraser.position.set(0.32, 0.835, 0.065);
  g.add(eraser);

  registerGlbSlot('whiteboard', g, { targetHeight: 1.92 });
  registerMovable(id, label, g, 1.8, 1.95, 0.65, [0, 0.98, 0], null, { type: 'whiteboard', label }, scale);
  officeGroup.add(g);
  return movableItems.get(id);
}

function addWaterDispenser(id, label, x, z, rotY = 0, scale = 1.8) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const matBody = new THREE.MeshStandardMaterial({ color: 0x181e28, roughness: 0.36, metalness: 0.24 }); // Thân máy lọc nước màu đen sang trọng
  const matDoor = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.32 });
  const matSilver = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.65 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.45 });
  const matJug = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.58,
  });
  const matWater = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.45, roughness: 0.1 });

  // Main standing tower body (0.36m x 0.98m x 0.36m — màu đen)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.36), matBody);
  body.position.set(0, 0.48, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Lower cabinet door accent (đen bóng có viền bạc)
  const lowerDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.02), matDoor);
  lowerDoor.position.set(0, 0.24, 0.182);
  g.add(lowerDoor);

  // Recessed tap alcove
  const alcove = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.14), matDark);
  alcove.position.set(0, 0.66, 0.13);
  g.add(alcove);

  // Slotted black drip tray
  const drip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.15), matDark);
  drip.position.set(0, 0.54, 0.14);
  g.add(drip);

  // Hot (red) & Cold (blue) water taps
  const tapHot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.045), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
  tapHot.position.set(-0.065, 0.72, 0.185);
  g.add(tapHot);

  const tapCold = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.045), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
  tapCold.position.set(0.065, 0.72, 0.185);
  g.add(tapCold);

  // Status indicator LEDs (power/hot/cold)
  [[-0.06, 0xef4444], [0, 0x22c55e], [0.06, 0x38bdf8]].forEach(([lx, col]) => {
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
    led.position.set(lx, 0.87, 0.184);
    g.add(led);
  });

  // Top collar ring + Inverted 20L translucent blue water jug
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.06, 16), matSilver);
  collar.position.set(0, 0.99, 0);
  g.add(collar);

  const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.42, 18), matJug);
  jug.position.set(0, 1.24, 0);
  jug.castShadow = true;
  g.add(jug);

  const waterFill = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.28, 16), matWater);
  waterFill.position.set(0, 1.17, 0);
  g.add(waterFill);

  // Side-mounted paper cup dispenser tube
  const cupTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.32, 12), matSilver);
  cupTube.position.set(0.21, 0.76, 0.04);
  g.add(cupTube);

  registerGlbSlot('water_dispenser', g, { targetHeight: 1.46 });
  registerMovable(id, label, g, 0.55, 1.5, 0.55, [0, 0.75, 0], null, { type: 'waterDispenser', label }, scale);
  officeGroup.add(g);
  return movableItems.get(id);
}

// Đặt cố định Bảng Trắng Lên Kế Hoạch (tường trái dưới, 240%) & Bàn Họp Bộ Phận Kho (thay vị trí máy lọc nước)
addWhiteboard('whiteboard-1', 'Bảng Trắng Lên Kế Hoạch', -11.00, 5.00, Math.PI / 2, 2.4);

function addMeetingTable(id, label, x, z, rotY = 0, scale = 1.0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  // Fallback architectural meeting table (warm oak top + matte black steel legs + 6 tucked chairs)
  // Auto-replaced by AAA PBR models/meeting_table.glb once downloaded!
  const top = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 2.2), matDeskTop);
  top.position.set(0, 1.48, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const edgeTrim = new THREE.Mesh(new THREE.BoxGeometry(5.04, 0.06, 2.24), matDeskMetal);
  edgeTrim.position.set(0, 1.41, 0);
  g.add(edgeTrim);

  // Matte black steel trapezoid legs
  [-1.95, 1.95].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.42, 1.65), matDeskMetal);
    leg.position.set(lx, 0.71, 0);
    leg.castShadow = true;
    g.add(leg);
  });

  // Recessed brushed aluminum power/HDMI box
  const pbox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.26), matChrome);
  pbox.position.set(0, 1.545, 0);
  g.add(pbox);

  // 6 ergonomic chairs around table (3 top, 3 bottom)
  [-1.55, 0, 1.55].forEach((cx) => {
    const c1 = createChair();
    c1.scale.setScalar(1.85);
    c1.position.set(cx, 0, -1.45);
    g.add(c1);
    const c2 = createChair();
    c2.scale.setScalar(1.85);
    c2.position.set(cx, 0, 1.45);
    c2.rotation.y = Math.PI;
    g.add(c2);
  });

  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 3.8),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.45, depthWrite: false })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = 0.044;
  g.add(ao);

  registerGlbSlot('meeting_table', g, { targetHeight: 2.05 });
  registerMovable(id, label, g, 5.4, 2.1, 3.4, [0, 1.0, 0], null, { type: 'meetingTable', label }, scale);
  officeGroup.add(g);
  return movableItems.get(id);
}
addMeetingTable('meeting-table-1', 'Bàn Họp Bộ Phận Kho', -3.80, 6.20, 0, 1.0);

// =========================================================================
// 10C. MÁY LẠNH TREO TƯỜNG & ĐỒNG HỒ VĂN PHÒNG (TƯỜNG SAU)
// =========================================================================
function addWallAC(x, y, z) {
  const ac = new THREE.Group();
  ac.position.set(x, y, z);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.36, 0.26), matPaperWhite);
  body.castShadow = true;
  ac.add(body);
  const vent = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.02), matDeskMetal);
  vent.position.set(0, -0.10, 0.13);
  ac.add(vent);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.01), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  led.position.set(0.56, 0.06, 0.132);
  ac.add(led);
  officeGroup.add(ac);
}
addWallAC(-4.2, 3.15, -8.68);
addWallAC(4.8, 3.15, -8.68);

// Live Architectural Wall Clock on Back Wall
let clockHourHand = null;
let clockMinHand = null;
let clockSecHand = null;
(function addWallClock(x, y, z) {
  const cg = new THREE.Group();
  cg.position.set(x, y, z);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 28), matDeskMetal);
  rim.rotation.x = Math.PI / 2;
  cg.add(rim);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.285, 28), matPaperWhite);
  face.position.z = 0.028;
  cg.add(face);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 3 === 0 ? 0.022 : 0.012, i % 3 === 0 ? 0.055 : 0.032, 0.005), matDeskMetal);
    tick.position.set(Math.sin(a) * 0.23, Math.cos(a) * 0.23, 0.032);
    tick.rotation.z = -a;
    cg.add(tick);
  }
  const makeHand = (len, w, col, zOff) => {
    const pivot = new THREE.Group();
    pivot.position.z = zOff;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.006), new THREE.MeshBasicMaterial({ color: col }));
    bar.position.y = len * 0.42;
    pivot.add(bar);
    cg.add(pivot);
    return pivot;
  };
  clockHourHand = makeHand(0.14, 0.018, 0x0f172a, 0.036);
  clockMinHand = makeHand(0.20, 0.013, 0x1e293b, 0.040);
  clockSecHand = makeHand(0.22, 0.007, 0xdc2626, 0.044);
  officeGroup.add(cg);
})(0.3, 3.12, -8.76);

// 2 Detailed Botanical Indoor Ficus / Broadleaf Trees in Ceramic Pots
function createBotanicalLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.085, 0.05, 0.095, 0.19, 0, 0.28);
  shape.bezierCurveTo(-0.095, 0.19, -0.085, 0.05, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 8);
  // Gently arch the leaf downward toward its tip for natural botanical curve
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    const droop = -Math.pow(y / 0.28, 1.8) * 0.055;
    const cup = Math.abs(x) * 0.14;
    pos.setZ(i, droop + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

const geoBotanicalLeaf = createBotanicalLeafGeometry();
const matBotLeaf1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.42, metalness: 0.04, side: THREE.DoubleSide });
const matBotLeaf2 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide });
const matBotLeaf3 = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.48, metalness: 0.03, side: THREE.DoubleSide });

function addCornerPlant(x, z, scale = 1.55) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  // Ribbed matte-white ceramic pot with subtle bronze/gold rim
  const potMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.32, metalness: 0.08 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.175, 0.44, 24), potMat);
  pot.position.y = 0.22;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const potRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.238, 0.014, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.35, metalness: 0.55 })
  );
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.435;
  g.add(potRim);

  // Dark organic soil bed + small white decorative river pebbles
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.04, 20), new THREE.MeshStandardMaterial({ color: 0x322620, roughness: 0.95 }));
  soil.position.y = 0.415;
  g.add(soil);
  const pebbleMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  for (let p = 0; p < 10; p++) {
    const a = (p / 10) * Math.PI * 2;
    const r = 0.09 + (p % 3) * 0.04;
    const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.018 + (p % 2) * 0.006, 0), pebbleMat);
    peb.scale.set(1.2, 0.55, 1);
    peb.position.set(Math.cos(a) * r, 0.44, Math.sin(a) * r);
    g.add(peb);
  }

  // Multi-branching realistic wooden trunk + 5 spreading limbs
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.88 });
  const mainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.040, 0.54, 12), trunkMat);
  mainStem.position.set(0, 0.68, 0);
  mainStem.castShadow = true;
  g.add(mainStem);

  const branches = [
    { ax: 0.28, az: 0.18, len: 0.46, y0: 0.88, leaves: 11 },
    { ax: -0.32, az: 0.22, len: 0.44, y0: 0.84, leaves: 10 },
    { ax: 0.16, az: -0.34, len: 0.48, y0: 0.90, leaves: 11 },
    { ax: -0.22, az: -0.28, len: 0.42, y0: 0.82, leaves: 10 },
    { ax: 0.04, az: 0.04, len: 0.52, y0: 0.92, leaves: 12 },
  ];

  branches.forEach((br, bi) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, br.y0, 0),
      new THREE.Vector3(br.ax * 0.45, br.y0 + br.len * 0.55, br.az * 0.45),
      new THREE.Vector3(br.ax, br.y0 + br.len, br.az),
    ]);
    const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.012, 7, false), trunkMat);
    limb.castShadow = true;
    g.add(limb);

    // Attach sculpted botanical leaves radiating naturally along upper half of each branch
    for (let li = 0; li < br.leaves; li++) {
      const t = 0.42 + (li / br.leaves) * 0.58;
      const pt = curve.getPoint(t);
      const yaw = bi * 1.3 + li * 2.399; // golden-angle phyllotaxis!
      const pitch = 0.55 + (1 - t) * 0.55;
      const lScale = 0.65 + (1 - Math.abs(t - 0.72)) * 0.45;

      const leafMat = (bi + li) % 3 === 0 ? matBotLeaf2 : (bi + li) % 2 === 0 ? matBotLeaf1 : matBotLeaf3;
      const leaf = new THREE.Mesh(geoBotanicalLeaf, leafMat);
      leaf.position.copy(pt);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = yaw;
      leaf.rotation.x = pitch;
      leaf.scale.setScalar(lScale);
      leaf.castShadow = true;
      g.add(leaf);
    }
  });

  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = 0.046;
  g.add(ao);

  registerGlbSlot('plant', g, { targetHeight: 1.42 });
  officeGroup.add(g);
}
addCornerPlant(10.8, -7.6, 1.55);
addCornerPlant(10.8, 7.6, 1.55);

// =========================================================================
// 10D. NHÂN VIÊN ĐI LẠI QUANH PHÒNG (WALKING ANIMATED OFFICE STAFF)
// =========================================================================
const walkingStaff = [];

function createWalkingPerson(opts = {}) {
  const {
    shirt = 0x2563eb,
    pants = 0x1e293b,
    hairColor = 0x161922,
    gender = 'm',
    hairStyle = 'short',
    prop = 'folder', // 'folder' | 'mug' | 'tablet'
    waypoints = [],
    speed = 1.35,
  } = opts;

  const isF = gender === 'f';
  const root = new THREE.Group();
  const matSkin = new THREE.MeshStandardMaterial({ color: isF ? 0xf0c9ad : 0xe5b998, roughness: 0.52 });
  const matShirt = matDdcYellow; // Đồng phục Đại Dũng màu vàng tươi
  const matCollar = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const matPants = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.72 });
  const matShoe = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.35 });
  const matHair = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.48 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  // Body pivot for subtle vertical walking bob
  const body = new THREE.Group();
  root.add(body);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.135 : 0.148, 14, 10), matPants);
  pelvis.scale.set(1.14, 0.65, 0.86);
  pelvis.position.set(0, 0.88, 0);
  body.add(pelvis);

  // Articulated Left & Right Legs (hip pivot at y = 0.86)
  const legs = [];
  const legSpread = isF ? 0.075 : 0.092;
  [-legSpread, legSpread].forEach((lx) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(isF ? 0.052 : 0.060, 0.28, 6, 10), matPants);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(isF ? 0.046 : 0.052, isF ? 0.034 : 0.040, 0.38, 10), matPants);
    shin.position.y = -0.54;
    shin.castShadow = true;
    legPivot.add(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.11, 6, 8), matShoe);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1, 1, 0.65);
    shoe.position.set(0, -0.78, 0.045);
    legPivot.add(shoe);

    body.add(legPivot);
    legs.push(legPivot);
  });

  // Sculpted Torso with official DDC Yellow-Red Polo Uniform (Front Logo + Back Text)
  const torso = new THREE.Mesh(isF ? geoTorsoFemale : geoTorsoMale, matDdcPolo);
  torso.position.set(0, 0.90, 0);
  torso.scale.set(1.15, 1.0, 0.70);
  torso.castShadow = true;
  body.add(torso);

  addTailoredShirtDetails(body, { isF, hasTie: false, isBlazer: false, isUniform: true, yOffset: 0.90 });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.050, 0.09, 14), matSkin);
  neck.position.set(0, isF ? 1.39 : 1.41, 0);
  body.add(neck);

  // Articulated Arms (shoulder pivot)
  const arms = [];
  const shX = isF ? 0.17 : 0.20;
  const shY = isF ? 1.28 : 1.30;
  [-1, 1].forEach((side, idx) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shX, shY, 0);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.048 : 0.056, 10, 8), matShirt);
    armPivot.add(cap);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(isF ? 0.034 : 0.040, 0.16, 6, 8), matShirt);
    upperArm.position.y = -0.11;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    // Red + white ribbed short-sleeve cuff
    const wCuffRed = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.032, 12), matDdcRed);
    wCuffRed.position.y = -0.195;
    armPivot.add(wCuffRed);
    const wCuffW = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.009, 12), matDdcWhiteTrim);
    wCuffW.position.y = -0.205;
    armPivot.add(wCuffW);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(isF ? 0.028 : 0.033, 0.19, 6, 8), matSkin);
    if (idx === 1 && prop) {
      // Right arm bent slightly forward holding folder/mug/tablet
      forearm.rotation.x = -0.75;
      forearm.position.set(0, -0.32, 0.08);
    } else {
      forearm.position.set(0, -0.35, 0.01);
    }
    forearm.castShadow = true;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), matSkin);
    hand.position.set(0, idx === 1 && prop ? -0.40 : -0.47, idx === 1 && prop ? 0.18 : 0.02);
    armPivot.add(hand);

    // Carried office prop in right hand
    if (idx === 1 && prop === 'folder') {
      const folder = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.26, 0.20),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 })
      );
      folder.position.set(0.03, -0.38, 0.18);
      folder.rotation.x = 0.25;
      armPivot.add(folder);
    } else if (idx === 1 && prop === 'tablet') {
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.014, 0.26), matDeskMetal);
      tab.position.set(-0.04, -0.38, 0.22);
      tab.rotation.x = 0.35;
      armPivot.add(tab);
    } else if (idx === 1 && prop === 'mug') {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.030, 0.09, 10), matPaperWhite);
      mug.position.set(0, -0.38, 0.20);
      armPivot.add(mug);
    }

    body.add(armPivot);
    arms.push(armPivot);
  });

  // Sculpted Head with Painted Face Texture, Glasses & Multi-Layered Hair
  const headG = buildSculptedHead({ isF, hairColor, hairStyle, hasGlasses: !!opts.hasGlasses });
  headG.position.set(0, isF ? 1.51 : 1.535, 0.01);
  body.add(headG);

  // Live moving soft contact shadow right under the walker's feet (zero ghost shadow on floor!)
  const walkShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.72),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.65, depthWrite: false })
  );
  walkShadow.rotation.x = -Math.PI / 2;
  walkShadow.position.y = 0.048;
  root.add(walkShadow);

  if (waypoints.length > 0) {
    root.position.set(waypoints[0].x, 0, waypoints[0].z);
  }
  officeGroup.add(root);

  const wid = opts.id || `walker-${walkingStaff.length + 1}`;
  const wLabel = opts.label || `Nhân viên đi lại #${walkingStaff.length + 1}`;
  const rec = registerMovable(wid, wLabel, root, 0.85, 1.75, 0.85, [0, 0.88, 0], null, null, opts.scale || 1);
  rec.isWalker = true;

  const walkerState = {
    id: wid,
    rec,
    root,
    body,
    legs,
    arms,
    hasProp: !!prop,
    waypoints,
    wpIndex: 1 % Math.max(1, waypoints.length),
    path: [],
    pathIdx: 0,
    speed,
    curSpeed: 0,
    pauseTimer: 0,
    walkPhase: Math.random() * Math.PI * 2,
    glbAction: null,
  };
  registerGlbSlot('walker', body, {
    targetHeight: 1.66,
    onMixer: (_mixer, action) => {
      action.timeScale = 0.68;
      walkerState.glbAction = action;
    },
  });
  walkingStaff.push(walkerState);
}

// =========================================================================
// DYNAMIC OBSTACLE-AVOIDANCE A* PATHFINDER (NEVER CLIPS FURNITURE!)
// =========================================================================
const NAV_CELL = 0.5;
const NAV_COLS = Math.floor(W / NAV_CELL); // 48
const NAV_ROWS = Math.floor(D / NAV_CELL); // 36
let navGrid = new Uint8Array(NAV_COLS * NAV_ROWS);
let navDirty = true;

function worldToGrid(x, z) {
  const c = Math.max(1, Math.min(NAV_COLS - 2, Math.floor((x + W / 2) / NAV_CELL)));
  const r = Math.max(1, Math.min(NAV_ROWS - 2, Math.floor((z + D / 2) / NAV_CELL)));
  return [c, r];
}

function gridToWorld(c, r) {
  return {
    x: -W / 2 + (c + 0.5) * NAV_CELL,
    z: -D / 2 + (r + 0.5) * NAV_CELL,
  };
}

function rebuildNavGrid() {
  navGrid.fill(0);
  // Keep 1-cell margin from outer walls
  for (let c = 0; c < NAV_COLS; c++) {
    navGrid[c] = 1;
    navGrid[(NAV_ROWS - 1) * NAV_COLS + c] = 1;
  }
  for (let r = 0; r < NAV_ROWS; r++) {
    navGrid[r * NAV_COLS] = 1;
    navGrid[r * NAV_COLS + (NAV_COLS - 1)] = 1;
  }

  const box = new THREE.Box3();
  const pad = 0.62; // generous shoulder clearance around furniture & meeting chairs
  movableItems.forEach((rec) => {
    if (rec.deleted || rec.isFlatZone || rec.isTag || rec.isWalker) return;
    box.setFromObject(rec.group);
    if (box.isEmpty()) return;
    const minC = Math.max(1, Math.floor((box.min.x - pad + W / 2) / NAV_CELL));
    const maxC = Math.min(NAV_COLS - 2, Math.floor((box.max.x + pad + W / 2) / NAV_CELL));
    const minR = Math.max(1, Math.floor((box.min.z - pad + D / 2) / NAV_CELL));
    const maxR = Math.min(NAV_ROWS - 2, Math.floor((box.max.z + pad + D / 2) / NAV_CELL));
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        navGrid[r * NAV_COLS + c] = 1;
      }
    }
  });
  navDirty = false;
}

function nearestFreeCell(c0, r0) {
  if (navGrid[r0 * NAV_COLS + c0] === 0) return [c0, r0];
  for (let rad = 1; rad <= 12; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const c = c0 + dc;
        const r = r0 + dr;
        if (c > 0 && c < NAV_COLS - 1 && r > 0 && r < NAV_ROWS - 1 && navGrid[r * NAV_COLS + c] === 0) {
          return [c, r];
        }
      }
    }
  }
  return [c0, r0];
}

function findClearPath(sx, sz, tx, tz) {
  if (navDirty) rebuildNavGrid();
  const [sc, sr] = nearestFreeCell(...worldToGrid(sx, sz));
  const [tc, tr] = nearestFreeCell(...worldToGrid(tx, tz));
  const startKey = sr * NAV_COLS + sc;
  const goalKey = tr * NAV_COLS + tc;
  if (startKey === goalKey) return [gridToWorld(tc, tr)];

  const total = NAV_COLS * NAV_ROWS;
  const gScore = new Float32Array(total).fill(1e9);
  const fScore = new Float32Array(total).fill(1e9);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open = [startKey];

  gScore[startKey] = 0;
  fScore[startKey] = Math.hypot(tc - sc, tr - sr);

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
  ];

  let iter = 0;
  while (open.length > 0 && iter++ < 2200) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestIdx]]) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];
    if (curr === goalKey) {
      const pts = [];
      let k = curr;
      while (k !== -1 && k !== startKey) {
        pts.push(gridToWorld(k % NAV_COLS, Math.floor(k / NAV_COLS)));
        k = cameFrom[k];
      }
      pts.reverse();
      return smoothWalkPath(pts);
    }
    closed[curr] = 1;
    const cc = curr % NAV_COLS;
    const cr = Math.floor(curr / NAV_COLS);

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc <= 0 || nc >= NAV_COLS - 1 || nr <= 0 || nr >= NAV_ROWS - 1) continue;
      const nk = nr * NAV_COLS + nc;
      if (closed[nk] || navGrid[nk] === 1) continue;
      // Prevent diagonal corner cutting through furniture edges
      if (dc !== 0 && dr !== 0 && (navGrid[cr * NAV_COLS + nc] === 1 || navGrid[nr * NAV_COLS + cc] === 1)) continue;

      const tentative = gScore[curr] + cost;
      if (tentative < gScore[nk]) {
        cameFrom[nk] = curr;
        gScore[nk] = tentative;
        fScore[nk] = tentative + Math.hypot(tc - nc, tr - nr);
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }
  return [];
}

function hasLineOfSight(ax, az, bx, bz) {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist / 0.22));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const [c, r] = worldToGrid(ax + (bx - ax) * t, az + (bz - az) * t);
    if (navGrid[r * NAV_COLS + c] === 1) return false;
  }
  return true;
}

function smoothWalkPath(rawPts) {
  if (!rawPts || rawPts.length <= 2) return rawPts;
  // 1. String-pulling (line-of-sight) to eliminate 45°/90° grid staircase jitter
  const pulled = [rawPts[0]];
  let anchor = 0;
  while (anchor < rawPts.length - 1) {
    let farthest = anchor + 1;
    for (let j = rawPts.length - 1; j > anchor + 1; j--) {
      if (hasLineOfSight(rawPts[anchor].x, rawPts[anchor].z, rawPts[j].x, rawPts[j].z)) {
        farthest = j;
        break;
      }
    }
    pulled.push(rawPts[farthest]);
    anchor = farthest;
  }
  if (pulled.length <= 2) return pulled;

  // 2. Chaikin corner rounding so walkers glide smoothly around bends
  let pts = pulled;
  for (let pass = 0; pass < 2; pass++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const q = { x: p0.x * 0.75 + p1.x * 0.25, z: p0.z * 0.75 + p1.z * 0.25 };
      const r = { x: p0.x * 0.25 + p1.x * 0.75, z: p0.z * 0.25 + p1.z * 0.75 };
      if (i > 0) next.push(q);
      if (i < pts.length - 2) next.push(r);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

// 2 Nhân viên NAM đi lại mượt mà tránh toàn bộ vật thể (tỉ lệ chuẩn đồng bộ với nhân sự ngồi bàn)
createWalkingPerson({
  id: 'walker-1',
  label: 'Nhân viên nam đi lại #1 (Cầm hồ sơ)',
  shirt: 0x2563eb, pants: 0x1e293b, gender: 'm', hasGlasses: true, prop: 'folder', speed: 1.35, scale: 1.70,
  waypoints: [
    { x: -1.00, z: 2.20, pause: 0.4 },
    { x: -8.60, z: 2.20, pause: 0.6 },
    { x: -8.60, z: -2.50, pause: 2.0 }, // Dừng lấy tài liệu cạnh kệ hồ sơ & máy photo
    { x: -8.60, z: 4.80, pause: 1.4 },  // Ghé xem Bảng Trắng Lên Kế Hoạch
    { x: 2.60, z: 2.40, pause: 1.6 },   // Đi dọc hành lang giữa, né hoàn toàn bàn họp
  ],
});

createWalkingPerson({
  id: 'walker-2',
  label: 'Nhân viên nam đi lại #2 (Cầm cà phê)',
  shirt: 0x0f766e, pants: 0x111827, gender: 'm', prop: 'mug', speed: 1.25, scale: 1.68,
  waypoints: [
    { x: 2.50, z: 5.80, pause: 1.0 },   // Hành lang thoáng giữa bàn họp & khu Trưởng phòng
    { x: 10.20, z: 5.80, pause: 0.5 },
    { x: 10.20, z: -2.00, pause: 1.4 }, // Đi dọc hành lang bên phải
    { x: 5.20, z: 2.20, pause: 1.2 },
  ],
});

// =========================================================================
// 11. FLOATING GLASSMORPHIC ZONE HEADERS (CSS2D — MOVABLE, RENAMABLE, DELETABLE!)
// =========================================================================
function addZoneHeader(text, x, y, z, borderColor, glowColor, extraClass = '', info = null, customId = null, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const el = document.createElement('div');
  el.className = `zone-pill ${extraClass}`;
  el.textContent = text;
  if (borderColor) el.style.setProperty('--zone-border', borderColor);
  if (glowColor) el.style.setProperty('--zone-glow', glowColor);

  const tagId = customId || `tag-${text}`;
  const tagInfo = info
    ? { ...info, id: tagId, isTag: true, name: text }
    : { id: tagId, isTag: true, name: text, role: 'Nhãn khu vực', zone: text, tasks: 0, taskDesc: '' };

  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!editMode && info) openInspector(tagInfo);
  });

  const obj = new CSS2DObject(el);
  obj.position.set(0, y, 0);
  g.add(obj);

  const staffMeta = { info: tagInfo, defaultInfo: { ...tagInfo }, tagEl: el };
  const hitW = Math.max(1.4, Math.min(3.4, text.length * 0.14));
  registerMovable(
    tagId,
    `Nhãn: ${text}`,
    g,
    hitW,
    Math.max(1.6, y + 0.6),
    1.1,
    [0, (y + 0.4) / 2, 0],
    staffMeta,
    { type: 'tag', text, y, borderColor, glowColor, extraClass },
    scale
  );
  officeGroup.add(g);
  return movableItems.get(tagId);
}

// (Zone header tags TRƯỞNG PHÒNG & GIAO VIỆC removed per user request)

// =========================================================================
// 12. READ-ONLY EXECUTIVE PRESENTATION MODE (INSPECTOR & SAVED LAYOUT LOADER)
// =========================================================================
const STORAGE_KEY = 'daidung_office3d_layout_v3';
const editMode = false;
const selectedId = null;

function applyRecScale(rec, nextScale) {
  const s = Math.max(0.5, Math.min(2.6, Math.round(nextScale * 20) / 20));
  rec.scale = s;
  if (rec.isFlatZone) rec.group.scale.set(s, 1, s);
  else rec.group.scale.set(s, s, s);
}

function setRecDeleted(rec, isDeleted) {
  rec.deleted = !!isDeleted;
  rec.group.visible = !rec.deleted;
  rec.group.traverse((child) => {
    if (child.isCSS2DObject && child.element) {
      child.element.style.visibility = rec.deleted ? 'hidden' : '';
    }
  });
}

function applyStaffRename(rec, newName, newRole, newZone) {
  if (!rec || !rec.staffMeta) return;
  const { info, tagEl } = rec.staffMeta;
  if (newName) info.name = newName.trim();
  if (newRole !== undefined) info.role = newRole.trim();
  if (newZone !== undefined) info.zone = newZone.trim();
  if (info.isTag) {
    tagEl.textContent = info.name;
    return;
  }
  tagEl.textContent = info.isChief
    ? `★ ${info.name}`
    : info.tasks > 0
    ? `${info.tasks} việc · ${info.name}`
    : info.name;
}

function spawnFromCloneSpec(spec, x, z, rotY = 0, scale = 1, forcedId = null) {
  const id = forcedId || `clone-${Date.now().toString(36)}`;
  let rec = null;
  if (spec.type === 'workstation') {
    const tex = spec.screenKey === 'amber' ? screenTexAmber : spec.screenKey === 'emerald' ? screenTexEmerald : screenTexCyan;
    rec = addWorkstation({
      customId: id, x, z, rotY, scale,
      name: spec.name || '', role: spec.role || 'Nhân viên Kho', zone: spec.zone || 'Kho',
      tasks: 0, taskDesc: spec.taskDesc || '', shirt: spec.shirt || 0x334155,
      gender: spec.gender || 'm', hairColor: spec.hairColor || 0x161922,
      hairStyle: spec.hairStyle || 'short', hasTie: !!spec.hasTie, screenTex: tex,
    });
  } else if (spec.type === 'shelf') {
    rec = addFilingShelf(id, spec.label || 'Kệ Hồ Sơ', x, z, rotY, scale);
  } else if (spec.type === 'photocopier') {
    rec = addPhotocopier(id, spec.label || 'Máy Photocopy A3', x, z, rotY, scale);
  } else if (spec.type === 'whiteboard') {
    rec = addWhiteboard(id, spec.label || 'Bảng Trắng Lên Kế Hoạch', x, z, rotY, scale);
  } else if (spec.type === 'waterDispenser') {
    rec = addWaterDispenser(id, spec.label || 'Máy Lọc Nước Nóng Lạnh', x, z, rotY, scale);
  } else if (spec.type === 'tag') {
    rec = addZoneHeader(spec.text || 'NHÃN', x, spec.y || 2.1, z, spec.borderColor, spec.glowColor, spec.extraClass || '', null, id, scale);
  }
  if (rec) rec.group.rotation.y = rotY;
  return rec;
}

function loadLayoutFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data._clones)) {
      data._clones.forEach((c) => {
        if (!c || !c.spec) return;
        const rec = spawnFromCloneSpec(c.spec, c.x || 0, c.z || 0, c.rotY || 0, c.scale || 1, c.id);
        if (rec && rec.staffMeta && c.name) applyStaffRename(rec, c.name, c.role, c.zone);
      });
    }
    Object.entries(data).forEach(([id, pos]) => {
      if (id === '_clones') return;
      const rec = movableItems.get(id);
      if (!rec) return;
      if (Number.isFinite(pos.x)) rec.group.position.x = pos.x;
      if (Number.isFinite(pos.z)) rec.group.position.z = pos.z;
      if (Number.isFinite(pos.rotY)) rec.group.rotation.y = pos.rotY;
      if (Number.isFinite(pos.scale) && !rec.isWalker) applyRecScale(rec, pos.scale);
      if (rec.staffMeta && pos.name) applyStaffRename(rec, pos.name, pos.role, pos.zone);
      if (pos.deleted) setRecDeleted(rec, true);
    });
  } catch (err) {
    console.warn('Could not load saved office layout:', err);
  }
}
loadLayoutFromStorage();

const inspector = document.getElementById('inspector');
function openInspector(info) {
  document.getElementById('ins-zone').textContent = info.zone || 'PHÂN KHU';
  document.getElementById('ins-name').textContent = info.name || '—';
  document.getElementById('ins-role').textContent = info.role || '—';
  document.getElementById('ins-status').textContent = info.tasks > 0 ? 'Đang xử lý ưu tiên' : 'Đang làm việc';
  document.getElementById('ins-tasks-count').textContent = `${info.tasks || 0} việc`;
  document.getElementById('ins-task-desc').textContent = info.taskDesc || 'Chưa có đầu việc phát sinh.';
  inspector.classList.add('open');
}

document.getElementById('ins-close').addEventListener('click', () => {
  inspector.classList.remove('open');
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveHits, false);
  if (hits.length > 0 && hits[0].object.userData?.info) {
    openInspector(hits[0].object.userData.info);
  }
});

// =========================================================================
// 13. CAMERA PRESETS & HUD TOGGLES
// =========================================================================
const CAM_PRESETS = {
  iso: { pos: [-18.5, 19.5, 22.5], target: [0.2, 0.8, 0.0] },
  meeting: { pos: [-14.0, 9.5, 10.5], target: [-6.0, 1.2, -4.5] },
  chief: { pos: [14.5, 9.5, 14.5], target: [7.6, 1.4, 4.6] },
  top: { pos: [0.0, 31.0, 4.5], target: [0.0, 0.0, 0.0] },
};

let camAnim = null;
function flyTo(presetKey) {
  const p = CAM_PRESETS[presetKey];
  if (!p) return;
  camAnim = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...p.pos),
    startTarget: controls.target.clone(),
    endTarget: new THREE.Vector3(...p.target),
    t: 0,
  };
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === presetKey);
  });
}

document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => flyTo(btn.dataset.cam));
});

document.getElementById('btn-toggle-labels').addEventListener('click', (e) => {
  const hidden = document.body.classList.toggle('labels-hidden');
  e.currentTarget.classList.toggle('active', !hidden);
});

document.getElementById('btn-toggle-bloom').addEventListener('click', (e) => {
  bloomEnabled = !bloomEnabled;
  e.currentTarget.classList.toggle('active', bloomEnabled);
});

// =========================================================================
// 14. ANIMATION LOOP & RESIZE
// =========================================================================
const clock = new THREE.Clock();
let isRenderPaused = false;
let rafId = 0;

function setRenderPaused(paused) {
  if (isRenderPaused === paused) return;
  isRenderPaused = paused;
  if (paused) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  } else {
    clock.getDelta(); // reset dt spike on resume
    if (!rafId) rafId = requestAnimationFrame(animate);
  }
}

window.addEventListener('message', (e) => {
  if (!e.data || typeof e.data !== 'object') return;
  if (e.data.type === 'PAUSE_3D') setRenderPaused(true);
  else if (e.data.type === 'RESUME_3D') setRenderPaused(false);
});
document.addEventListener('visibilitychange', () => setRenderPaused(document.hidden));

function animate() {
  if (isRenderPaused) { rafId = 0; return; }
  rafId = requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // Smooth camera fly animation
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.2);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Real-time ticking wall clock
  if (clockSecHand) {
    const now = new Date();
    const s = now.getSeconds() + now.getMilliseconds() / 1000;
    const m = now.getMinutes() + s / 60;
    const h = (now.getHours() % 12) + m / 60;
    clockSecHand.rotation.z = -(s / 60) * Math.PI * 2;
    clockMinHand.rotation.z = -(m / 60) * Math.PI * 2;
    clockHourHand.rotation.z = -(h / 12) * Math.PI * 2;
  }

  // Rotate floating 3D blueprint hologram on conference table
  if (hologramGroup) {
    hologramGroup.rotation.y = elapsed * 0.55;
    hologramGroup.position.y = 1.28 + Math.sin(elapsed * 2.1) * 0.045;
  }

  // Subtle realistic idle breathing, head glance & typing forearm motion (skip hidden procedural staff)
  for (const s of animatedStaff) {
    if (!s.upper.visible) continue;
    s.upper.rotation.x = 0.06 + Math.sin(elapsed * 1.6 + s.phase) * 0.018;
    if (s.headGroup) {
      s.headGroup.rotation.y = Math.sin(elapsed * 0.7 + s.phase) * 0.07;
    }
    if (s.forearms) {
      s.forearms[0].rotation.x = Math.sin(elapsed * 6.5 + s.phase) * 0.035;
      s.forearms[1].rotation.x = Math.cos(elapsed * 6.5 + s.phase) * 0.035;
    }
  }

  // Subtle living breathing & slight working posture shift for seated AAA GLB staff
  for (const gs of animatedGlbStaff) {
    const t = elapsed * 1.4 + gs.phase;
    gs.wrapper.position.y = gs.baseY + Math.sin(t) * 0.008;
    gs.wrapper.rotation.x = Math.sin(t * 0.7) * 0.015;
    gs.wrapper.rotation.y = Math.sin(t * 0.45) * 0.035;
  }

  // Update animated walking staff with real-time obstacle-free A* pathfinding
  for (const w of walkingStaff) {
    if (w.rec?.deleted || !w.waypoints || w.waypoints.length < 2) continue;

    // Pause walker cleanly if currently selected / dragged / resized in Edit Mode
    if (editMode && selectedId === w.id) {
      w.legs[0].rotation.x *= 0.85;
      w.legs[1].rotation.x *= 0.85;
      w.arms[0].rotation.x *= 0.85;
      w.arms[1].rotation.x *= 0.85;
      w.body.position.y *= 0.85;
      w.body.rotation.z *= 0.85;
      continue;
    }

    if (w.pauseTimer > 0) {
      w.pauseTimer -= dt;
      w.curSpeed = Math.max(0, w.curSpeed - dt * 2.8);
      if (w.glbAction) {
        // Ease animation smoothly down to a stop instead of abrupt mid-stride freeze
        w.glbAction.paused = false;
        w.glbAction.timeScale += (0 - w.glbAction.timeScale) * Math.min(1, dt * 6.0);
      }
      w.legs[0].rotation.x *= 0.85;
      w.legs[1].rotation.x *= 0.85;
      w.arms[0].rotation.x *= 0.85;
      w.arms[1].rotation.x *= 0.85;
      w.body.position.y *= 0.85;
      w.body.rotation.z *= 0.85;
      continue;
    }

    // Build obstacle-free smoothed A* path to next waypoint whenever needed
    if (!w.path || w.pathIdx >= w.path.length) {
      const dest = w.waypoints[w.wpIndex];
      w.path = findClearPath(w.root.position.x, w.root.position.z, dest.x, dest.z);
      w.pathIdx = 0;
      if (w.path.length === 0) {
        w.wpIndex = (w.wpIndex + 1) % w.waypoints.length;
        w.pauseTimer = 0.6;
        continue;
      }
    }

    const isLastPt = w.pathIdx >= w.path.length - 1;
    const target = w.path[w.pathIdx];
    const dx = target.x - w.root.position.x;
    const dz = target.z - w.root.position.z;
    const dist = Math.hypot(dx, dz);
    const reachDist = isLastPt ? 0.16 : 0.42;

    if (dist < reachDist) {
      w.pathIdx += 1;
      if (w.pathIdx >= w.path.length) {
        w.pauseTimer = w.waypoints[w.wpIndex].pause || 0;
        w.wpIndex = (w.wpIndex + 1) % w.waypoints.length;
      }
      continue;
    }

    // Gentle separation steering so the 2 walkers never clip through each other
    let steerX = dx / dist;
    let steerZ = dz / dist;
    for (const other of walkingStaff) {
      if (other === w || other.rec?.deleted) continue;
      const ox = w.root.position.x - other.root.position.x;
      const oz = w.root.position.z - other.root.position.z;
      const od = Math.hypot(ox, oz);
      if (od > 0.01 && od < 1.35) {
        const push = (1.35 - od) / 1.35;
        steerX += (ox / od) * push * 0.65;
        steerZ += (oz / od) * push * 0.65;
      }
    }
    const steerLen = Math.hypot(steerX, steerZ) || 1;
    steerX /= steerLen;
    steerZ /= steerLen;

    // Smooth yaw rotation + gentle speed easing on turns & arrival
    const desiredYaw = Math.atan2(steerX, steerZ);
    let diff = desiredYaw - w.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    w.root.rotation.y += diff * Math.min(1, dt * 5.2);

    const turnFactor = Math.max(0.45, Math.cos(Math.min(Math.abs(diff), Math.PI * 0.5)));
    const arriveFactor = isLastPt && dist < 1.2 ? Math.max(0.32, dist / 1.2) : 1.0;
    const desiredSpeed = w.speed * turnFactor * arriveFactor;
    w.curSpeed += (desiredSpeed - w.curSpeed) * Math.min(1, dt * 4.5);

    const step = Math.min(dist, w.curSpeed * dt);
    w.root.position.x += Math.sin(w.root.rotation.y) * step;
    w.root.position.z += Math.cos(w.root.rotation.y) * step;

    if (w.glbAction) {
      w.glbAction.paused = false;
      // Sync stride cadence smoothly to actual ground speed (natural office pace, zero foot sliding)
      const targetTS = Math.max(0.22, (w.curSpeed / w.speed) * 0.68);
      w.glbAction.timeScale += (targetTS - w.glbAction.timeScale) * Math.min(1, dt * 6.0);
    }

    w.walkPhase += dt * w.curSpeed * 5.2;
    const swing = Math.sin(w.walkPhase);
    w.legs[0].rotation.x = swing * 0.48;
    w.legs[1].rotation.x = -swing * 0.48;
    w.arms[0].rotation.x = -swing * 0.38;
    w.arms[1].rotation.x = w.hasProp ? swing * 0.10 : swing * 0.38;
    w.body.position.y = w.glbAction ? 0 : Math.abs(Math.cos(w.walkPhase)) * 0.04;
    w.body.rotation.z = w.glbAction ? 0 : swing * 0.028;
  }

  updateGlbMixers(dt);
  controls.update();
  if (bloomEnabled) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
  labelRenderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.fov = getResponsiveFov();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  labelRenderer.setSize(w, h);
});

const subTitleEl = document.querySelector('.title-sub');
applyAvailableGlbModels({
  onProgress: (done, total) => {
    if (subTitleEl) subTitleEl.textContent = `Đang nạp & tối ưu model 3D AAA (${done}/${total})...`;
    renderer.shadowMap.needsUpdate = true;
  },
  onComplete: (count) => {
    if (subTitleEl) {
      subTitleEl.textContent = count > 0
        ? `Digital Twin 360° • ${count} Model AAA PBR • 11 Nhân sự Kho`
        : 'Digital Twin 360° • 11 Nhân sự Kho • Trưởng Phòng Văn Hưng';
    }
    // Re-bake static shadow map once all AAA GLBs are mounted & force walkers to re-route around new GLB footprints!
    navDirty = true;
    walkingStaff.forEach((w) => { w.path = []; w.pathIdx = 0; });
    renderer.shadowMap.needsUpdate = true;
  },
});
animate();
