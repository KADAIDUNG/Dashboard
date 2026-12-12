import * as THREE from 'three';
import { createWeatheredSteelPBR } from './textures.js';

function createHullNameTexture(name = 'DDC STAR') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 96);
  ctx.fillStyle = '#f2f0ea';
  ctx.font = '800 44px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 256, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createCabinWindowsTexture(rows = 3, cols = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e0e1dc';
  ctx.fillRect(0, 0, 512, 256);

  const rh = 256 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 10;
      const wy = r * rh + rh * 0.28;
      const ww = cw - 20;
      const wh = rh * 0.42;

      ctx.fillStyle = '#1d2b38';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Subtle warm interior light on some cabins
      const lit = (r + c) % 3 === 0;
      ctx.fillStyle = lit ? '#6e7e85' : '#25394a';
      ctx.fillRect(wx, wy, ww, wh);
      if (lit) {
        ctx.fillStyle = 'rgba(255, 220, 150, 0.28)';
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
    // Subtle deck shadow line
    ctx.fillStyle = 'rgba(40, 46, 52, 0.16)';
    ctx.fillRect(0, (r + 1) * rh - 4, 512, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Helper: Build a detailed shipboard heavy-lift deck crane
 */
function createDeckCrane(mats, jibAngle = 0.42, yaw = 0.35) {
  const crane = new THREE.Group();

  // Cylindrical pedestal tower
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 10.5, 14), mats.hullRed);
  ped.position.y = 5.25;
  ped.castShadow = true;
  crane.add(ped);

  // Slewing turret housing
  const turret = new THREE.Group();
  turret.position.y = 10.5;
  turret.rotation.y = yaw;

  const house = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.6, 3.2), mats.white);
  house.position.y = 1.8;
  house.castShadow = true;
  turret.add(house);

  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 3.3), mats.bridgeGlass);
  cabWin.position.set(-0.7, 2.2, 0);
  turret.add(cabWin);

  // Angled heavy box jib boom
  const jibLen = 28;
  const jib = new THREE.Mesh(new THREE.BoxGeometry(jibLen, 1.35, 1.15), mats.white);
  jib.position.set(-Math.cos(jibAngle) * (jibLen / 2), 2.4 + Math.sin(jibAngle) * (jibLen / 2), 0);
  jib.rotation.z = -jibAngle;
  jib.castShadow = true;
  turret.add(jib);

  // Jib tip sheave & wire cables
  const tipX = -Math.cos(jibAngle) * jibLen;
  const tipY = 2.4 + Math.sin(jibAngle) * jibLen;
  const luffWire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, Math.hypot(tipX, tipY - 5.2), 6),
    mats.darkSteel
  );
  luffWire.position.set(tipX / 2, (tipY + 5.2) / 2, 0);
  luffWire.rotation.z = Math.atan2(tipX, tipY - 5.2);
  turret.add(luffWire);

  // Hanging hoist cable + hook
  const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 12, 6), mats.darkSteel);
  hoistCable.position.set(tipX, tipY - 6, 0);
  turret.add(hoistCable);

  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.8), mats.lifeboatOrange);
  hook.position.set(tipX, tipY - 12.2, 0);
  turret.add(hook);

  crane.add(turret);
  return crane;
}

/**
 * Create a cinematic, hyper-detailed Heavy-Lift Red Cargo Ship (exact match to aerial photo!)
 * Oriented along X: Bow pointing West (-X), Stern superstructure on East (+X).
 */
