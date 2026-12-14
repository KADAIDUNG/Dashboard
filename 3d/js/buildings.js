import * as THREE from 'three';
import { rangeToWorldBox, CLUSTER_OFFSET } from './gridBase.js';
import {
  createCladdingTexture,
  createFactoryWindowWallTexture,
  createWhiteRoofPBR,
  createWeatheredSteelPBR,
  createOfficeCurtainWallTexture,
  createYellowOfficeWallTexture,
  createShutterDoorTexture,
  createHazardStripeTexture,
  createSignTexture,
} from './textures.js';

const DDC_RED = 0xb83c28;
const SLATE_GREY = 0x5d6772;
const DARK_SLATE = 0x333c46;

/**
 * Helper: Build a detailed 3D industrial cyclone dust-collector & ductwork assembly for Bi Sơn halls
 */
function createCycloneFiltrationUnit(scale, materials) {
  const unit = new THREE.Group();

  // Main baghouse filter chamber
  const chamber = new THREE.Mesh(
    new THREE.BoxGeometry(4.8 * scale, 4.4 * scale, 6.4 * scale),
    materials.slateFrame
  );
  chamber.position.set(0, 2.2 * scale, 0);
  chamber.castShadow = true;
  unit.add(chamber);

  // Conical cyclone hopper attached on the side
  const cylTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5 * scale, 1.5 * scale, 3.2 * scale, 14),
    materials.ductSteel
  );
  cylTop.position.set(-3.4 * scale, 3.4 * scale, 0);
  cylTop.castShadow = true;
  unit.add(cylTop);

  const coneBot = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5 * scale, 0.35 * scale, 2.6 * scale, 14),
    materials.ductSteel
  );
  coneBot.position.set(-3.4 * scale, 0.5 * scale, 0);
  unit.add(coneBot);

  // Horizontal galvanized connecting duct pipe
  const hDuct = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65 * scale, 0.65 * scale, 3.4 * scale, 10),
    materials.ductSteel
  );
  hDuct.rotation.z = Math.PI / 2;
  hDuct.position.set(-1.8 * scale, 4.2 * scale, 0);
  unit.add(hDuct);

  // Tall flanged exhaust chimney stack
  const stack = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0 * scale, 1.2 * scale, 9.2 * scale, 14),
    materials.ductSteel
  );
  stack.position.set(0.8 * scale, 7.2 * scale, 0);
  stack.castShadow = true;
  unit.add(stack);

  // Flanged exhaust collar & rain cap
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12 * scale, 1.12 * scale, 0.9 * scale, 14),
    materials.redAccent
  );
  collar.position.set(0.8 * scale, 10.6 * scale, 0);
  unit.add(collar);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(1.45 * scale, 0.7 * scale, 14),
    materials.darkSlate
  );
  cap.position.set(0.8 * scale, 12.2 * scale, 0);
  unit.add(cap);

  // Yellow service handrail around filter roof
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(5.1 * scale, 0.9 * scale, 6.7 * scale),
    materials.safetyYellow
  );
  rail.position.set(0, 4.7 * scale, 0);
  rail.visible = false; // replaced by crisp edge rails below
  const rEdge1 = new THREE.Mesh(new THREE.BoxGeometry(5.0 * scale, 0.14, 0.14), materials.safetyYellow);
  rEdge1.position.set(0, 5.1 * scale, 3.2 * scale);
  unit.add(rEdge1);
  const rEdge2 = rEdge1.clone();
  rEdge2.position.z = -3.2 * scale;
  unit.add(rEdge2);

  return unit;
}

/**
 * Helper to construct a hyper-detailed realistic industrial steel fabrication hall:
 * - 3D exterior structural H-columns, rainwater downspouts, eave gutters
 * - 3D louvered red ridge monitor with pitched cap & support ribs
 * - Rooftop turbine ventilators & maintenance catwalks
 * - True 3D recessed North hangar bays with visible interior yellow bridge cranes & warm LED workshop lights
 * - Perimeter concrete apron curb for heavy grounded contact
 */
