import * as THREE from 'three';
import { rangeToWorldBox, CLUSTER_OFFSET, GRID_CONFIG } from './gridBase.js';
import {
  createYardConcretePBR,
  createWeatheredSteelPBR,
  createWaterRippleTexture,
  createFoliageTexture,
  createCraneBannerTexture,
  createIndustrialRoadTexture,
  createHotRolledSteelPBR,
  createTimberWoodTexture,
  createHazardStripeTexture,
} from './textures.js';
import { createCinematicCargoShip, createDetailedSlipwayHull } from './ships.js';

const CRANE_ORANGE = 0xc8532a;
const CRANE_BLUE = 0x395e88;
const CRANE_DARK = 0x2a3138;
const SAFETY_YELLOW = 0xc79a2c;

/**
 * Helper: yellow zigzag access stairs climbing along one crane leg (distinct detail in photo!)
 */
function addLegStairs(parent, xPos, startY, endY, zOffset, yellowMat) {
  const flights = 7;
  const stepH = (endY - startY) / flights;
  for (let i = 0; i < flights; i++) {
    const y = startY + (i + 0.5) * stepH;
    const stair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 3.8), yellowMat);
    stair.position.set(xPos, y, zOffset);
    stair.rotation.x = i % 2 === 0 ? 0.55 : -0.55;
    parent.add(stair);

    const landing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 1.4), yellowMat);
    landing.position.set(xPos, startY + (i + 1) * stepH, zOffset + (i % 2 === 0 ? 1.6 : -1.6));
    parent.add(landing);
  }
}

/**
 * Create a monumental Shipyard Goliath Gantry Crane (supports 'twoTone' blue/orange or solid 'orange')
 */
