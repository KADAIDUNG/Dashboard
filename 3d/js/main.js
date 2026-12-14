import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { buildSquareGridBase, GRID_CONFIG, getCellLabel, cellToWorld, colIndexToLabel } from './gridBase.js';
import { buildCompanyArchitecture } from './buildings.js';
import { buildNorthIndustrialYards } from './northYards.js';
import { buildSitePerimeter } from './perimeter.js';
import { createGridPainter } from './painter.js';
import { createSiteTerrainTexture } from './textures.js';

const VIEWS = {
  photo: {
    pos: new THREE.Vector3(285, 220, -370),
    target: new THREE.Vector3(-28, 14, -28),
  },
  ship: {
    pos: new THREE.Vector3(165, 38, -285),
    target: new THREE.Vector3(48, 16, -182),
  },
  iso: {
    pos: new THREE.Vector3(330, 255, 375),
    target: new THREE.Vector3(0, 20, 0),
  },
  top: {
    pos: new THREE.Vector3(0, 990, 0.01),
    target: new THREE.Vector3(0, 0, 0),
  },
  front: {
    pos: new THREE.Vector3(0, 88, 430),
    target: new THREE.Vector3(0, 22, 0),
  },
};

const isMobileDevice = window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches;

// Renderer with photographic ACES Filmic tone mapping
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: !isMobileDevice || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.2 : 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // Bake static shipyard shadows ONCE -> 6x smoother 60fps!
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
container.appendChild(renderer.domElement);

// Scene with realistic hazy tropical coastal atmospheric perspective
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xcbd5db, 0.00048);

// Physical Outdoor Atmospheric Sky Shader (replaces flat studio RoomEnvironment!)
const sky = new Sky();
sky.scale.setScalar(4500);
scene.add(sky);

const skyUniforms = sky.material.uniforms;
skyUniforms['turbidity'].value = 6.5;        // Subtle tropical coastal haze
skyUniforms['rayleigh'].value = 1.6;
skyUniforms['mieCoefficient'].value = 0.006;
skyUniforms['mieDirectionalG'].value = 0.82;

const sunVec = new THREE.Vector3();
const sunElevation = 42; // degrees — crisp natural late-morning sun
const sunAzimuth = 148;
const phi = THREE.MathUtils.degToRad(90 - sunElevation);
const theta = THREE.MathUtils.degToRad(sunAzimuth);
sunVec.setFromSphericalCoords(1, phi, theta);
skyUniforms['sunPosition'].value.copy(sunVec);

// Bake physical sky into PMREM environment map for authentic outdoor reflections on water, glass & metal
const pmrem = new THREE.PMREMGenerator(renderer);
const skyScene = new THREE.Scene();
const skyClone = new Sky();
skyClone.scale.setScalar(100);
Object.keys(skyUniforms).forEach((k) => {
  skyClone.material.uniforms[k].value = skyUniforms[k].value;
});
skyScene.add(skyClone);
scene.environment = pmrem.fromScene(skyScene, 0.02).texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(window.innerWidth < window.innerHeight ? 50 : 42, window.innerWidth / window.innerHeight, 1, 5000);
camera.position.copy(VIEWS.photo.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minDistance = 25;
controls.maxDistance = 1550;
controls.target.copy(VIEWS.photo.target);
controls.update();

// Natural Outdoor Daylight Rig (Warm Sunlight + Cool Sky Hemisphere Fill)
const hemiLight = new THREE.HemisphereLight(0xcfe0ef, 0x6f7066, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.45);
sunLight.position.copy(sunVec).multiplyScalar(420);
sunLight.castShadow = true;
const shadowRes = isMobileDevice ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 50;
sunLight.shadow.camera.far = 1200;
const d = 310;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.00035;
sunLight.shadow.normalBias = 0.04;
scene.add(sunLight);

// Realistic muted coastal terrain extending seamlessly to the hazy horizon
const outerFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(4600, 4600),
  new THREE.MeshStandardMaterial({
    color: 0x8f968d,
    roughness: 0.96,
    metalness: 0.0,
  })
);
outerFloor.rotation.x = -Math.PI / 2;
outerFloor.position.y = -2.62;
outerFloor.receiveShadow = true;
scene.add(outerFloor);

// Base platform + toggleable 150x150 checkerboard grid overlay
const { group: gridGroup, gridOverlayGroup, raycastPlane, hoverHighlight } = buildSquareGridBase();
scene.add(gridGroup);