export function createCinematicCargoShip() {
  const ship = new THREE.Group();

  const redPBR = createWeatheredSteelPBR(0x9b2f26, { rustAmount: 0.42, grime: 0.38, repeatX: 6, repeatY: 2 });
  const bootPBR = createWeatheredSteelPBR(0x521c19, { rustAmount: 0.55, grime: 0.45, repeatX: 6, repeatY: 1 });
  const cabinWinTex = createCabinWindowsTexture(3, 8);
  const nameTex = createHullNameTexture('DDC STAR');

  const mats = {
    hullRed: new THREE.MeshStandardMaterial({
      map: redPBR.map,
      bumpMap: redPBR.bumpMap,
      bumpScale: 0.18,
      roughnessMap: redPBR.roughnessMap,
      roughness: 0.58,
      metalness: 0.28,
    }),
    bootTop: new THREE.MeshStandardMaterial({
      map: bootPBR.map,
      roughness: 0.72,
      metalness: 0.2,
    }),
    deckGreen: new THREE.MeshStandardMaterial({
      color: 0x31463c,
      roughness: 0.76,
      metalness: 0.22,
    }),
    coamingDark: new THREE.MeshStandardMaterial({
      color: 0x3b444b,
      roughness: 0.65,
      metalness: 0.42,
    }),
    white: new THREE.MeshStandardMaterial({
      color: 0xe2e3de,
      roughness: 0.48,
      metalness: 0.12,
    }),
    cabinWalls: new THREE.MeshStandardMaterial({
      map: cabinWinTex,
      roughness: 0.5,
      metalness: 0.12,
    }),
    bridgeGlass: new THREE.MeshStandardMaterial({
      color: 0x162736,
      roughness: 0.08,
      metalness: 0.88,
      envMapIntensity: 1.5,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x262d34,
      roughness: 0.55,
      metalness: 0.65,
    }),
    lifeboatOrange: new THREE.MeshStandardMaterial({
      color: 0xd9581e,
      roughness: 0.42,
      metalness: 0.18,
    }),
    navRed: new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2211, emissiveIntensity: 0.8 }),
    navGreen: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.8 }),
    foam: new THREE.MeshStandardMaterial({
      color: 0xdce4df,
      transparent: true,
      opacity: 0.34,
      roughness: 0.9,
      depthWrite: false,
    }),
  };

  const len = 148;
  const w = 24;
  const lowerH = 3.6;
  const upperH = 9.2;
  const deckY = lowerH + upperH; // 12.8m above waterline

  // Helper to create sleek ship hull cross-section shape
  function makeHullShape(scaleW = 1, bowFactor = 1) {
    const hw = (w / 2) * scaleW;
    const s = new THREE.Shape();
    s.moveTo(len * 0.48, -hw * 0.72);       // Tapered transom stern
    s.lineTo(len * 0.5, -hw * 0.55);
    s.lineTo(len * 0.5, hw * 0.55);
    s.lineTo(len * 0.48, hw * 0.72);
    s.lineTo(len * 0.36, hw);               // Stern shoulder
    s.lineTo(-len * 0.28, hw);              // Parallel midbody
    s.quadraticCurveTo(-len * 0.42, hw * 0.65, -len * 0.5 * bowFactor, 0); // Curved maritime bow!
    s.quadraticCurveTo(-len * 0.42, -hw * 0.65, -len * 0.28, -hw);
    s.lineTo(len * 0.36, -hw);
    s.closePath();
    return s;
  }

  // 1. Waterline anti-fouling lower boot-top hull
  const bootGeo = new THREE.ExtrudeGeometry(makeHullShape(0.97, 0.98), { depth: lowerH, bevelEnabled: false });
  const bootMesh = new THREE.Mesh(bootGeo, mats.bootTop);
  bootMesh.rotation.x = Math.PI / 2;
  bootMesh.position.y = lowerH;
  bootMesh.castShadow = true;
  bootMesh.receiveShadow = true;
  ship.add(bootMesh);

  // Subtle waterline foam collar around hull
  const foamGeo = new THREE.ExtrudeGeometry(makeHullShape(1.04, 1.02), { depth: 0.12, bevelEnabled: false });
  const foamMesh = new THREE.Mesh(foamGeo, mats.foam);
  foamMesh.rotation.x = Math.PI / 2;
  foamMesh.position.y = 0.22;
  ship.add(foamMesh);

  // 2. Main crimson-red freeboard hull
  const mainHullGeo = new THREE.ExtrudeGeometry(makeHullShape(1.0, 1.0), { depth: upperH, bevelEnabled: false });
  const mainHull = new THREE.Mesh(mainHullGeo, mats.hullRed);
  mainHull.rotation.x = Math.PI / 2;
  mainHull.position.y = deckY;
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  ship.add(mainHull);

  // Crisp white gunwale sheer-line rim along both sides
  [-w / 2 - 0.08, w / 2 + 0.08].forEach((zPos) => {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(len * 0.66, 0.55, 0.35), mats.white);
    rim.position.set(len * 0.04, deckY + 0.3, zPos);
    ship.add(rim);
  });

  // Ship Name painted near the bow on both port & starboard sides
  const nameMat = new THREE.MeshBasicMaterial({ map: nameTex, transparent: true });
  [-w / 2 - 0.14, w / 2 + 0.14].forEach((zPos, idx) => {
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), nameMat);
    nm.position.set(-len * 0.24, deckY - 2.2, zPos);
    if (idx === 0) nm.rotation.y = Math.PI;
    ship.add(nm);
  });

  // 3. Raised Forecastle Bow Deck (-X) with Anchor Winches, Anchors & Foremast
  const fcastleShape = new THREE.Shape();
  fcastleShape.moveTo(-len * 0.28, w / 2);
  fcastleShape.quadraticCurveTo(-len * 0.42, w * 0.32, -len * 0.505, 0);
  fcastleShape.quadraticCurveTo(-len * 0.42, -w * 0.32, -len * 0.28, -w / 2);
  fcastleShape.closePath();

  const fcastle = new THREE.Mesh(
    new THREE.ExtrudeGeometry(fcastleShape, { depth: 3.4, bevelEnabled: false }),
    mats.hullRed
  );
  fcastle.rotation.x = Math.PI / 2;
  fcastle.position.y = deckY + 3.4;
  fcastle.castShadow = true;
  ship.add(fcastle);

  const fcastleDeck = new THREE.Mesh(
    new THREE.ExtrudeGeometry(fcastleShape, { depth: 0.25, bevelEnabled: false }),
    mats.deckGreen
  );
  fcastleDeck.rotation.x = Math.PI / 2;
  fcastleDeck.position.y = deckY + 3.65;
  ship.add(fcastleDeck);

  // Anchor windlasses & bow mast
  [-4.2, 4.2].forEach((az) => {
    const winch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 2.4), mats.darkSteel);
    winch.position.set(-len * 0.36, deckY + 4.4, az);
    ship.add(winch);

    // Anchor hanging in hawsepipe pocket
    const anchor = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.7), mats.darkSteel);
    anchor.position.set(-len * 0.4, deckY + 0.6, az > 0 ? w * 0.36 : -w * 0.36);
    ship.add(anchor);
  });

  const foreMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 11, 8), mats.white);
  foreMast.position.set(-len * 0.46, deckY + 9.0, 0);
  ship.add(foreMast);

  // 4. Main Dark-Green Cargo Deck & Raised Cargo Hold Coaming Walls + Steel Cargo
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(len * 0.68, 0.35, w * 0.94), mats.deckGreen);
  mainDeck.position.set(len * 0.05, deckY + 0.15, 0);
  mainDeck.receiveShadow = true;
  ship.add(mainDeck);

  // Cargo hold coaming box
  const holdLen = 78;
  const holdW = 17.5;
  const coamingH = 2.8;
  const holdX = -5;

  // Coaming perimeter walls
  [-holdW / 2, holdW / 2].forEach((cz) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(holdLen, coamingH, 0.8), mats.coamingDark);
    wall.position.set(holdX, deckY + coamingH / 2, cz);
    wall.castShadow = true;
    ship.add(wall);
  });
  [-holdLen / 2, holdLen / 2].forEach((cx) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, coamingH, holdW), mats.coamingDark);
    wall.position.set(holdX + cx, deckY + coamingH / 2, 0);
    wall.castShadow = true;
    ship.add(wall);
  });

  // Recessed dark cargo hold interior with stacked steel pipe/girder cargo inside
  const holdFloor = new THREE.Mesh(new THREE.BoxGeometry(holdLen - 1.2, 0.4, holdW - 1.2), mats.deckGreen);
  holdFloor.position.set(holdX, deckY + 0.6, 0);
  ship.add(holdFloor);

  for (let i = 0; i < 6; i++) {
    const cx = holdX - 30 + i * 12;
    const beamCargo = new THREE.Mesh(new THREE.BoxGeometry(9.5, 2.2, holdW - 3.5), mats.coamingDark);
    beamCargo.position.set(cx, deckY + 1.8, 0);
    beamCargo.castShadow = true;
    ship.add(beamCargo);
  }

  // 5. Twin Shipboard Heavy-Lift Deck Cranes (Port side, facing quay!)
  const deckCrane1 = createDeckCrane(mats, 0.48, 0.25);
  deckCrane1.position.set(-28, deckY, w / 2 - 2.2);
  ship.add(deckCrane1);

  const deckCrane2 = createDeckCrane(mats, 0.36, -0.3);
  deckCrane2.position.set(18, deckY, w / 2 - 2.2);
  ship.add(deckCrane2);

  // 6. Multi-Tier Cinematic White Stern Superstructure (5 decks + bridge wings + radar mast + funnel + lifeboats)
  const supX = len * 0.36;
  const sup = new THREE.Group();
  sup.position.set(supX, deckY, 0);

  // Tier 1 & 2 Accommodation block (3 cabin decks)
  const tier1 = new THREE.Mesh(
    new THREE.BoxGeometry(24, 9.5, w * 0.84),
    [mats.cabinWalls, mats.cabinWalls, mats.deckGreen, mats.white, mats.cabinWalls, mats.cabinWalls]
  );
  tier1.position.set(0, 4.75, 0);
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  sup.add(tier1);

  // Tier 3 Officer deck
  const tier2 = new THREE.Mesh(
    new THREE.BoxGeometry(17.5, 5.8, w * 0.72),
    [mats.cabinWalls, mats.cabinWalls, mats.white, mats.white, mats.cabinWalls, mats.cabinWalls]
  );
  tier2.position.set(2.2, 12.4, 0);
  tier2.castShadow = true;
  sup.add(tier2);

  // Tier 4 Panoramic Navigation Bridge with Cantilevered Port & Starboard Bridge Wings!
  const bridgeBody = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.2, w * 0.62), mats.white);
  bridgeBody.position.set(1.5, 17.4, 0);
  bridgeBody.castShadow = true;
  sup.add(bridgeBody);

  // Bridge wings extending full beam width
  const bridgeWings = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.5, w * 1.06), mats.white);
  bridgeWings.position.set(-1.6, 16.3, 0);
  bridgeWings.castShadow = true;
  sup.add(bridgeWings);

  // Wrap-around dark-tinted navigation bridge windows
  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.75, w * 0.64), mats.bridgeGlass);
  bridgeWin.position.set(1.5, 17.8, 0);
  sup.add(bridgeWin);

  // Navigation port (red) & starboard (green) wing lights
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), mats.navRed);
  portLight.position.set(-1.6, 17.4, w * 0.53);
  sup.add(portLight);

  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), mats.navGreen);
  stbdLight.position.set(-1.6, 17.4, -w * 0.53);
  sup.add(stbdLight);

  // Compass deck radar mast, cross-yard & white satellite radomes
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 11.5, 10), mats.white);
  radarMast.position.set(1.8, 25.0, 0);
  radarMast.castShadow = true;
  sup.add(radarMast);

  const yardArm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.35, 9.5), mats.white);
  yardArm.position.set(1.8, 27.5, 0);
  sup.add(yardArm);

  // Radar scanner bar
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 4.8), mats.white);
  radarBar.position.set(1.8, 30.8, 0);
  sup.add(radarBar);

  // White satellite communication radome domes
  [-3.8, 3.8].forEach((rz) => {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), mats.white);
    dome.position.set(3.4, 20.6, rz);
    sup.add(dome);
  });

  // Sculpted Red & Black Funnel Chimney behind the bridge
  const funnelBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 8.8, 5.4), mats.hullRed);
  funnelBase.position.set(9.8, 19.2, 0);
  funnelBase.rotation.z = -0.14;
  funnelBase.castShadow = true;
  sup.add(funnelBase);

  const funnelCap = new THREE.Mesh(new THREE.BoxGeometry(7.3, 2.2, 5.5), mats.darkSteel);
  funnelCap.position.set(10.5, 24.4, 0);
  funnelCap.rotation.z = -0.14;
  sup.add(funnelCap);

  // Twin Orange Lifeboats on davits (port & starboard)
  [-w * 0.44, w * 0.44].forEach((lz) => {
    const boat = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 4.6, 6, 10), mats.lifeboatOrange);
    boat.rotation.z = Math.PI / 2;
    boat.position.set(3.5, 9.8, lz);
    boat.castShadow = true;
    sup.add(boat);
  });

  ship.add(sup);

  return ship;
}