function createGoliathCrane({ box, height, style = 'orange', bannerTex, mats }) {
  const crane = new THREE.Group();
  crane.position.set(box.centerX, 0, box.centerZ);

  const span = box.width;
  const halfSpan = span / 2;
  const cantilever = 8.0;
  const totalW = span + cantilever * 2;
  const wheelBase = Math.max(box.depth - 1.2, 13.5);
  const scaleF = height / 50;

  const isTwoTone = style === 'twoTone';
  const mainGirderMat = isTwoTone ? mats.blue : mats.orange;

  // 1. Heavy Bogie Sill Beams
  const sillW = 2.0 * scaleF;
  const sillH = 1.9 * scaleF;
  const sillGeo = new THREE.BoxGeometry(sillW, sillH, wheelBase);

  [-halfSpan + sillW / 2, halfSpan - sillW / 2].forEach((xPos) => {
    const sill = new THREE.Mesh(sillGeo, mats.orange);
    sill.position.set(xPos, sillH / 2 + 0.4, 0);
    sill.castShadow = true;
    sill.receiveShadow = true;
    crane.add(sill);

    [-0.42, -0.26, 0.26, 0.42].forEach((f) => {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.1, 12),
        mats.darkSteel
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(xPos, 0.65, wheelBase * f);
      crane.add(wheel);
    });
  });

  // 2. Monumental A-Frame Portal Legs + Yellow Access Stairs
  const legTopZ = 2.2 * scaleF;
  const legBotZ = wheelBase * 0.43;
  const legH = height - 4.8 * scaleF;
  const legDz = legBotZ - legTopZ;
  const legLen = Math.hypot(legDz, legH);
  const legAngle = Math.atan2(legDz, legH);
  const legThick = 1.6 * scaleF;
  const legGeo = new THREE.BoxGeometry(legThick, legLen, legThick);

  [-halfSpan + sillW / 2, halfSpan - sillW / 2].forEach((xPos, legIdx) => {
    const legF = new THREE.Mesh(legGeo, mats.orange);
    legF.position.set(xPos, sillH + legH / 2, (legBotZ + legTopZ) / 2);
    legF.rotation.x = -legAngle;
    legF.castShadow = true;
    crane.add(legF);

    const legB = new THREE.Mesh(legGeo, mats.orange);
    legB.position.set(xPos, sillH + legH / 2, -(legBotZ + legTopZ) / 2);
    legB.rotation.x = legAngle;
    legB.castShadow = true;
    crane.add(legB);

    // Blue upper inner leg accent panel for the two-tone 70m crane (exact detail in photo!)
    if (isTwoTone) {
      const blueLegPanel = new THREE.Mesh(
        new THREE.BoxGeometry(legThick * 0.65, legH * 0.42, legTopZ * 2.4),
        mats.blue
      );
      blueLegPanel.position.set(xPos, sillH + legH * 0.72, 0);
      crane.add(blueLegPanel);
    }

    // Horizontal portal tie beams
    [0.3, 0.58, 0.82].forEach((ratio) => {
      const zWidth = (legBotZ * (1 - ratio) + legTopZ * ratio) * 2;
      const tie = new THREE.Mesh(
        new THREE.BoxGeometry(legThick * 0.72, 0.9 * scaleF, zWidth),
        mats.orange
      );
      tie.position.set(xPos, sillH + legH * ratio, 0);
      tie.castShadow = true;
      crane.add(tie);
    });

    // Yellow zigzag access stairs on the East leg (visible on both cranes in photo!)
    if (legIdx === 1) {
      addLegStairs(crane, xPos + legThick * 0.9, sillH + 2, height - 5 * scaleF, 0, mats.yellow);
    }

    // Upper orange saddle beam
    const saddle = new THREE.Mesh(
      new THREE.BoxGeometry(legThick * 2.2, 2.8 * scaleF, 6.4 * scaleF),
      mats.orange
    );
    saddle.position.set(xPos, height - 2.6 * scaleF, 0);
    saddle.castShadow = true;
    crane.add(saddle);
  });

  // 3. Massive Double Box Girders (Blue center + Orange cantilever tips for two-tone!)
  const girderH = 3.8 * scaleF;
  const girderZ = 1.8 * scaleF;
  const mainSpanGeo = new THREE.BoxGeometry(span - 4, girderH, girderZ);
  const tipGeo = new THREE.BoxGeometry(cantilever + 3.5, girderH * 0.92, girderZ * 0.95);

  [-2.1 * scaleF, 2.1 * scaleF].forEach((gz) => {
    const centerGirder = new THREE.Mesh(mainSpanGeo, mainGirderMat);
    centerGirder.position.set(0, height - girderH / 2, gz);
    centerGirder.castShadow = true;
    centerGirder.receiveShadow = true;
    crane.add(centerGirder);

    // Orange cantilever end tips
    [-halfSpan - cantilever / 2 + 0.6, halfSpan + cantilever / 2 - 0.6].forEach((tx) => {
      const tip = new THREE.Mesh(tipGeo, mats.orange);
      tip.position.set(tx, height - girderH / 2, gz);
      tip.castShadow = true;
      crane.add(tip);
    });
  });

  // Crisp white logo sign plate on both sides of girder (as in photo!)
  const logoPlateGeo = new THREE.PlaneGeometry(span * 0.18, girderH * 0.58);
  const logoMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35 });
  const logoN = new THREE.Mesh(logoPlateGeo, logoMat);
  logoN.rotation.y = Math.PI;
  logoN.position.set(0, height - girderH / 2, -(2.1 * scaleF + girderZ / 2 + 0.1));
  crane.add(logoN);

  const logoS = new THREE.Mesh(logoPlateGeo, logoMat);
  logoS.position.set(0, height - girderH / 2, 2.1 * scaleF + girderZ / 2 + 0.1);
  crane.add(logoS);

  // Yellow top safety railing
  const rail = new THREE.Mesh(new THREE.BoxGeometry(totalW * 0.94, 1.1, 0.14), mats.yellow);
  rail.position.set(0, height + 0.55, 3.0 * scaleF);
  crane.add(rail);

  // Operator cabin
  const cabin = new THREE.Group();
  cabin.position.set(halfSpan - 7.5, height - girderH - 2.6, 3.0 * scaleF);
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 3.2), mats.white);
  cabBody.castShadow = true;
  cabin.add(cabBody);
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.8, 3.3), mats.cabGlass);
  cabGlass.position.y = 0.3;
  cabin.add(cabGlass);
  const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.0, 2.6), mats.orange);
  hanger.position.set(0, 2.8, -1.0);
  cabin.add(hanger);
  crane.add(cabin);

  // Dual Hoist Trolleys + Hook Blocks
  const trolleys = [];
  [-span * 0.18, span * 0.18].forEach((tx, idx) => {
    const trolley = new THREE.Group();
    trolley.position.set(tx, height + 0.5, 0);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(5.5 * scaleF, 1.8 * scaleF, 5.2 * scaleF),
      mats.darkSteel
    );
    base.castShadow = true;
    trolley.add(base);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9 * scaleF, 0.9 * scaleF, 3.4 * scaleF, 14),
      mats.yellow
    );
    drum.rotation.x = Math.PI / 2;
    drum.position.y = 1.2 * scaleF;
    trolley.add(drum);

    const cableLen = height * 0.38;
    const cableGeo = new THREE.CylinderGeometry(0.08, 0.08, cableLen, 6);
    [-0.9, 0.9].forEach((cz) => {
      const cable = new THREE.Mesh(cableGeo, mats.darkSteel);
      cable.position.set(0, -cableLen / 2, cz);
      trolley.add(cable);
    });

    const hook = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 2.6), mats.yellow);
    hook.position.set(0, -cableLen - 0.8, 0);
    hook.castShadow = true;
    trolley.add(hook);

    crane.add(trolley);
    trolleys.push({ mesh: trolley, baseX: tx, range: span * 0.15, phase: idx * 2.2 });
  });

  return { group: crane, trolleys };
}