// Realistic Buildings & North Shipyard / Riverfront Complex
const buildingsGroup = buildCompanyArchitecture();
scene.add(buildingsGroup);

const {
  group: northYardsGroup,
  animatedTrolleys,
  waterRippleTex,
  mooredShip,
  steelYardHitbox,
  steelYardHighlight,
} = buildNorthIndustrialYards();
scene.add(northYardsGroup);

const perimeterGroup = buildSitePerimeter();
scene.add(perimeterGroup);

// Interactive Grid Painter & Notes
const painter = createGridPainter({ scene, camera, controls, raycastPlane });

// Grid Overlay Toggle
const btnToggleGrid = document.getElementById('btn-toggle-grid');
function setGridVisible(visible) {
  gridOverlayGroup.visible = visible;
  btnToggleGrid.classList.toggle('active', visible);
}
btnToggleGrid.addEventListener('click', () => setGridVisible(!gridOverlayGroup.visible));

// Auto-show grid when entering paint/rect/erase mode
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.mode !== 'orbit') setGridVisible(true);
  });
});

// Toggle right painting panel for clean full-screen viewing
const painterPanel = document.getElementById('painter-panel');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
function togglePanel() {
  const collapsed = painterPanel.classList.toggle('collapsed');
  btnTogglePanel.textContent = collapsed ? 'Hiện bảng vẽ' : 'Ẩn bảng vẽ';
  btnTogglePanel.classList.toggle('active', collapsed);
}
btnTogglePanel.addEventListener('click', togglePanel);

// When embedded inside the CEO Executive Dashboard (?embed=1), start in clean full-screen 3D mode!
const isEmbedMode = new URLSearchParams(window.location.search).get('embed') === '1';
if (isEmbedMode) {
  document.body.classList.add('is-embed');
  togglePanel();
  const topLeftTitle = document.querySelector('.top-left');
  if (topLeftTitle) topLeftTitle.style.display = 'none';
  const cellReadout = document.getElementById('cell-readout');
  if (cellReadout) cellReadout.style.display = 'none';
} else if (isMobileDevice) {
  // Collapse painter panel initially on mobile so the 3D factory is immediately visible
  togglePanel();
}
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'h' && document.activeElement.tagName !== 'INPUT') {
    togglePanel();
  }
});

// Hover raycasting for grid cell coordinate display + clickable Bãi Thép Tấm 3D
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const readoutEl = document.getElementById('cell-readout');

// Floating hover tooltip for clickable Bãi Thép Tấm
const zoneTip = document.createElement('div');
zoneTip.style.cssText = 'position:fixed;z-index:40;pointer-events:none;display:none;background:rgba(18,29,43,0.92);color:#fff;padding:7px 12px;border-radius:9px;font-size:12px;font-weight:700;border:1px solid rgba(245,158,11,0.75);box-shadow:0 6px 18px rgba(0,0,0,0.3);white-space:nowrap;';
zoneTip.innerHTML = 'Bãi Thép Tấm 3D <span style="color:#fbbf24;margin-left:4px;">• Bấm để xem chi tiết →</span>';
document.body.appendChild(zoneTip);

let hoveredZone = null; // 'steel' | 'vtp' | null
let downPt = { x: 0, y: 0 };