/**
 * Detailed Rust-Oxide Primer Ship/Barge Hull under construction in Khu đóng tàu
 */
export function createDetailedSlipwayHull(mats) {
  const hull = new THREE.Group();

  const w = 34;
  const len = 78;
  const h = 11.5;

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -len / 2);
  shape.lineTo(w / 2, -len / 2);
  shape.lineTo(w / 2, len * 0.22);
  shape.lineTo(w * 0.24, len * 0.44);
  shape.lineTo(0, len / 2);
  shape.lineTo(-w * 0.24, len * 0.44);
  shape.lineTo(-w / 2, len * 0.22);
  shape.closePath();

  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }),
    mats.rustPrimer
  );
  body.rotation.x = Math.PI / 2;
  body.position.y = h;
  body.castShadow = true;
  body.receiveShadow = true;
  hull.add(body);

  // Recessed hatch coamings & internal steel deck stiffening frames
  [-20, -4, 12].forEach((zPos) => {
    const coam = new THREE.Mesh(new THREE.BoxGeometry(18, 1.4, 10.5), mats.rustDark);
    coam.position.set(0, h + 0.7, zPos);
    coam.castShadow = true;
    hull.add(coam);

    const innerDark = new THREE.Mesh(new THREE.BoxGeometry(16, 1.5, 8.8), mats.darkSteel);
    innerDark.position.set(0, h + 0.72, zPos);
    hull.add(innerDark);
  });

  // Perimeter bulwark & temporary yellow shipyard safety handrail
  [-w / 2 + 0.4, w / 2 - 0.4].forEach((xPos) => {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, len * 0.72), mats.rustDark);
    rim.position.set(xPos, h + 0.62, -len * 0.14);
    hull.add(rim);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, len * 0.7), mats.yellow);
    rail.position.set(xPos, h + 1.6, -len * 0.14);
    hull.add(rail);
  });

  // On-deck welding tool containers & portable gantry frame
  const toolBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 6.5), mats.blue);
  toolBox.position.set(-10, h + 1.4, -26);
  toolBox.castShadow = true;
  hull.add(toolBox);

  return hull;
}