/**
 * Small single-girder red-orange gantry crane for Bãi thép tấm (seen on far right of photo!)
 */
function createMiniGantryCrane(span, height, mats) {
  const g = new THREE.Group();
  const half = span / 2;

  // Girder
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 2.4, 1.1, 0.9), mats.orange);
  beam.position.y = height;
  beam.castShadow = true;
  g.add(beam);

  // Legs & sill beams with yellow-black safety hazard end bumpers
  [-half, half].forEach((xPos) => {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 4.8), mats.orange);
    sill.position.set(xPos, 0.48, 0);
    g.add(sill);

    [-2.48, 2.48].forEach((bz) => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.65, 0.28), mats.hazardStripe);
      bumper.position.set(xPos, 0.45, bz);
      g.add(bumper);
    });

    [-1.6, 1.6].forEach((dz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, height, 0.55), mats.orange);
      leg.position.set(xPos, height / 2, dz * 0.5);
      leg.rotation.x = dz > 0 ? -0.14 : 0.14;
      leg.castShadow = true;
      g.add(leg);
    });
  });

  // Mini hoist
  const hoist = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), mats.yellow);
  hoist.position.set(0, height - 0.8, 0);
  g.add(hoist);

  return g;
}

/**
 * Open-lattice 3D industrial steel offshore/pipe-rack truss module (as seen in rows on Bãi thành phẩm!)
 */
function createSteelLatticeModule(width, height, depth, mats) {
  const mod = new THREE.Group();
  const colsX = Math.max(3, Math.round(width / 6));
  const colsZ = Math.max(3, Math.round(depth / 6));
  const beamThick = 0.52;

  // Vertical corner & grid columns
  const colGeo = new THREE.BoxGeometry(beamThick, height, beamThick);
  for (let ix = 0; ix <= colsX; ix++) {
    const x = (ix / colsX - 0.5) * width;
    for (let iz = 0; iz <= colsZ; iz++) {
      if (ix === 0 || ix === colsX || iz === 0 || iz === colsZ) {
        const z = (iz / colsZ - 0.5) * depth;
        const col = new THREE.Mesh(colGeo, mats.steelFrame);
        col.position.set(x, height / 2, z);
        col.castShadow = true;
        mod.add(col);
      }
    }
  }

  // Horizontal grid deck frames (bottom + top deck level)
  [0.8, height - 0.3].forEach((y) => {
    // Beams running along X
    const bxGeo = new THREE.BoxGeometry(width, beamThick, beamThick);
    for (let iz = 0; iz <= colsZ; iz++) {
      const z = (iz / colsZ - 0.5) * depth;
      const b = new THREE.Mesh(bxGeo, mats.steelFrame);
      b.position.set(0, y, z);
      b.castShadow = true;
      mod.add(b);
    }
    // Beams running along Z
    const bzGeo = new THREE.BoxGeometry(beamThick, beamThick, depth);
    for (let ix = 0; ix <= colsX; ix++) {
      const x = (ix / colsX - 0.5) * width;
      const b = new THREE.Mesh(bzGeo, mats.steelFrame);
      b.position.set(x, y, 0);
      mod.add(b);
    }
  });

  return mod;
}

/**
 * Massive Rust-Oxide Primer Ship/Barge Hull in Khu đóng tàu (exact match to photo!)
 * Wide flat-deck steel vessel with pointed bow pointing South (+Z, inland toward Xưởng Phụ)
 */