function getVtpTargets() {
  return {
    hitbox: architectureGroup?.userData?.vtpHitbox || null,
    highlight: architectureGroup?.userData?.vtpHighlight || null,
  };
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPt = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if ((e.pointerType !== 'touch' && e.button !== 0) || gridOverlayGroup.visible) return;
  const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
  const maxTapDist = e.pointerType === 'touch' ? 12 : 6;
  if (dist > maxTapDist) return; // ignore orbit drag

  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const { hitbox: vtpHitbox } = getVtpTargets();
  if (vtpHitbox && raycaster.intersectObject(vtpHitbox).length > 0) {
    window.parent.postMessage({ type: 'OPEN_VTP_3D' }, '*');
    return;
  }
  if (steelYardHitbox && raycaster.intersectObject(steelYardHitbox).length > 0) {
    window.parent.postMessage({ type: 'OPEN_STEEL_3D' }, '*');
  }
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  // Check hover on clickable Kho VTP & Bãi Thép Tấm (when not painting grid)
  const { hitbox: vtpHitbox, highlight: vtpHighlight } = getVtpTargets();
  if (!gridOverlayGroup.visible) {
    const hitVtp = vtpHitbox && raycaster.intersectObject(vtpHitbox).length > 0;
    const hitSteel = !hitVtp && steelYardHitbox && raycaster.intersectObject(steelYardHitbox).length > 0;
    hoveredZone = hitVtp ? 'vtp' : hitSteel ? 'steel' : null;
    if (vtpHighlight) vtpHighlight.visible = hitVtp;
    if (steelYardHighlight) steelYardHighlight.visible = hitSteel;
    renderer.domElement.style.cursor = hoveredZone ? 'pointer' : '';
    if (hoveredZone) {
      zoneTip.innerHTML = hoveredZone === 'vtp'
        ? 'Kho VTP (Vật Tư Phụ) 3D <span style="color:#fbbf24;margin-left:4px;">• Bấm để xem chi tiết →</span>'
        : 'Bãi Thép Tấm 3D <span style="color:#fbbf24;margin-left:4px;">• Bấm để xem chi tiết →</span>';
      zoneTip.style.display = 'block';
      zoneTip.style.left = `${e.clientX + 14}px`;
      zoneTip.style.top = `${e.clientY - 12}px`;
    } else {
      zoneTip.style.display = 'none';
    }
  } else if (hoveredZone) {
    hoveredZone = null;
    if (vtpHighlight) vtpHighlight.visible = false;
    if (steelYardHighlight) steelYardHighlight.visible = false;
    zoneTip.style.display = 'none';
  }

  const hits = raycaster.intersectObject(raycastPlane);

  if (hits.length > 0) {
    const p = hits[0].point;
    const { totalSize, cellSize, cells } = GRID_CONFIG;
    const col = Math.floor((p.x + totalSize / 2) / cellSize);
    const row = Math.floor((p.z + totalSize / 2) / cellSize);

    if (col >= 0 && col < cells && row >= 0 && row < cells) {
      const center = cellToWorld(col, row);
      hoverHighlight.position.set(center.x, 0.06, center.z);
      hoverHighlight.visible = gridOverlayGroup.visible;
      const lbl = getCellLabel(col, row);
      readoutEl.innerHTML = `Đang chỉ ô: <strong>${lbl}</strong> &nbsp;•&nbsp; Cột ${colIndexToLabel(col)} (${col + 1}/${cells}), Hàng ${row + 1}/${cells} (${cellSize}m × ${cellSize}m)`;
      return;
    }
  }
  hoverHighlight.visible = false;
});

// View switcher
let transition = null;
document.querySelectorAll('.view-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.view;
    const v = VIEWS[key];
    if (!v) return;
    document.querySelectorAll('.view-btn[data-view]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (key === 'top') setGridVisible(true);
    transition = {
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos: v.pos.clone(),
      endTarget: v.target.clone(),
      t: 0,
    };
  });
});

controls.addEventListener('start', () => {
  transition = null;
});

window.addEventListener('resize', () => {
  camera.fov = window.innerWidth < window.innerHeight ? 50 : 42;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let simTime = 0;
let isRenderPaused = false;
let rafId = 0;

function setRenderPaused(paused) {
  if (isRenderPaused === paused) return;
  isRenderPaused = paused;
  if (paused) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  } else {
    clock.getDelta();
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
  simTime += dt;

  // Gentle hoist trolley motion along the Goliath cranes
  for (const t of animatedTrolleys) {
    t.mesh.position.x = t.baseX + Math.sin(simTime * 0.3 + t.phase) * t.range;
  }

  // Subtle realistic river water ripple scroll & gentle moored ship bobbing
  if (waterRippleTex) {
    waterRippleTex.offset.x = (simTime * 0.012) % 1;
    waterRippleTex.offset.y = (simTime * 0.006) % 1;
  }
  if (mooredShip) {
    mooredShip.position.y = 0.08 + Math.sin(simTime * 0.9) * 0.14;
    mooredShip.rotation.x = Math.sin(simTime * 0.65) * 0.006;
  }

  if (transition) {
    transition.t += dt / 0.85;
    const p = Math.min(transition.t, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    camera.position.lerpVectors(transition.startPos, transition.endPos, ease);
    controls.target.lerpVectors(transition.startTarget, transition.endTarget, ease);
    if (p >= 1) transition = null;
  }

  controls.update();
  painter.updateLabels();
  renderer.render(scene, camera);
}

animate();
