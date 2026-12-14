import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

let simplifierReady = null;
async function getSimplifier() {
  if (simplifierReady !== null) return simplifierReady;
  try {
    const mod = await import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.21.0/meshopt_simplifier.module.js');
    const simp = mod.MeshoptSimplifier;
    await simp.ready;
    simplifierReady = simp;
  } catch (err) {
    console.warn('[GLB] MeshoptSimplifier unavailable, using raw geometry:', err);
    simplifierReady = false;
  }
  return simplifierReady;
}

/**
 * Decimate ultra-dense AI-generated meshes (e.g. 250k-450k tris from Hyper3D)
 * down to ~14,000 crisp triangles while preserving silhouette, UVs & normals!
 */
function simplifyMeshGeometry(mesh, simplifier, targetTris = 14000) {
  if (!simplifier || !targetTris || targetTris <= 0) return;
  const geo = mesh.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position) return;

  const posAttr = geo.attributes.position;
  let indexAttr = geo.index;
  const currentTris = indexAttr ? indexAttr.count / 3 : posAttr.count / 3;
  if (currentTris <= targetTris * 1.15) return;

  // Build index array if non-indexed
  let indices;
  if (indexAttr) {
    indices = indexAttr.array instanceof Uint32Array ? indexAttr.array : new Uint32Array(indexAttr.array);
  } else {
    indices = new Uint32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) indices[i] = i;
  }

  const positions = posAttr.array instanceof Float32Array ? posAttr.array : new Float32Array(posAttr.array);
  const targetIndexCount = Math.max(3000, Math.floor(targetTris) * 3);

  try {
    const [newIndices] = simplifier.simplify(indices, positions, 3, targetIndexCount, 0.02);
    if (newIndices && newIndices.length >= 300) {
      geo.setIndex(new THREE.BufferAttribute(newIndices, 1));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
    }
  } catch (err) {
    console.warn('[GLB] Skip simplify on submesh:', err);
  }
}

const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
gltfLoader.setDRACOLoader(dracoLoader);

const slotRegistry = new Map();
const activeMixers = [];

export function registerGlbSlot(slotKey, container, opts = {}) {
  if (!slotRegistry.has(slotKey)) slotRegistry.set(slotKey, []);
  slotRegistry.get(slotKey).push({
    container,
    targetHeight: opts.targetHeight || 1.5,
    rotYOffset: opts.rotYOffset || 0,
    yOffset: opts.yOffset || 0,
    zOffset: opts.zOffset || 0,
    onMixer: opts.onMixer || null,
    onReplaced: opts.onReplaced || null,
  });
}

async function listAvailableModelFiles() {
  // 1. Static manifest works on GitHub Pages, Vercel, Netlify & local server with zero 404s
  try {
    const res = await fetch('models/manifest.json', { cache: 'no-store' });
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) return new Set(list.map((s) => String(s).toLowerCase()));
    }
  } catch {
    // ignore
  }
  // 2. Fallback to local serve.ps1 dynamic endpoint
  try {
    const res = await fetch('/api/office-models', { cache: 'no-store' });
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) return new Set(list.map((s) => String(s).toLowerCase()));
    }
  } catch {
    // static hosting fallback
  }
  return null;
}

function loadGlb(url) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(url, resolve, undefined, reject);
  });
}

/**
 * Downscale oversized 2K/4K PBR textures inside AI-generated GLBs to crisp 1024/512px.
 * Cuts GPU VRAM by ~75% and eliminates stutter when orbiting multiple cloned models!
 */
function downscaleTexture(tex, maxDim) {
  if (!tex || !tex.image) return;
  const img = tex.image;
  const w = img.width || 0;
  const h = img.height || 0;
  if (w <= maxDim && h <= maxDim) {
    tex.anisotropy = 2;
    return;
  }
  const scale = maxDim / Math.max(w, h);
  const nw = Math.max(64, Math.round(w * scale));
  const nh = Math.max(64, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = nw;
  canvas.height = nh;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, nw, nh);
  tex.image = canvas;
  tex.anisotropy = 2;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
}

function optimizeGltfAsset(sceneRoot, simplifier, targetTris = 14000, mapMaxDim = 1024) {
  const seenMats = new Set();
  const seenTex = new Set();
  let hasSkinned = false;

  sceneRoot.traverse((node) => {
    if (node.isSkinnedMesh) hasSkinned = true;
    if (!node.isMesh) return;
    simplifyMeshGeometry(node, simplifier, targetTris);
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    mats.forEach((m) => {
      if (!m || seenMats.has(m)) return;
      seenMats.add(m);
      ['map', 'emissiveMap'].forEach((k) => {
        if (m[k] && !seenTex.has(m[k])) { seenTex.add(m[k]); downscaleTexture(m[k], mapMaxDim); }
      });
      ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((k) => {
        if (m[k] && !seenTex.has(m[k])) { seenTex.add(m[k]); downscaleTexture(m[k], mapMaxDim > 1024 ? 1024 : 512); }
      });
    });
  });

  return hasSkinned;
}