function createIndustrialHall({
  box,
  wallH,
  ridgeH,
  materials,
  hasRedRidgeMonitor = true,
  openNorthHangar = false,
  windowSide = 'both', // 'both' | 'west' | 'east' | 'none'
  doorCount = 3,
  signTitle = '',
}) {
  const hall = new THREE.Group();
  hall.position.set(box.centerX, 0, box.centerZ);

  const { width, depth } = box;
  const halfW = width / 2;
  const roofRise = ridgeH - wallH;
  const slopeLen = Math.hypot(halfW + 1.0, roofRise);
  const slopeAngle = Math.atan2(roofRise, halfW);

  // 1. Grounded concrete perimeter apron curb (eliminates floating box look!)
  const apronCurb = new THREE.Mesh(
    new THREE.BoxGeometry(width + 2.4, 0.45, depth + 2.4),
    materials.plinth
  );
  apronCurb.position.y = 0.225;
  apronCurb.receiveShadow = true;
  hall.add(apronCurb);

  // 2. Main Structural Wall Box
  const eastMat = windowSide === 'both' || windowSide === 'east' ? materials.windowWall : materials.whiteWall;
  const westMat = windowSide === 'both' || windowSide === 'west' ? materials.windowWall : materials.whiteWall;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, wallH, depth),
    [eastMat, westMat, materials.whiteRoof, materials.whiteWall, materials.whiteWall, materials.whiteWall]
  );
  body.position.y = wallH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  hall.add(body);

  // Lower concrete dado plinth wall
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.35, 3.2, depth + 0.35),
    materials.plinth
  );
  plinth.position.y = 1.6;
  plinth.receiveShadow = true;
  hall.add(plinth);

  // 3. Rhythmic 3D Exterior Structural Pilasters & Rainwater Downspouts along long walls (+X & -X)
  const baySpacing = 18;
  const numCols = Math.max(4, Math.floor(depth / baySpacing));
  const pilGeo = new THREE.BoxGeometry(0.65, wallH, 0.75);
  const pipeGeo = new THREE.CylinderGeometry(0.18, 0.18, wallH - 0.8, 8);

  [-halfW - 0.12, halfW + 0.12].forEach((xPos) => {
    for (let i = 0; i <= numCols; i++) {
      const zPos = (i / numCols - 0.5) * (depth - 4);
      const pil = new THREE.Mesh(pilGeo, materials.whiteTrim);
      pil.position.set(xPos, wallH / 2, zPos);
      pil.castShadow = true;
      hall.add(pil);

      // Rainwater downspout pipe beside every 2nd column
      if (i % 2 === 1) {
        const pipe = new THREE.Mesh(pipeGeo, materials.darkSlate);
        pipe.position.set(xPos + (xPos > 0 ? 0.32 : -0.32), (wallH - 0.8) / 2, zPos + 0.7);
        hall.add(pipe);
      }
    }

    // Protruding 3D metallic eave gutter box along full length
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, depth + 1.4), materials.slateFrame);
    gutter.position.set(xPos + (xPos > 0 ? 0.4 : -0.4), wallH - 0.1, 0);
    gutter.castShadow = true;
    hall.add(gutter);

    // Bold weathered terracotta-red fascia band below the gutter
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, depth + 1.0), materials.redAccent);
    fascia.position.set(xPos, wallH - 0.85, 0);
    fascia.castShadow = true;
    hall.add(fascia);
  });

  // 4. Crisp Weathered White Ribbed Metal Gable Roof Slopes
  const roofGeo = new THREE.BoxGeometry(slopeLen, 0.55, depth + 1.6);
  const leftSlope = new THREE.Mesh(roofGeo, materials.whiteRoof);
  leftSlope.position.set(-halfW / 2, wallH + roofRise / 2 + 0.22, 0);
  leftSlope.rotation.z = slopeAngle;
  leftSlope.castShadow = true;
  leftSlope.receiveShadow = true;
  hall.add(leftSlope);

  const rightSlope = new THREE.Mesh(roofGeo, materials.whiteRoof);
  rightSlope.position.set(halfW / 2, wallH + roofRise / 2 + 0.22, 0);
  rightSlope.rotation.z = -slopeAngle;
  rightSlope.castShadow = true;
  rightSlope.receiveShadow = true;
  hall.add(rightSlope);

  // 5. Realistic 3D Louvered Red Ridge Monitor + Rooftop Exhaust Ventilators
  if (hasRedRidgeMonitor) {
    const monW = Math.min(11.5, width * 0.11);
    const monH = 3.6;

    // Dark louver vent walls of the ridge monitor
    const monCore = new THREE.Mesh(
      new THREE.BoxGeometry(monW * 0.74, monH, depth * 0.94),
      materials.louverDark
    );
    monCore.position.set(0, ridgeH + monH * 0.42, 0);
    monCore.castShadow = true;
    hall.add(monCore);

    // Transverse steel monitor support frames along length
    const ribCount = Math.max(6, Math.floor(depth / 16));
    for (let i = 0; i <= ribCount; i++) {
      const rz = (i / ribCount - 0.5) * (depth * 0.93);
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(monW * 0.82, monH + 0.3, 0.45),
        materials.whiteTrim
      );
      rib.position.set(0, ridgeH + monH * 0.42, rz);
      hall.add(rib);
    }

    // Two-slope pitched red cap roof on top of the ridge monitor
    const capHalf = monW * 0.58;
    const capGeo = new THREE.BoxGeometry(capHalf, 0.42, depth * 0.97);
    const capL = new THREE.Mesh(capGeo, materials.redAccent);
    capL.position.set(-capHalf * 0.46, ridgeH + monH * 0.95, 0);
    capL.rotation.z = 0.18;
    capL.castShadow = true;
    hall.add(capL);

    const capR = new THREE.Mesh(capGeo, materials.redAccent);
    capR.position.set(capHalf * 0.46, ridgeH + monH * 0.95, 0);
    capR.rotation.z = -0.18;
    capR.castShadow = true;
    hall.add(capR);

    // Symmetrical rows of metallic rooftop exhaust fans / box vents on both roof slopes
    const ventRows = Math.max(4, Math.floor(depth / 28));
    for (let i = 0; i < ventRows; i++) {
      const vz = ((i + 0.5) / ventRows - 0.5) * (depth * 0.82);
      [-halfW * 0.52, halfW * 0.52].forEach((vx) => {
        const vy = wallH + roofRise * (1 - Math.abs(vx) / halfW) + 0.8;
        const vent = new THREE.Mesh(
          new THREE.CylinderGeometry(1.15, 1.35, 1.4, 10),
          materials.ductSteel
        );
        vent.position.set(vx, vy, vz);
        vent.castShadow = true;
        hall.add(vent);
      });
    }
  }

  // 6. Triangular Gable End Walls (+Z & -Z) + Red Verge Trim
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, roofRise);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.4, bevelEnabled: false });
  const southGable = new THREE.Mesh(gableGeo, materials.whiteWall);
  southGable.position.set(0, wallH, depth / 2 - 0.2);
  southGable.castShadow = true;
  hall.add(southGable);

  const northGable = new THREE.Mesh(gableGeo, materials.whiteWall);
  northGable.position.set(0, wallH, -depth / 2 - 0.2);
  northGable.castShadow = true;
  hall.add(northGable);

  const vergeGeo = new THREE.BoxGeometry(slopeLen + 0.3, 1.25, 0.9);
  [-depth / 2 - 0.2, depth / 2 + 0.2].forEach((zPos) => {
    const vL = new THREE.Mesh(vergeGeo, materials.redAccent);
    vL.position.set(-halfW / 2, wallH + roofRise / 2 + 0.28, zPos);
    vL.rotation.z = slopeAngle;
    hall.add(vL);

    const vR = new THREE.Mesh(vergeGeo, materials.redAccent);
    vR.position.set(halfW / 2, wallH + roofRise / 2 + 0.28, zPos);
    vR.rotation.z = -slopeAngle;
    hall.add(vR);
  });

  // 7. TRUE 3D RECESSED NORTH HANGAR BAYS with Interior Yellow Bridge Cranes & Warm High-Bay LED Lights!
  if (openNorthHangar) {
    const bayH = wallH * 0.48;
    const bayW = width * 0.88;
    const recessD = 4.2;

    // Deep dark recessed interior box
    const darkOpening = new THREE.Mesh(
      new THREE.BoxGeometry(bayW, bayH, 0.6),
      materials.hangarInterior
    );
    darkOpening.position.set(0, bayH / 2, -depth / 2 - 0.15);
    hall.add(darkOpening);

    // Protruding 3D concrete/steel portal canopy framing the hangar mouth
    const topApron = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.6, 1.5, recessD * 0.65),
      materials.redAccent
    );
    topApron.position.set(0, bayH + 0.85, -depth / 2 - recessD * 0.25);
    topApron.castShadow = true;
    hall.add(topApron);

    // Visible interior yellow overhead bridge crane beam right inside the hangar mouth!
    const innerCraneBeam = new THREE.Mesh(
      new THREE.BoxGeometry(bayW * 0.94, 1.6, 1.4),
      materials.safetyYellow
    );
    innerCraneBeam.position.set(0, bayH - 2.6, -depth / 2 - 0.55);
    hall.add(innerCraneBeam);

    // Warm-white glowing high-bay LED workshop fixtures under the hangar header
    const lightCount = Math.max(4, Math.floor(bayW / 18));
    for (let i = 0; i < lightCount; i++) {
      const lx = ((i + 0.5) / lightCount - 0.5) * (bayW * 0.88);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 1.0), materials.workshopLed);
      lamp.position.set(lx, bayH - 0.3, -depth / 2 - 0.7);
      hall.add(lamp);
    }

    // Heavy 3D structural steel portal columns dividing the open hangar bays
    const colSpaces = Math.max(3, Math.round(width / 35));
    for (let i = 0; i <= colSpaces; i++) {
      const cx = (i / colSpaces - 0.5) * bayW;
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.7, bayH + 1.2, 2.2), materials.whiteTrim);
      col.position.set(cx, bayH / 2, -depth / 2 - 0.7);
      col.castShadow = true;
      hall.add(col);
    }

    // Signature bright red wall accent panel on the East end of North facade (as in photo!)
    if (width >= 120) {
      const redBayPanel = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.21, wallH * 0.25, 0.7),
        materials.redAccent
      );
      redBayPanel.position.set(width * 0.34, bayH + wallH * 0.16, -depth / 2 - 0.24);
      hall.add(redBayPanel);
    }
  }

  // 8. Open Industrial Rolling Shutter Doors (rolled up to top ~16% revealing lit workshop interior!)
  if (doorCount > 0) {
    const doorW = Math.min(14, (width / (doorCount + 1)) * 0.65);
    const doorH = Math.min(16, wallH * 0.42);
    const rolledH = doorH * 0.16;
    for (let i = 0; i < doorCount; i++) {
      const xOff = ((i + 1) / (doorCount + 1) - 0.5) * width;
      [-depth / 2 - 0.2, depth / 2 + 0.2].forEach((zPos) => {
        const dir = zPos > 0 ? 1 : -1;
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(doorW + 1.4, doorH + 0.9, 0.8),
          materials.redAccent
        );
        frame.position.set(xOff, (doorH + 0.9) / 2, zPos);
        hall.add(frame);

        // Open recessed workshop interior (lit steel hall + overhead crane + floor safety lines)
        const opening = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, doorH, 0.86),
          materials.openBayInterior
        );
        opening.position.set(xOff, doorH / 2, zPos);
        hall.add(opening);

        // Rolled-up shutter coil tucked at top of doorway + yellow-black safety bottom bar
        const rolledShutter = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, rolledH, 0.94),
          materials.shutterDoor
        );
        rolledShutter.position.set(xOff, doorH - rolledH / 2, zPos + dir * 0.04);
        hall.add(rolledShutter);

        const bottomBar = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, 0.36, 0.98),
          materials.hazardStripe
        );
        bottomBar.position.set(xOff, doorH - rolledH - 0.14, zPos + dir * 0.06);
        hall.add(bottomBar);

        // Yellow-black safety bollards flanking every industrial door (from warehouse3d.js!)
        [-doorW / 2 - 1.2, doorW / 2 + 1.2].forEach((bx) => {
          const bol = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.28, 2.2, 10),
            materials.hazardStripe
          );
          bol.position.set(xOff + bx, 1.1, zPos + dir * 1.1);
          bol.castShadow = true;
          hall.add(bol);
        });

        // Protective metal rain hood above door
        const hood = new THREE.Mesh(new THREE.BoxGeometry(doorW + 2.0, 0.4, 2.2), materials.slateFrame);
        hood.position.set(xOff, doorH + 1.0, zPos + dir * 0.9);
        hood.castShadow = true;
        hall.add(hood);
      });
    }
  }

  // Facade branding signs removed per user request
  return hall;
}