function createRustPrimerBargeHull(mats) {
  const hull = new THREE.Group();

  const w = 34;
  const len = 76;
  const h = 11.5;

  // Pointed hull silhouette in 2D (extruded vertically)
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -len / 2);       // Stern North-West
  shape.lineTo(w / 2, -len / 2);        // Stern North-East
  shape.lineTo(w / 2, len * 0.22);      // Side East
  shape.lineTo(w * 0.22, len * 0.44);   // Bow shoulder East
  shape.lineTo(0, len / 2);             // Bow tip pointing South (+Z)
  shape.lineTo(-w * 0.22, len * 0.44);  // Bow shoulder West
  shape.lineTo(-w / 2, len * 0.22);     // Side West
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  const body = new THREE.Mesh(geo, mats.rustPrimer);
  body.rotation.x = Math.PI / 2; // extrude downward/upward cleanly
  body.position.y = h;
  body.castShadow = true;
  body.receiveShadow = true;
  hull.add(body);

  // Recessed dark deck hatch coamings & deck ribs (visible on top of the brown hull in photo!)
  const hatchMat = mats.rustDark;
  [-18, -4, 10].forEach((zPos) => {
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 9), hatchMat);
    hatch.position.set(0, h + 0.4, zPos);
    hull.add(hatch);
  });

  // Perimeter bulwark rim
  const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, len * 0.7), hatchMat);
  rimL.position.set(-w / 2 + 0.4, h + 0.6, -len * 0.14);
  hull.add(rimL);

  const rimR = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, len * 0.7), hatchMat);
  rimR.position.set(w / 2 - 0.4, h + 0.6, -len * 0.14);
  hull.add(rimR);

  return hull;
}

/**
 * Giant Red Heavy-Lift Cargo Ship moored along the North quay of Bãi thành phẩm (bottom-left of photo!)
 */
function createMooredCargoShip(mats) {
  const ship = new THREE.Group();
  const len = 142;
  const w = 23;
  const hullH = 12.5;

  // Ship hull pointing West (-X), stern on East (+X)
  const shape = new THREE.Shape();
  shape.moveTo(len / 2, -w / 2);        // Stern
  shape.lineTo(len / 2, w / 2);
  shape.lineTo(-len * 0.34, w / 2);
  shape.lineTo(-len / 2, 0);            // Pointed bow pointing West (-X)
  shape.lineTo(-len * 0.34, -w / 2);
  shape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: hullH, bevelEnabled: false });
  const hullMesh = new THREE.Mesh(hullGeo, mats.cargoShipRed);
  hullMesh.rotation.x = Math.PI / 2;
  hullMesh.position.y = hullH;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  ship.add(hullMesh);

  // Dark green/grey open cargo hold deck
  const hold = new THREE.Mesh(new THREE.BoxGeometry(len * 0.62, 1.2, w * 0.74), mats.shipDeckGreen);
  hold.position.set(-8, hullH + 0.5, 0);
  ship.add(hold);

  // White multi-tier stern bridge superstructure (East end, exact match to photo!)
  const bridge1 = new THREE.Mesh(new THREE.BoxGeometry(22, 8.5, w * 0.82), mats.white);
  bridge1.position.set(len * 0.37, hullH + 4.25, 0);
  bridge1.castShadow = true;
  ship.add(bridge1);

  const bridge2 = new THREE.Mesh(new THREE.BoxGeometry(15, 6.5, w * 0.68), mats.white);
  bridge2.position.set(len * 0.39, hullH + 11.5, 0);
  bridge2.castShadow = true;
  ship.add(bridge2);

  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(15.3, 1.8, w * 0.7), mats.cabGlass);
  bridgeWin.position.set(len * 0.39, hullH + 13.0, 0);
  ship.add(bridgeWin);

  // Red funnel chimney behind bridge
  const funnel = new THREE.Mesh(new THREE.BoxGeometry(5.5, 7.5, 4.5), mats.cargoShipRed);
  funnel.position.set(len * 0.43, hullH + 17.5, 0);
  funnel.castShadow = true;
  ship.add(funnel);

  // Shipboard crane mast near stern
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 26, 10), mats.white);
  mast.position.set(len * 0.24, hullH + 13, w * 0.25);
  mast.rotation.z = 0.25;
  ship.add(mast);

  return ship;
}

/**
 * Lush organic coastal mangrove tree cluster (dappled foliage texture, irregular canopies)
 */