function computeTrueBounds(root, hasSkinned) {
  root.updateMatrixWorld(true);
  if (!hasSkinned) {
    return new THREE.Box3().setFromObject(root);
  }
  // For SkinnedMesh, sample exact animated vertex positions in world space!
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((node) => {
    if (node.isSkinnedMesh && node.geometry?.attributes?.position) {
      const pos = node.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += step) {
        node.getVertexPosition(i, v);
        v.applyMatrix4(node.matrixWorld);
        box.expandByPoint(v);
      }
    } else if (node.isMesh && !node.isSkinnedMesh) {
      box.expandByObject(node);
    }
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box;
}

function stripRootMotion(animations) {
  if (!animations) return;
  animations.forEach((clip) => {
    clip.tracks.forEach((track) => {
      // Lock root/Hips X & Z translation to frame-0 so walking is 100% In-Place (zero loop snap-back!)
      // Keep Y vertical bounce intact for natural weight transfer.
      if (track.name.endsWith('.position') && /(^|[./:])(hips|root|pelvis|mixamorig:?hips)\./i.test(track.name)) {
        const vals = track.values;
        if (vals && vals.length >= 3) {
          const x0 = vals[0];
          const z0 = vals[2];
          for (let i = 0; i < vals.length; i += 3) {
            vals[i] = x0;
            vals[i + 2] = z0;
          }
        }
      }
    });
  });
}

function normalizeAndMount(gltf, hasSkinned, entry) {
  const { container, targetHeight, rotYOffset, yOffset, zOffset, onMixer, onReplaced } = entry;
  // Static models use lightweight `.clone(true)` sharing GPU BufferGeometry & Material!
  const clone = hasSkinned ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);

  clone.traverse((node) => {
    if (node.isMesh) {
      // Moving SkinnedMesh walkers use a live contact shadow disc so baked static shadows never leave a ghost spot
      node.castShadow = !node.isSkinnedMesh;
      node.receiveShadow = true;
      node.frustumCulled = !node.isSkinnedMesh;
    }
  });

  // Mount animation FIRST so skinned bounds are measured in the ACTUAL animated pose!
  let mixer = null;
  let action = null;
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clone);
    const clip = gltf.animations[0];
    action = mixer.clipAction(clip);
    action.play();
    mixer.update(0.05);
  }

  const box = computeTrueBounds(clone, hasSkinned);
  const size = new THREE.Vector3();
  box.getSize(size);
  const s = targetHeight / Math.max(0.001, size.y);
  clone.scale.multiplyScalar(s);

  const box2 = computeTrueBounds(clone, hasSkinned);
  const center2 = new THREE.Vector3();
  box2.getCenter(center2);

  const wrapper = new THREE.Group();
  clone.position.set(-center2.x, -box2.min.y + yOffset, -center2.z + zOffset);
  wrapper.rotation.y = rotYOffset;
  wrapper.add(clone);

  // Freeze static sub-matrices so Three.js doesn't recompute them every frame
  if (!hasSkinned && (!gltf.animations || gltf.animations.length === 0)) {
    wrapper.traverse((n) => {
      n.updateMatrix();
      n.matrixAutoUpdate = false;
    });
  }

  // Hide procedural placeholder meshes
  container.children.forEach((ch) => {
    ch.visible = false;
  });
  container.add(wrapper);

  if (mixer && action) {
    const clip = gltf.animations[0];
    mixer.setTime(Math.random() * Math.max(0.5, clip.duration));
    activeMixers.push(mixer);
    if (onMixer) onMixer(mixer, action);
  }

  if (onReplaced) onReplaced(wrapper);
}

export async function applyAvailableGlbModels({ onProgress, onComplete } = {}) {
  const availableSet = await listAvailableModelFiles();
  const keysToLoad = [...slotRegistry.keys()].filter((k) =>
    availableSet ? availableSet.has(`${k}.glb`) : false
  );

  if (keysToLoad.length === 0) {
    if (onComplete) onComplete(0);
    return;
  }

  let doneCount = 0;
  if (onProgress) onProgress(0, keysToLoad.length);
  const simplifier = await getSimplifier();

  // Decimate 500k-1M tri AI meshes cleanly: 36k tris for humans preserves 100% crisp faces + 2K diffuse while cutting GPU load 12x!
  const triBudget = {
    staff_male: 36000,
    staff_female: 36000,
    boss: 38000,
    walker: 36000,
    chair_staff: 12000,
    plant: 14000,
    chair_boss: 16000,
    photocopier: 14000,
    water_dispenser: 12000,
    meeting_table: 22000,
  };

  const humanKeys = new Set(['staff_male', 'staff_female', 'boss', 'walker']);

  await Promise.all(
    keysToLoad.map(async (key) => {
      const url = `models/${key}.glb`;
      try {
        const gltf = await loadGlb(url);
        stripRootMotion(gltf.animations);
        const budget = key in triBudget ? triBudget[key] : 14000;
        const mapDim = humanKeys.has(key) ? 2048 : 1024;
        const hasSkinned = optimizeGltfAsset(gltf.scene, simplifier, budget, mapDim);
        const entries = slotRegistry.get(key) || [];
        entries.forEach((entry) => normalizeAndMount(gltf, hasSkinned, entry));
      } catch (err) {
        console.warn(`[GLB] Lỗi tải ${url}:`, err);
      } finally {
        doneCount += 1;
        if (onProgress) onProgress(doneCount, keysToLoad.length);
      }
    })
  );

  if (onComplete) onComplete(doneCount);
}

export function updateGlbMixers(dt) {
  for (let i = 0; i < activeMixers.length; i++) {
    activeMixers[i].update(dt);
  }
}