/**
 * Build the complete user-specified industrial complex with realistic 3D architectural details
 */
export function buildCompanyArchitecture() {
  const group = new THREE.Group();

  const whiteRoofPBR = createWhiteRoofPBR(12, 18);
  const redSteelPBR = createWeatheredSteelPBR(DDC_RED, { rustAmount: 0.18, grime: 0.28, repeatX: 6, repeatY: 2 });

  const materials = {
    whiteWall: new THREE.MeshStandardMaterial({
      map: createCladdingTexture('#dfe2e4', 22, 3),
      roughness: 0.62,
      metalness: 0.1,
    }),
    windowWall: new THREE.MeshStandardMaterial({
      map: createFactoryWindowWallTexture(9),
      roughness: 0.52,
      metalness: 0.18,
    }),
    plinth: new THREE.MeshStandardMaterial({
      color: 0x9aa09f,
      roughness: 0.92,
      metalness: 0.02,
    }),
    whiteRoof: new THREE.MeshStandardMaterial({
      map: whiteRoofPBR.map,
      bumpMap: whiteRoofPBR.bumpMap,
      bumpScale: 0.35,
      roughness: 0.58,
      metalness: 0.12,
    }),
    hangarInterior: new THREE.MeshStandardMaterial({
      color: 0x161a1e,
      roughness: 0.98,
      metalness: 0.05,
    }),
    louverDark: new THREE.MeshStandardMaterial({
      color: 0x3b434b,
      roughness: 0.72,
      metalness: 0.35,
    }),
    workshopLed: new THREE.MeshStandardMaterial({
      color: 0xfff4d6,
      emissive: 0xffe4a0,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
    safetyYellow: new THREE.MeshStandardMaterial({
      color: 0xc99c28,
      roughness: 0.52,
      metalness: 0.24,
    }),
    redAccent: new THREE.MeshStandardMaterial({
      map: redSteelPBR.map,
      bumpMap: redSteelPBR.bumpMap,
      bumpScale: 0.18,
      roughnessMap: redSteelPBR.roughnessMap,
      roughness: 0.6,
      metalness: 0.22,
    }),
    whiteTrim: new THREE.MeshStandardMaterial({
      color: 0xdadcd8,
      roughness: 0.55,
      metalness: 0.14,
    }),
    doorDark: new THREE.MeshStandardMaterial({
      color: 0x38414a,
      roughness: 0.68,
      metalness: 0.3,
    }),
    shutterDoor: new THREE.MeshStandardMaterial({
      map: createShutterDoorTexture(),
      roughness: 0.42,
      metalness: 0.65,
    }),
    openBayInterior: new THREE.MeshStandardMaterial({
      map: (() => {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 512;
        const ctx = c.getContext('2d');
        // Deep shaded steel workshop ceiling & back walls
        const bg = ctx.createLinearGradient(0, 0, 0, 512);
        bg.addColorStop(0, '#0f1722');
        bg.addColorStop(0.55, '#1b2634');
        bg.addColorStop(0.72, '#2d3744');
        bg.addColorStop(1, '#47525e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 512);

        // Perspective receding workshop floor + yellow safety aisle lines
        ctx.fillStyle = '#3b444f';
        ctx.beginPath();
        ctx.moveTo(0, 512);
        ctx.lineTo(118, 360);
        ctx.lineTo(394, 360);
        ctx.lineTo(512, 512);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(56, 512); ctx.lineTo(152, 364);
        ctx.moveTo(456, 512); ctx.lineTo(360, 364);
        ctx.stroke();

        // Receding steel H-beam columns on left & right walls
        ctx.fillStyle = '#141d28';
        [36, 86, 126].forEach((cx, idx) => {
          const w = 16 - idx * 3;
          ctx.fillRect(cx, 70 + idx * 32, w, 390 - idx * 52);
          ctx.fillRect(512 - cx - w, 70 + idx * 32, w, 390 - idx * 52);
        });

        // Overhead yellow bridge crane girder inside the open workshop!
        ctx.fillStyle = '#d97706';
        ctx.fillRect(72, 138, 368, 26);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(72, 158, 368, 8);

        // Warm glowing high-bay industrial LED lights along the ceiling
        [
          [165, 96, 16], [347, 96, 16],
          [192, 198, 12], [320, 198, 12],
          [214, 274, 9], [298, 274, 9],
        ].forEach(([lx, ly, r]) => {
          const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, r * 2.8);
          g.addColorStop(0, 'rgba(255, 247, 214, 0.95)');
          g.addColorStop(0.35, 'rgba(253, 224, 150, 0.42)');
          g.addColorStop(1, 'rgba(253, 224, 150, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(lx, ly, r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        });

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      })(),
      roughness: 0.85,
      metalness: 0.08,
      emissive: 0x2a2418,
      emissiveIntensity: 0.35,
    }),
    hazardStripe: new THREE.MeshStandardMaterial({
      map: createHazardStripeTexture(),
      roughness: 0.52,
      metalness: 0.12,
    }),
    slateFrame: new THREE.MeshStandardMaterial({
      color: SLATE_GREY,
      roughness: 0.52,
      metalness: 0.32,
    }),
    darkSlate: new THREE.MeshStandardMaterial({
      color: DARK_SLATE,
      roughness: 0.48,
      metalness: 0.45,
    }),
    officeGlass: new THREE.MeshStandardMaterial({
      map: createOfficeCurtainWallTexture(7, 12),
      roughness: 0.12,
      metalness: 0.78,
      envMapIntensity: 1.25,
    }),
    yellowOfficeWall: new THREE.MeshStandardMaterial({
      color: 0xffcc00,
      roughness: 0.68,
      metalness: 0.04,
    }),
    ductSteel: new THREE.MeshStandardMaterial({
      color: 0x89929a,
      roughness: 0.46,
      metalness: 0.58,
    }),
  };

  // =========================================================================
  // KHU 3: XƯỞNG CHÍNH (AE21 -> BH60 | 150m x 200m | Cao 50m)
  // =========================================================================
  const mainBox = rangeToWorldBox('AE21', 'BH60', CLUSTER_OFFSET);
  const mainHall = createIndustrialHall({
    box: mainBox,
    wallH: 41.5,
    ridgeH: 50.0,
    materials,
    hasRedRidgeMonitor: true,
    openNorthHangar: true,
    windowSide: 'both',
    doorCount: 0,
    signTitle: 'XƯỞNG CHÍNH',
  });

  // 1 giant main factory door centered exactly in the gap (AO60 -> AU60) between the 2 office wings
  const gapBox = rangeToWorldBox('AO60', 'AU60', CLUSTER_OFFSET);
  const mainDoorOffsetX = gapBox.centerX - mainBox.centerX;
  const mainDoorW = 24;
  const mainDoorH = 20;

  const mainDoorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(mainDoorW + 2.0, mainDoorH + 1.4, 1.1),
    materials.redAccent
  );
  mainDoorFrame.position.set(mainDoorOffsetX, (mainDoorH + 1.4) / 2, mainBox.depth / 2 + 0.35);
  mainDoorFrame.castShadow = true;
  mainHall.add(mainDoorFrame);

  // Open giant South main workshop doorway (lit interior + rolled-up shutter at top ~16%)
  const mainDoorOpening = new THREE.Mesh(
    new THREE.BoxGeometry(mainDoorW, mainDoorH, 1.16),
    materials.openBayInterior
  );
  mainDoorOpening.position.set(mainDoorOffsetX, mainDoorH / 2, mainBox.depth / 2 + 0.37);
  mainHall.add(mainDoorOpening);

  const mainRolledH = mainDoorH * 0.16;
  const mainDoorShutter = new THREE.Mesh(
    new THREE.BoxGeometry(mainDoorW, mainRolledH, 1.24),
    materials.shutterDoor
  );
  mainDoorShutter.position.set(mainDoorOffsetX, mainDoorH - mainRolledH / 2, mainBox.depth / 2 + 0.42);
  mainHall.add(mainDoorShutter);

  const mainDoorBar = new THREE.Mesh(
    new THREE.BoxGeometry(mainDoorW, 0.48, 1.28),
    materials.hazardStripe
  );
  mainDoorBar.position.set(mainDoorOffsetX, mainDoorH - mainRolledH - 0.2, mainBox.depth / 2 + 0.44);
  mainHall.add(mainDoorBar);

  // Pair of hazard bollards guarding the giant South door of Xưởng Chính
  [-mainDoorW / 2 - 1.5, mainDoorW / 2 + 1.5].forEach((bx) => {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.6, 10), materials.hazardStripe);
    bol.position.set(mainDoorOffsetX + bx, 1.3, mainBox.depth / 2 + 1.6);
    bol.castShadow = true;
    mainHall.add(bol);
  });

  // Protective cantilevered steel rain canopy above the giant South door
  const doorCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(mainDoorW + 3.6, 0.7, 4.2),
    materials.darkSlate
  );
  doorCanopy.position.set(mainDoorOffsetX, mainDoorH + 1.5, mainBox.depth / 2 + 2.1);
  doorCanopy.castShadow = true;
  mainHall.add(doorCanopy);

  group.add(mainHall);

  // =========================================================================
  // KHU 4: XƯỞNG PHỤ (K28 -> AD59 | 100m x 160m | Cao 40m | 0 cửa)
  // =========================================================================
  const auxBox = rangeToWorldBox('K28', 'AD59', CLUSTER_OFFSET);
  const auxHall = createIndustrialHall({
    box: auxBox,
    wallH: 33.5,
    ridgeH: 40.0,
    materials,
    hasRedRidgeMonitor: true,
    openNorthHangar: true,
    windowSide: 'west',
    doorCount: 0,
    signTitle: 'XƯỞNG PHỤ',
  });
  group.add(auxHall);

  // =========================================================================
  // KHU 2: TÒA NHÀ BI SƠN (BI26 -> BN56 | 30m x 155m | Cao 40m)
  // =========================================================================
  const paintBox = rangeToWorldBox('BI26', 'BN56', CLUSTER_OFFSET);
  const paintHall = createIndustrialHall({
    box: paintBox,
    wallH: 35.5,
    ridgeH: 40.0,
    materials,
    hasRedRidgeMonitor: false,
    openNorthHangar: false,
    windowSide: 'none',
    doorCount: 2,
    signTitle: 'TÒA NHÀ BI SƠN',
  });

  // 5 Detailed 3D Cyclone Dust-Collector & Paint-Booth Filtration Towers along roof
  for (let i = 0; i < 5; i++) {
    const zOff = ((i + 0.5) / 5 - 0.5) * (paintBox.depth * 0.78);
    const cyc = createCycloneFiltrationUnit(1.05, materials);
    cyc.position.set(5.5, 36.2, zOff);
    paintHall.add(cyc);
  }
  group.add(paintHall);

  // =========================================================================
  // KHU 1: TÒA NHÀ VĂN PHÒNG CHÍNH (BO36 -> BS51 | 25m x 80m | Cao 30m)
  // =========================================================================
  const officeBox = rangeToWorldBox('BO36', 'BS51', CLUSTER_OFFSET);
  const office = new THREE.Group();
  office.position.set(officeBox.centerX, 0, officeBox.centerZ);

  const oW = officeBox.width;
  const oD = officeBox.depth;
  const oH = 28.2;

  // Ground sidewalk apron around the corporate HQ
  const oApron = new THREE.Mesh(new THREE.BoxGeometry(oW + 4, 0.4, oD + 4), materials.plinth);
  oApron.position.y = 0.2;
  oApron.receiveShadow = true;
  office.add(oApron);

  const glassVolume = new THREE.Mesh(
    new THREE.BoxGeometry(oW - 1.2, oH, oD - 1.2),
    materials.officeGlass
  );
  glassVolume.position.y = oH / 2;
  glassVolume.castShadow = true;
  glassVolume.receiveShadow = true;
  office.add(glassVolume);

  const pierGeo = new THREE.BoxGeometry(2.4, oH + 0.6, 2.4);
  [
    [-oW / 2 + 1.0, -oD / 2 + 1.0],
    [oW / 2 - 1.0, -oD / 2 + 1.0],
    [-oW / 2 + 1.0, oD / 2 - 1.0],
    [oW / 2 - 1.0, oD / 2 - 1.0],
  ].forEach(([px, pz]) => {
    const pier = new THREE.Mesh(pierGeo, materials.slateFrame);
    pier.position.set(px, (oH + 0.6) / 2, pz);
    pier.castShadow = true;
    office.add(pier);
  });

  // Vertical sun-shading architectural fins along East facade
  for (let i = 1; i < 9; i++) {
    const zPos = (i / 9 - 0.5) * (oD - 6);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.2, oH, 0.55), materials.slateFrame);
    fin.position.set(oW / 2 - 0.25, oH / 2, zPos);
    fin.castShadow = true;
    office.add(fin);
  }

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(oW + 1.8, 1.5, oD + 1.8), materials.slateFrame);
  cornice.position.y = oH + 0.75;
  cornice.castShadow = true;
  office.add(cornice);

  const crownAccent = new THREE.Mesh(new THREE.BoxGeometry(oW + 2.0, 0.45, oD + 2.0), materials.redAccent);
  crownAccent.position.y = oH + 1.65;
  office.add(crownAccent);

  // Corporate East lobby canopy & glass entrance vestibule
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.7, 22), materials.darkSlate);
  canopy.position.set(oW / 2 + 3.1, 5.2, 0);
  canopy.castShadow = true;
  office.add(canopy);

  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.25, 22.2), materials.redAccent);
  canopyTrim.position.set(oW / 2 + 3.1, 5.65, 0);
  office.add(canopyTrim);

  [-9.2, 9.2].forEach((cz) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.2, 12), materials.slateFrame);
    col.position.set(oW / 2 + 5.6, 2.6, cz);
    col.castShadow = true;
    office.add(col);
  });

  // Rooftop mechanical penthouse + HVAC chiller units
  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(10, 2.8, 22), materials.darkSlate);
  penthouse.position.set(-2, oH + 2.8, 0);
  penthouse.castShadow = true;
  office.add(penthouse);

  [-22, 22].forEach((hz) => {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.0, 7.5), materials.ductSteel);
    hvac.position.set(0, oH + 2.5, hz);
    hvac.castShadow = true;
    office.add(hvac);
  });

  group.add(office);

  // =========================================================================
  // KHU MỚI 1: BI SƠN TỰ ĐỘNG (D28 -> J59 | 35m x 160m | Cao 20m)
  // =========================================================================
  const autoPaintBox = rangeToWorldBox('D28', 'J59', CLUSTER_OFFSET);
  const autoPaintHall = createIndustrialHall({
    box: autoPaintBox,
    wallH: 16.8,
    ridgeH: 20.0,
    materials,
    hasRedRidgeMonitor: false,
    openNorthHangar: false,
    windowSide: 'west',
    doorCount: 2,
    signTitle: 'BI SƠN TỰ ĐỘNG',
  });

  for (let i = 0; i < 4; i++) {
    const zOff = ((i + 0.5) / 4 - 0.5) * (autoPaintBox.depth * 0.76);
    const cyc = createCycloneFiltrationUnit(0.78, materials);
    cyc.position.set(-6.0, 17.4, zOff);
    cyc.rotation.y = Math.PI;
    autoPaintHall.add(cyc);
  }
  group.add(autoPaintHall);

  // =========================================================================
  // KHU MỚI 2 & 3: 2 DÃY VĂN PHÒNG MẶT NAM (#FFCC00)
  // =========================================================================
  group.add(
    createTwoStoryOfficeBlock({
      box: rangeToWorldBox('AV61', 'BH63', CLUSTER_OFFSET),
      height: 10.0,
      materials,
      signTitle: 'KHỐI VĂN PHÒNG',
      canopyCount: 1,
    })
  );

  group.add(
    createTwoStoryOfficeBlock({
      box: rangeToWorldBox('K60', 'AN63', CLUSTER_OFFSET),
      height: 10.0,
      materials,
      signTitle: 'KHỐI VĂN PHÒNG 2',
      canopyCount: 2,
    })
  );

  // =========================================================================
  // KHO VTP (VẬT TƯ PHỤ) — Gắn liền cuối phía Tây dãy văn phòng, ngay Cổng 1
  // Vị trí: D60 -> J63 + CLUSTER_OFFSET (AP103 -> AV106 | 35m x 20m | Cao 10m)
  // =========================================================================
  group.add(
    createVtpWarehouseBlock({
      box: rangeToWorldBox('D60', 'J63', CLUSTER_OFFSET),
      height: 10.0,
      materials,
    })
  );

  return group;
}