function createCoastalTree(trunkMat, leafMat, scale = 1) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 3.6, 6), trunkMat);
  trunk.position.y = 1.8;
  t.add(trunk);

  const puffs = [
    { x: 0, y: 5.4, z: 0, rx: 4.2, ry: 2.8, rz: 3.8 },
    { x: 2.4, y: 4.4, z: 1.5, rx: 3.1, ry: 2.2, rz: 2.9 },
    { x: -2.2, y: 4.6, z: -1.3, rx: 3.2, ry: 2.3, rz: 3.0 },
    { x: 1.0, y: 4.2, z: -2.1, rx: 2.6, ry: 2.0, rz: 2.5 },
    { x: -1.3, y: 5.9, z: 1.2, rx: 2.5, ry: 2.0, rz: 2.4 },
  ];
  puffs.forEach((p) => {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), leafMat);
    crown.scale.set(p.rx, p.ry, p.rz);
    crown.position.set(p.x, p.y, p.z);
    crown.rotation.set(p.x * 0.3, p.z * 0.4, 0);
    crown.castShadow = true;
    crown.receiveShadow = true;
    t.add(crown);
  });

  t.scale.setScalar(scale);
  return t;
}

/**
 * Build all 5 North-side Heavy Industrial Zones + Riverfront, Cargo Ship & Mangrove Trees
 */
export function buildNorthIndustrialYards() {
  const group = new THREE.Group();
  const animatedTrolleys = [];

  const concretePBR = createYardConcretePBR(10, 8);
  const orangePBR = createWeatheredSteelPBR(CRANE_ORANGE, { rustAmount: 0.25, grime: 0.3, repeatX: 3, repeatY: 3 });
  const bluePBR = createWeatheredSteelPBR(CRANE_BLUE, { rustAmount: 0.22, grime: 0.3, repeatX: 4, repeatY: 2 });
  const rustPBR = createWeatheredSteelPBR(0x8e4c3c, { rustAmount: 0.72, grime: 0.45, repeatX: 4, repeatY: 6 });
  const shipRedPBR = createWeatheredSteelPBR(0x9b3329, { rustAmount: 0.45, grime: 0.4, repeatX: 6, repeatY: 2 });
  const hotRolledPBR = createHotRolledSteelPBR();
  const timberTex = createTimberWoodTexture();
  const roadTex = createIndustrialRoadTexture(1, 18);
  const hazardTex = createHazardStripeTexture();
  const waterRippleTex = createWaterRippleTexture();
  const foliageTex = createFoliageTexture();
  const bannerTex = createCraneBannerTexture('ĐẠI DŨNG');

  const mats = {
    concrete: new THREE.MeshStandardMaterial({
      map: concretePBR.map,
      bumpMap: concretePBR.bumpMap,
      bumpScale: 0.25,
      roughness: 0.9,
      metalness: 0.03,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      map: concretePBR.map,
      bumpMap: concretePBR.bumpMap,
      bumpScale: 0.28,
      color: 0xa7aca9,
      roughness: 0.92,
      metalness: 0.04,
    }),
    orange: new THREE.MeshStandardMaterial({
      map: orangePBR.map,
      bumpMap: orangePBR.bumpMap,
      bumpScale: 0.16,
      roughnessMap: orangePBR.roughnessMap,
      roughness: 0.58,
      metalness: 0.28,
    }),
    blue: new THREE.MeshStandardMaterial({
      map: bluePBR.map,
      bumpMap: bluePBR.bumpMap,
      bumpScale: 0.16,
      roughnessMap: bluePBR.roughnessMap,
      roughness: 0.56,
      metalness: 0.3,
    }),
    darkSteel: new THREE.MeshStandardMaterial({ color: CRANE_DARK, roughness: 0.55, metalness: 0.58 }),
    yellow: new THREE.MeshStandardMaterial({ color: SAFETY_YELLOW, roughness: 0.55, metalness: 0.2 }),
    white: new THREE.MeshStandardMaterial({ color: 0xdedfd9, roughness: 0.52, metalness: 0.1 }),
    cabGlass: new THREE.MeshStandardMaterial({ color: 0x223645, roughness: 0.12, metalness: 0.8 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x52585e, roughness: 0.48, metalness: 0.72 }),
    rustPrimer: new THREE.MeshStandardMaterial({
      map: rustPBR.map,
      bumpMap: rustPBR.bumpMap,
      bumpScale: 0.22,
      roughnessMap: rustPBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.22,
    }),
    rustDark: new THREE.MeshStandardMaterial({ color: 0x6b3a2d, roughness: 0.82, metalness: 0.25 }),
    cargoShipRed: new THREE.MeshStandardMaterial({
      map: shipRedPBR.map,
      bumpMap: shipRedPBR.bumpMap,
      bumpScale: 0.2,
      roughnessMap: shipRedPBR.roughnessMap,
      roughness: 0.62,
      metalness: 0.26,
    }),
    shipDeckGreen: new THREE.MeshStandardMaterial({ color: 0x35473f, roughness: 0.78, metalness: 0.2 }),
    steelFrame: new THREE.MeshStandardMaterial({ color: 0x697078, roughness: 0.54, metalness: 0.58 }),
    steelPlate: new THREE.MeshStandardMaterial({
      map: hotRolledPBR.map,
      bumpMap: hotRolledPBR.bumpMap,
      bumpScale: 0.14,
      roughness: 0.38,
      metalness: 0.72,
    }),
    timberWood: new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.9, metalness: 0.0 }),
    asphaltRoad: new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85, metalness: 0.05 }),
    hazardStripe: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55 }),
    water: new THREE.MeshStandardMaterial({
      color: 0x6a7a6c,
      bumpMap: waterRippleTex,
      bumpScale: 0.42,
      roughness: 0.18,
      metalness: 0.22,
      envMapIntensity: 1.45,
    }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x4a3d30, roughness: 0.95 }),
    leaf1: new THREE.MeshStandardMaterial({ map: foliageTex, color: 0x8ea382, roughness: 0.92, metalness: 0.0 }),
    leaf2: new THREE.MeshStandardMaterial({ map: foliageTex, color: 0x7b9272, roughness: 0.92, metalness: 0.0 }),
  };

  const shipYardBox = rangeToWorldBox('K2', 'AC24', CLUSTER_OFFSET);
  const finishedBox = rangeToWorldBox('AE1', 'BH20', CLUSTER_OFFSET);
  const plateBox = rangeToWorldBox('E2', 'I23', CLUSTER_OFFSET);

  // =========================================================================
  // NORTH RIVERFRONT WATER (covering North of the quay & recessed into Khu đóng tàu!)
  // =========================================================================
  const quayNorthZ = finishedBox.centerZ - finishedBox.depth / 2; // North edge of Bãi thành phẩm
  const northEdgeZ = -GRID_CONFIG.totalSize / 2;
  const riverDepth = quayNorthZ - northEdgeZ;

  const mainRiver = new THREE.Mesh(
    new THREE.PlaneGeometry(4600, riverDepth + 1400),
    mats.water
  );
  mainRiver.rotation.x = -Math.PI / 2;
  mainRiver.position.set(0, 0.08, northEdgeZ + riverDepth / 2 - 700);
  mainRiver.receiveShadow = true;
  group.add(mainRiver);

  // Recessed water basin inside Khu đóng tàu slipway (K2 -> AC24, outer North 65% is water!)
  const slipWater = new THREE.Mesh(
    new THREE.PlaneGeometry(shipYardBox.width - 10, shipYardBox.depth * 0.72),
    mats.water
  );
  slipWater.rotation.x = -Math.PI / 2;
  slipWater.position.set(
    shipYardBox.centerX,
    0.42,
    shipYardBox.centerZ - shipYardBox.depth * 0.14
  );
  slipWater.receiveShadow = true;
  group.add(slipWater);

  // =========================================================================
  // KHU 1: KHU ĐÓNG TÀU (K2 -> AC24 | 95m x 115m) + Rust-Red Barge Hull
  // =========================================================================
  const shipYardPad = new THREE.Mesh(
    new THREE.BoxGeometry(shipYardBox.width, 0.38, shipYardBox.depth),
    mats.concrete
  );
  shipYardPad.position.set(shipYardBox.centerX, 0.19, shipYardBox.centerZ);
  shipYardPad.receiveShadow = true;
  group.add(shipYardPad);

  // Steel crane rails along East & West edges of Khu đóng tàu
  [-shipYardBox.width / 2 + 1.1, shipYardBox.width / 2 - 1.1].forEach((dx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, shipYardBox.depth), mats.rail);
    rail.position.set(shipYardBox.centerX + dx, 0.48, shipYardBox.centerZ);
    group.add(rail);
  });

  // Detailed Rust-Oxide Primer Flat-Deck Barge/Ship Hull under construction (exact match to photo!)
  const rustHull = createDetailedSlipwayHull(mats);
  rustHull.position.set(shipYardBox.centerX, 0.45, shipYardBox.centerZ - 4);
  group.add(rustHull);

  // =========================================================================
  // KHU 4: CẨU TRỤC 50M — SOLID ORANGE-RED (K14 -> AC16 | 95m x 15m | Cao 50m)
  // =========================================================================
  const craneShipBox = rangeToWorldBox('K14', 'AC16', CLUSTER_OFFSET);
  const craneShip = createGoliathCrane({
    box: craneShipBox,
    height: 50,
    style: 'orange',
    bannerTex,
    mats,
  });
  group.add(craneShip.group);
  animatedTrolleys.push(...craneShip.trolleys);

  // =========================================================================
  // KHU 2: BÃI THÀNH PHẨM (AE1 -> BH20 | 150m x 100m) + Open-Lattice Steel Frames
  // =========================================================================
  const finishedPad = new THREE.Mesh(
    new THREE.BoxGeometry(finishedBox.width, 0.38, finishedBox.depth),
    mats.concrete
  );
  finishedPad.position.set(finishedBox.centerX, 0.19, finishedBox.centerZ);
  finishedPad.receiveShadow = true;
  group.add(finishedPad);

  // Rows of detailed 3D open-lattice steel offshore/pipe-rack truss modules (as in photo!)
  const latticeConfigs = [
    { x: finishedBox.centerX - 42, z: finishedBox.centerZ - 14, w: 30, h: 7.5, d: 52 },
    { x: finishedBox.centerX - 6,  z: finishedBox.centerZ - 10, w: 28, h: 8.0, d: 58 },
    { x: finishedBox.centerX + 30, z: finishedBox.centerZ - 16, w: 26, h: 7.0, d: 44 },
    { x: finishedBox.centerX + 30, z: finishedBox.centerZ + 22, w: 26, h: 6.5, d: 24 },
  ];
  latticeConfigs.forEach((cfg) => {
    const mod = createSteelLatticeModule(cfg.w, cfg.h, cfg.d, mats);
    mod.position.set(cfg.x, 0.38, cfg.z);
    group.add(mod);
  });

  // CINEMATIC GIANT RED HEAVY-LIFT CARGO SHIP moored right along the North quay!
  const mooredShip = createCinematicCargoShip();
  mooredShip.position.set(finishedBox.centerX + 4, 0.08, quayNorthZ - 17);
  mooredShip.rotation.y = -0.05;
  group.add(mooredShip);

  // =========================================================================
  // KHU 3: CẨU TRỤC 70M — TWO-TONE BLUE & ORANGE (AO11 -> BH13 | 100m x 15m | Cao 70m)
  // =========================================================================
  const craneFinishBox = rangeToWorldBox('AO11', 'BH13', CLUSTER_OFFSET);

  [-craneFinishBox.width / 2 + 1.4, craneFinishBox.width / 2 - 1.4].forEach((dx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, finishedBox.depth), mats.rail);
    rail.position.set(craneFinishBox.centerX + dx, 0.5, finishedBox.centerZ);
    group.add(rail);
  });

  const craneFinish = createGoliathCrane({
    box: craneFinishBox,
    height: 70,
    style: 'twoTone',
    bannerTex,
    mats,
  });
  group.add(craneFinish.group);
  animatedTrolleys.push(...craneFinish.trolleys);

  // =========================================================================
  // KHU 5: BÃI THÉP TẤM (E2 -> I23 | 25m x 110m) — Style from warehouse3d.js!
  // 4-m central asphalt road with yellow-white markings + hot-rolled metallic steel stacks
  // on wooden dunnage blocks + 2 orange 30T mini-gantry cranes with hazard bumpers!
  // =========================================================================
  const platePad = new THREE.Mesh(
    new THREE.BoxGeometry(plateBox.width, 0.38, plateBox.depth),
    mats.concreteDark
  );
  platePad.position.set(plateBox.centerX, 0.19, plateBox.centerZ);
  platePad.receiveShadow = true;
  group.add(platePad);

  // 4m central asphalt road aisle running straight down the center of Bãi thép tấm (from warehouse3d.js!)
  const plateRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, plateBox.depth - 1.5),
    mats.asphaltRoad
  );
  plateRoad.rotation.x = -Math.PI / 2;
  plateRoad.position.set(plateBox.centerX, 0.41, plateBox.centerZ);
  plateRoad.receiveShadow = true;
  group.add(plateRoad);

  // Crane rails along both sides of Bãi thép tấm
  [-plateBox.width / 2 + 0.9, plateBox.width / 2 - 0.9].forEach((dx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, plateBox.depth), mats.rail);
    rail.position.set(plateBox.centerX + dx, 0.48, plateBox.centerZ);
    group.add(rail);
  });

  // Left (B/B2) and Right (A1/A2) rows of hot-rolled metallic steel plate stacks on wooden dunnage blocks!
  for (let i = 0; i < 9; i++) {
    const zPos = plateBox.centerZ - plateBox.depth / 2 + 8 + i * 11.5;

    [-7.4, 7.4].forEach((sideX, sideIdx) => {
      // Wooden dunnage sleeper beams underneath steel plates
      [-3.0, 0, 3.0].forEach((dz) => {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 0.38), mats.timberWood);
        sleeper.position.set(plateBox.centerX + sideX, 0.52, zPos + dz);
        group.add(sleeper);
      });

      // Multi-layered hot-rolled metallic steel plate stack (realistic metallic sheen!)
      const layers = 3 + ((i + sideIdx) % 3);
      for (let l = 0; l < layers; l++) {
        const pw = 6.8 - l * 0.25;
        const pd = 8.4 - l * 0.2;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.38, pd), mats.steelPlate);
        plate.position.set(plateBox.centerX + sideX, 0.85 + l * 0.42, zPos);
        plate.castShadow = true;
        plate.receiveShadow = true;
        group.add(plate);
      }
    });
  }

  // Two orange 30T gantry cranes straddling Bãi thép tấm with yellow-black hazard end-carriages
  [-26, 20].forEach((zOff) => {
    const miniCrane = createMiniGantryCrane(plateBox.width - 1.8, 13.5, mats);
    miniCrane.position.set(plateBox.centerX, 0.38, plateBox.centerZ + zOff);
    group.add(miniCrane);
  });

  // Interactive clickable Hitbox + Hover Highlight frame for Bãi thép tấm -> opens Read-Only Steel 3D!
  const steelYardHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(plateBox.width + 4, 16, plateBox.depth + 4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  steelYardHitbox.position.set(plateBox.centerX, 8, plateBox.centerZ);
  steelYardHitbox.userData = { zone: 'STEEL_YARD' };
  group.add(steelYardHitbox);

  const steelYardHighlight = new THREE.Mesh(
    new THREE.PlaneGeometry(plateBox.width + 3, plateBox.depth + 3),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  steelYardHighlight.rotation.x = -Math.PI / 2;
  steelYardHighlight.position.set(plateBox.centerX, 0.52, plateBox.centerZ);
  steelYardHighlight.visible = false;
  group.add(steelYardHighlight);

  // =========================================================================
  // ÂU TÀU SÀ LAN (AX43 -> BN45 | 85m x 15m | trực tiếp trên lưới 150x150)
  // Recessed concrete-walled barge dock & slipway entrance connecting Khu đóng tàu to the river
  // =========================================================================
  const bargeBasinBox = rangeToWorldBox('AX43', 'BN45');
  const basinGroup = new THREE.Group();
  basinGroup.position.set(bargeBasinBox.centerX, 0, bargeBasinBox.centerZ);

  // Shimmering river water inside the barge basin (connects seamlessly to mainRiver & slipWater)
  const basinWater = new THREE.Mesh(
    new THREE.PlaneGeometry(bargeBasinBox.width - 2.4, bargeBasinBox.depth + 2.0),
    mats.water
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.y = 0.44;
  basinWater.receiveShadow = true;
  basinGroup.add(basinWater);

  // Weathered concrete side quay walls framing the East & West sides of the barge basin
  const quayWallGeo = new THREE.BoxGeometry(2.2, 1.4, bargeBasinBox.depth + 1.0);
  [-bargeBasinBox.width / 2 + 1.1, bargeBasinBox.width / 2 - 1.1].forEach((wx) => {
    const wall = new THREE.Mesh(quayWallGeo, mats.concreteDark);
    wall.position.set(wx, 0.7, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    basinGroup.add(wall);

    // Yellow mooring bollards & dark rubber fenders along the basin walls
    [-4.5, 0, 4.5].forEach((bz) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.85, 10), mats.yellow);
      bollard.position.set(wx, 1.8, bz);
      bollard.castShadow = true;
      basinGroup.add(bollard);

      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 1.8), mats.darkSteel);
      fender.position.set(wx + (wx < 0 ? 1.2 : -1.2), 0.75, bz);
      basinGroup.add(fender);
    });
  });

  group.add(basinGroup);

  return { group, animatedTrolleys, waterRippleTex, mooredShip, steelYardHitbox, steelYardHighlight };
}