/**
 * Detailed Industrial VTP (Auxiliary Materials) Warehouse attached to West end of Office Wing, facing Cổng 1
 */
function createVtpWarehouseBlock({ box, height = 10.0, materials }) {
  const wh = new THREE.Group();
  wh.position.set(box.centerX, 0, box.centerZ);

  const { width, depth } = box;
  const wallH = height - 1.2;

  // 1. Concrete loading apron & plinth slab
  const apron = new THREE.Mesh(new THREE.BoxGeometry(width + 2.4, 0.36, depth + 4.0), materials.plinth);
  apron.position.set(0, 0.18, 0.9);
  apron.receiveShadow = true;
  wh.add(apron);

  // 2. Main enclosed ribbed-steel VTP warehouse hall
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.6, wallH, depth - 0.6),
    materials.cladding
  );
  body.position.y = wallH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  wh.add(body);

  // Amber-gold VTP corporate stripe band wrapping upper walls (matches Tab IV VTP color #d97706!)
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.18 });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, 0.95, depth - 0.3), amberMat);
  stripe.position.y = wallH - 0.85;
  wh.add(stripe);

  // Concrete lower bumper plinth wrapping walls
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(width - 0.25, 1.4, depth - 0.25), materials.plinth);
  baseTrim.position.y = 0.7;
  wh.add(baseTrim);

  // 3. Industrial red-accent pitched/mono-slope roof matching adjacent office wing roofline
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1.6, 0.75, depth + 1.8), materials.redAccent);
  roof.position.y = wallH + 0.42;
  roof.castShadow = true;
  roof.receiveShadow = true;
  wh.add(roof);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(width + 1.0, 0.35, depth + 1.2), materials.roof);
  roofCap.position.y = wallH + 0.88;
  wh.add(roofCap);

  // 4. Two wide OPEN VTP loading bay shutter doors facing South (+Z) directly toward Cổng 1
  const doorW = 8.4;
  const doorH = 5.4;
  const rolledH = doorH * 0.18;
  [-width * 0.23, width * 0.23].forEach((dx) => {
    const zFace = depth / 2 - 0.25;

    // Red steel door portal frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.0, doorH + 0.6, 0.65), materials.redAccent);
    frame.position.set(dx, (doorH + 0.6) / 2, zFace);
    wh.add(frame);

    // Open illuminated warehouse interior
    const opening = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.72), materials.openBayInterior);
    opening.position.set(dx, doorH / 2, zFace);
    wh.add(opening);

    // Rolled-up shutter tucked cleanly at top + hazard bottom bar
    const rolled = new THREE.Mesh(new THREE.BoxGeometry(doorW, rolledH, 0.8), materials.shutterDoor);
    rolled.position.set(dx, doorH - rolledH / 2, zFace + 0.04);
    wh.add(rolled);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.28, 0.84), materials.hazardStripe);
    bar.position.set(dx, doorH - rolledH - 0.12, zFace + 0.06);
    wh.add(bar);

    // Cantilevered steel rain canopy above each VTP loading door
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.8, 0.35, 2.4), materials.darkSlate);
    canopy.position.set(dx, doorH + 0.65, zFace + 1.15);
    canopy.castShadow = true;
    wh.add(canopy);

    // Safety bollards flanking the loading bay
    [-doorW / 2 - 0.8, doorW / 2 + 0.8].forEach((bx) => {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.5, 8), materials.hazardStripe);
      bol.position.set(dx + bx, 0.75, zFace + 1.0);
      bol.castShadow = true;
      wh.add(bol);
    });
  });

  // 5. Crisp Corporate Facade Signboard: "KHO VTP — VẬT TƯ PHỤ" facing South toward Cổng 1
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 192;
  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 1024, 16);
  ctx.fillRect(0, 176, 1024, 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KHO VTP', 512, 74);
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 36px "Segoe UI", Arial, sans-serif';
  ctx.fillText('VẬT TƯ PHỤ — ĐẠI DŨNG', 512, 138);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 16;

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(14.5, 2.6, 0.45),
    [
      materials.darkSlate, materials.darkSlate, materials.darkSlate, materials.darkSlate,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 }),
      materials.darkSlate,
    ]
  );
  signBoard.position.set(0, wallH + 1.85, depth / 2 + 0.35);
  signBoard.castShadow = true;
  wh.add(signBoard);

  // 6. Stacked supply pallets on the loading apron outside Kho VTP
  const palletWood = new THREE.MeshStandardMaterial({ color: 0xa17445, roughness: 0.85 });
  const crateBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
  const crateCarton = new THREE.MeshStandardMaterial({ color: 0xc29b6e, roughness: 0.78 });
  [
    { x: -width * 0.44, z: depth / 2 + 1.35, mat: crateCarton },
    { x: 0, z: depth / 2 + 1.35, mat: crateBlue },
    { x: width * 0.44, z: depth / 2 + 1.35, mat: crateCarton },
  ].forEach((p) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 1.5), palletWood);
    base.position.set(p.x, 0.48, p.z);
    wh.add(base);
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.35, 1.35), p.mat);
    boxMesh.position.set(p.x, 1.28, p.z);
    boxMesh.castShadow = true;
    wh.add(boxMesh);
  });

  return wh;
}

/**
 * 1-story #FFCC00 enclosed office on ground floor + open-air covered parking deck (no walls!) on Floor 2
 */
function createTwoStoryOfficeBlock({ box, height = 10, materials, signTitle, canopyCount = 1 }) {
  const blk = new THREE.Group();
  blk.position.set(box.centerX, 0, box.centerZ);

  const { width, depth } = box;
  const floor1H = 4.8;           // Enclosed 1-story #FFCC00 office
  const roofY = height - 0.7;    // Open-air parking roof height (~9.3m)
  const deckH = roofY - floor1H; // Clear height of upper open-air parking deck (~4.5m)

  // 1. Ground concrete sidewalk apron
  const walk = new THREE.Mesh(new THREE.BoxGeometry(width + 2.4, 0.35, depth + 3.0), materials.plinth);
  walk.position.set(0, 0.175, 0.5);
  walk.receiveShadow = true;
  blk.add(walk);

  // 2. FLOOR 1: Enclosed 1-story #FFCC00 office with single row of dark-framed windows
  const wallBays = Math.max(8, Math.round(width / 7.5));
  const officeFacadeMat = new THREE.MeshStandardMaterial({
    map: createYellowOfficeWallTexture('#ffcc00', wallBays, 1),
    roughness: 0.62,
    metalness: 0.08,
  });

  const floor1Box = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.8, floor1H, depth - 0.8),
    [
      materials.yellowOfficeWall,
      materials.yellowOfficeWall,
      materials.plinth,
      materials.yellowOfficeWall,
      officeFacadeMat,
      officeFacadeMat,
    ]
  );
  floor1Box.position.y = floor1H / 2;
  floor1Box.castShadow = true;
  floor1Box.receiveShadow = true;
  blk.add(floor1Box);

  // Concrete upper parking deck slab separating Floor 1 and Floor 2
  const deckSlab = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.6, 0.55, depth + 0.6),
    materials.plinth
  );
  deckSlab.position.y = floor1H + 0.25;
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  blk.add(deckSlab);

  // 3. FLOOR 2: OPEN-AIR PARKING DECK (NHÀ GIỮ XE KHÔNG TƯỜNG CHE)
  // Open steel columns along both South (+Z) and North (-Z) edges supporting the roof canopy
  const colCount = Math.max(5, Math.round(width / 11));
  const colGeo = new THREE.BoxGeometry(0.55, deckH, 0.55);
  for (let i = 0; i <= colCount; i++) {
    const xOff = (i / colCount - 0.5) * (width - 1.4);
    [-depth / 2 + 0.7, depth / 2 - 0.7].forEach((zPos) => {
      const col = new THREE.Mesh(colGeo, materials.slateFrame);
      col.position.set(xOff, floor1H + 0.5 + deckH / 2, zPos);
      col.castShadow = true;
      blk.add(col);
    });

    // Subtle overhead steel roof truss beam spanning North-South across parking deck
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, depth - 1.2), materials.slateFrame);
    beam.position.set(xOff, roofY - 0.25, 0);
    blk.add(beam);
  }

  // Open safety guardrails (low curb + 2 steel railing bars — NO enclosing walls!) around upper parking deck
  const railY1 = floor1H + 0.95;
  const railY2 = floor1H + 1.45;
  [-depth / 2 + 0.45, depth / 2 - 0.45].forEach((zPos) => {
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(width - 0.6, 0.14, 0.14), materials.darkSlate);
    r1.position.set(0, railY1, zPos);
    blk.add(r1);
    const r2 = r1.clone();
    r2.position.y = railY2;
    blk.add(r2);
  });
  [-width / 2 + 0.45, width / 2 - 0.45].forEach((xPos) => {
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, depth - 0.6), materials.darkSlate);
    r1.position.set(xPos, railY1, 0);
    blk.add(r1);
    const r2 = r1.clone();
    r2.position.y = railY2;
    blk.add(r2);
  });

  // Rows of parked motorcycles/scooters (xe máy) on the open upper parking deck!
  const bikeColors = [0x22262b, 0x8e959c, 0x8f2924, 0x264166, 0xd8dad6, 0x3b444d];
  const bikeMats = bikeColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, metalness: 0.45 })
  );
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 10);
  const bodyGeo = new THREE.BoxGeometry(0.55, 0.45, 1.55);
  const seatGeo = new THREE.BoxGeometry(0.46, 0.16, 0.85);
  const stemGeo = new THREE.BoxGeometry(0.16, 0.72, 0.2);
  const handleGeo = new THREE.BoxGeometry(0.76, 0.08, 0.08);

  const deckY = floor1H + 0.52;
  const bikeRowsZ = depth >= 18 ? [-4.2, 4.2] : [-2.8, 2.8];
  const bikeSpacing = 1.65;
  const bikeCount = Math.floor((width - 6) / bikeSpacing);

  bikeRowsZ.forEach((rowZ, rIdx) => {
    const faceDir = rowZ > 0 ? -1 : 1; // parked facing inward toward the center aisle
    for (let i = 0; i < bikeCount; i++) {
      // Leave realistic occasional empty slots & small walking aisles
      if (i % 14 === 6 || i % 14 === 7) continue;
      if ((i * 7 + rIdx * 3) % 11 === 0) continue;

      const bx = ((i + 0.5) / bikeCount - 0.5) * (width - 6);
      const bike = new THREE.Group();
      bike.position.set(bx, deckY, rowZ);
      bike.rotation.y = (faceDir === 1 ? 0 : Math.PI) + ((i % 3) - 1) * 0.06;

      // Front & rear tires
      [-0.58, 0.58].forEach((wz) => {
        const w = new THREE.Mesh(wheelGeo, materials.darkSlate);
        w.rotation.z = Math.PI / 2;
        w.position.set(0, 0.32, wz);
        bike.add(w);
      });

      // Scooter body fairing
      const fairing = new THREE.Mesh(bodyGeo, bikeMats[(i + rIdx * 2) % bikeMats.length]);
      fairing.position.set(0, 0.62, -0.05);
      fairing.castShadow = true;
      bike.add(fairing);

      // Dark saddle seat
      const seat = new THREE.Mesh(seatGeo, materials.darkSlate);
      seat.position.set(0, 0.9, -0.22);
      bike.add(seat);

      // Front steering column & handlebars
      const stem = new THREE.Mesh(stemGeo, bikeMats[(i + rIdx * 2) % bikeMats.length]);
      stem.position.set(0, 0.96, 0.52);
      stem.rotation.x = -0.2;
      bike.add(stem);

      const handle = new THREE.Mesh(handleGeo, materials.darkSlate);
      handle.position.set(0, 1.28, 0.46);
      bike.add(handle);

      blk.add(bike);
    }
  });

  // 4. Open-Air Parking Canopy Roof Slab + Red-Orange Fascia Trim
  const roofSlab = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.4, 0.45, depth + 1.4),
    materials.whiteRoof
  );
  roofSlab.position.y = roofY + 0.22;
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  blk.add(roofSlab);

  const redBand = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.6, 0.45, depth + 1.6),
    materials.redAccent
  );
  redBand.position.y = roofY + 0.5;
  blk.add(redBand);

  // 5. Entrance canopies on Floor 1 facing South (+Z)
  for (let i = 0; i < canopyCount; i++) {
    const xOff = canopyCount === 1 ? 0 : ((i + 0.5) / canopyCount - 0.5) * (width * 0.55);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(13, 0.35, 3.8), materials.darkSlate);
    canopy.position.set(xOff, 3.8, depth / 2 + 1.8);
    canopy.castShadow = true;
    blk.add(canopy);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.16, 4.0), materials.redAccent);
    trim.position.set(xOff, 4.02, depth / 2 + 1.8);
    blk.add(trim);
  }

  return blk;
}
