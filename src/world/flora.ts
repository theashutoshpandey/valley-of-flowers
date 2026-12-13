import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLORA_LIST } from './floraData';
import {
  distanceToStream,
  distanceToTrail,
  groundHeightAt,
  noise2D,
  streamHalfWidth,
} from './terrain';
import type { FloraSpeciesId } from './types';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface WindUniformRef {
  uTime: { value: number };
  uWind: { value: number };
  uTouchPos: { value: THREE.Vector3 };
  uTouchStrength: { value: number };
  uRippleOrigin: { value: THREE.Vector3 };
  uRippleRadius: { value: number };
  uRippleStrength: { value: number };
}

/**
 * Extends MeshStandardMaterial with GPU vertex wind-sway + tactile hand-brush parting
 * and expanding touch ripple waves, pinned cleanly at local y=0.
 */
function applyWindSway(
  material: THREE.MeshStandardMaterial,
  sharedUniforms: WindUniformRef,
  swayAmplitude = 0.14,
  swayFreq = 1.8,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWind = sharedUniforms.uWind;
    shader.uniforms.uTouchPos = sharedUniforms.uTouchPos;
    shader.uniforms.uTouchStrength = sharedUniforms.uTouchStrength;
    shader.uniforms.uRippleOrigin = sharedUniforms.uRippleOrigin;
    shader.uniforms.uRippleRadius = sharedUniforms.uRippleRadius;
    shader.uniforms.uRippleStrength = sharedUniforms.uRippleStrength;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uWind;\nuniform vec3 uTouchPos;\nuniform float uTouchStrength;\nuniform vec3 uRippleOrigin;\nuniform float uRippleRadius;\nuniform float uRippleStrength;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float swayHeight = max(0.0, position.y);
        vec3 instWorld = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
        #ifdef USE_INSTANCING
          instWorld = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float phase = uTime * ${swayFreq.toFixed(2)} + instWorld.x * 0.22 + instWorld.z * 0.19;
        float gust = sin(phase) * 0.7 + sin(phase * 2.13 + instWorld.z * 0.35) * 0.3;
        float bend = swayHeight * swayHeight * ${swayAmplitude.toFixed(3)} * uWind;
        transformed.x += gust * bend;
        transformed.z += cos(phase * 0.85) * bend * 0.45;

        // Tactile hand/cursor brush parting
        vec2 brushDelta = instWorld.xz - uTouchPos.xz;
        float brushDist = length(brushDelta);
        if (brushDist < 3.4 && uTouchStrength > 0.005) {
          vec2 pushDir = brushDist > 0.001 ? brushDelta / brushDist : vec2(1.0, 0.0);
          float pushAmt = smoothstep(3.4, 0.15, brushDist) * uTouchStrength * swayHeight * 0.62;
          transformed.x += pushDir.x * pushAmt;
          transformed.z += pushDir.y * pushAmt;
          transformed.y -= pushAmt * 0.16;
        }

        // Expanding velvety ripple wave when touching/blooming a flower
        vec2 ripDelta = instWorld.xz - uRippleOrigin.xz;
        float ripDist = length(ripDelta);
        float ringBand = 1.0 - smoothstep(0.0, 2.2, abs(ripDist - uRippleRadius));
        if (ringBand > 0.005 && uRippleStrength > 0.005) {
          vec2 ripDir = ripDist > 0.001 ? ripDelta / ripDist : vec2(0.0, 1.0);
          float ripPush = ringBand * uRippleStrength * swayHeight * 0.55;
          transformed.x += ripDir.x * ripPush;
          transformed.z += ripDir.y * ripPush;
          transformed.y += ringBand * uRippleStrength * swayHeight * 0.14;
        }
        `,
      );
  };
  material.customProgramCacheKey = () => `wind-touch-${swayAmplitude}-${swayFreq}`;
}

function normalizeForMerge(rawGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only position, normal, uv so mergeGeometries never mismatches attributes
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map(normalizeForMerge);
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  geos.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge procedural botanical geometry');
  }
  return merged;
}

/**
 * Builds a single curved botanical petal sculpted with cup curvature.
 */
function buildCuppedPetal(width: number, length: number, cupDepth: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, length, 3, 4);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = Math.max(0, p.getY(i) + length * 0.5); // shift pivot to base y=0
    const v = THREE.MathUtils.clamp(y / length, 0, 1); // 0..1
    const uNorm = THREE.MathUtils.clamp(x / (width * 0.5), -1, 1); // -1..1
    // Taper base and round tip
    const taper = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const nx = x * (0.28 + 0.78 * taper);
    // Cup inward along both width and length
    const nz = (uNorm * uNorm * 0.6 + Math.sin(v * Math.PI) * 0.65) * cupDepth;
    p.setXYZ(i, nx, y, nz);
  }
  g.computeVertexNormals();
  return g;
}

interface FlowerGeometryPair {
  stemGeo: THREE.BufferGeometry;
  petalGeo: THREE.BufferGeometry;
  centerGeo: THREE.BufferGeometry;
}

/**
 * 1. Himalayan Blue Poppy (Meconopsis aculeata): 4 ruffled sky-blue petals + golden stamen crown
 */
function createBluePoppyGeos(): FlowerGeometryPair {
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, 0.28, 0.01),
    new THREE.Vector3(0.03, 0.56, 0.02),
  ]);
  const stemParts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(stemCurve, 6, 0.011, 5, false)];
  for (let i = 0; i < 4; i++) {
    const leaf = buildCuppedPetal(0.08, 0.24, 0.02);
    leaf.rotateX(Math.PI * 0.34);
    leaf.rotateY((i / 4) * Math.PI * 2 + 0.3);
    leaf.translate(0, 0.04, 0);
    stemParts.push(leaf);
  }

  const petalParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const petal = buildCuppedPetal(0.145, 0.165, 0.036);
    petal.rotateX(0.68);
    petal.rotateY((i / 4) * Math.PI * 2 + (i % 2) * 0.12);
    petal.translate(0.03, 0.55, 0.02);
    petalParts.push(petal);
  }

  const centerGeo = new THREE.SphereGeometry(0.038, 8, 6);
  centerGeo.scale(1, 0.75, 1);
  centerGeo.translate(0.03, 0.585, 0.02);

  return {
    stemGeo: mergeSafe(stemParts),
    petalGeo: mergeSafe(petalParts),
    centerGeo,
  };
}

/**
 * 2. Brahma Kamal (Saussurea obvallata): Lantern of translucent jade-ivory bracts enclosing purple florets
 */
function createBrahmaKamalGeos(): FlowerGeometryPair {
  const stemParts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.018, 0.026, 0.38, 6)];
  stemParts[0].translate(0, 0.19, 0);
  for (let i = 0; i < 4; i++) {
    const leaf = buildCuppedPetal(0.1, 0.26, 0.025);
    leaf.rotateX(0.75);
    leaf.rotateY((i / 4) * Math.PI * 2);
    leaf.translate(0, 0.05, 0);
    stemParts.push(leaf);
  }

  // Tall cupped protective bracts forming the sacred lotus cup
  const bractParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const bract = buildCuppedPetal(0.115, 0.25, -0.045);
    bract.rotateX(0.24 + (i % 2) * 0.1);
    bract.rotateY((i / 7) * Math.PI * 2);
    bract.translate(0, 0.34, 0);
    bractParts.push(bract);
  }

  const centerGeo = new THREE.DodecahedronGeometry(0.068, 1);
  centerGeo.scale(1, 1.15, 1);
  centerGeo.translate(0, 0.43, 0);

  return {
    stemGeo: mergeSafe(stemParts),
    petalGeo: mergeSafe(bractParts),
    centerGeo,
  };
}

/**
 * 3. Himalayan Cinquefoil (Potentilla atrosanguinea): Crimson 5-petal blooms on slender stems
 */
function createCinquefoilGeos(): FlowerGeometryPair {
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.02, 0.22, 0.02),
    new THREE.Vector3(-0.04, 0.44, 0.03),
  ]);
  const stemParts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(stemCurve, 5, 0.009, 5, false)];
  for (let i = 0; i < 3; i++) {
    const leaf = buildCuppedPetal(0.075, 0.18, 0.015);
    leaf.rotateX(1.0);
    leaf.rotateY((i / 3) * Math.PI * 2);
    leaf.translate(0, 0.06, 0);
    stemParts.push(leaf);
  }

  const petalParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const petal = buildCuppedPetal(0.095, 0.12, 0.018);
    petal.rotateX(1.12);
    petal.rotateY((i / 5) * Math.PI * 2);
    petal.translate(-0.04, 0.44, 0.03);
    petalParts.push(petal);
  }

  const centerGeo = new THREE.SphereGeometry(0.026, 7, 5);
  centerGeo.scale(1, 0.6, 1);
  centerGeo.translate(-0.04, 0.452, 0.03);

  return {
    stemGeo: mergeSafe(stemParts),
    petalGeo: mergeSafe(petalParts),
    centerGeo,
  };
}

/**
 * 4. Drumstick Primula (Primula denticulata): Globular violet floret cluster atop erect scape
 */
function createPrimulaGeos(): FlowerGeometryPair {
  const stemParts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.011, 0.016, 0.46, 6)];
  stemParts[0].translate(0, 0.23, 0);
  for (let i = 0; i < 5; i++) {
    const leaf = buildCuppedPetal(0.075, 0.21, 0.02);
    leaf.rotateX(1.1);
    leaf.rotateY((i / 5) * Math.PI * 2);
    leaf.translate(0, 0.02, 0);
    stemParts.push(leaf);
  }

  const florets: THREE.BufferGeometry[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const floretCount = 14;
  for (let i = 0; i < floretCount; i++) {
    const y = 1 - (i / (floretCount - 1)) * 1.75;
    const radiusAtY = Math.sqrt(Math.max(0.01, 1 - y * y));
    const theta = goldenAngle * i;
    const fx = Math.cos(theta) * radiusAtY * 0.068;
    const fy = y * 0.065;
    const fz = Math.sin(theta) * radiusAtY * 0.068;
    const floret = new THREE.ConeGeometry(0.026, 0.045, 5);
    floret.lookAt(new THREE.Vector3(fx, fy, fz));
    floret.translate(fx, 0.48 + fy, fz);
    florets.push(floret);
  }

  const centerGeo = new THREE.SphereGeometry(0.03, 6, 5);
  centerGeo.translate(0, 0.48, 0);

  return {
    stemGeo: mergeSafe(stemParts),
    petalGeo: mergeSafe(florets),
    centerGeo,
  };
}

/**
 * 5. Alpine Anemone (Anemone obtusiloba): Sunlit buttercup-gold open cups
 */
function createAnemoneGeos(): FlowerGeometryPair {
  const stemParts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.008, 0.011, 0.32, 5)];
  stemParts[0].translate(0, 0.16, 0);
  for (let i = 0; i < 3; i++) {
    const leaf = buildCuppedPetal(0.065, 0.15, 0.015);
    leaf.rotateX(1.15);
    leaf.rotateY((i / 3) * Math.PI * 2 + 0.5);
    leaf.translate(0, 0.03, 0);
    stemParts.push(leaf);
  }

  const petalParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const petal = buildCuppedPetal(0.088, 0.115, 0.022);
    petal.rotateX(0.95);
    petal.rotateY((i / 5) * Math.PI * 2);
    petal.translate(0, 0.32, 0);
    petalParts.push(petal);
  }

  const centerGeo = new THREE.SphereGeometry(0.026, 7, 5);
  centerGeo.scale(1, 0.65, 1);
  centerGeo.translate(0, 0.335, 0);

  return {
    stemGeo: mergeSafe(stemParts),
    petalGeo: mergeSafe(petalParts),
    centerGeo,
  };
}

/**
 * 6. Alpine Bell Rhododendron (Rhododendron campanulatum): Woody krummholz shrub + blush flower trusses
 */
function createRhododendronGeos(): FlowerGeometryPair {
  const branchParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const bloomParts: THREE.BufferGeometry[] = [];

  const branchSpecs = [
    [0, 0, 0, 0.35, 0.68, 0.25],
    [0, 0, 0, -0.38, 0.62, 0.22],
    [0, 0, 0, 0.15, 0.78, -0.34],
    [0, 0, 0, -0.22, 0.56, -0.3],
    [0, 0, 0, 0.04, 0.85, 0.05],
  ];

  for (const [x0, y0, z0, x1, y1, z1] of branchSpecs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, y0, z0),
      new THREE.Vector3(x1 * 0.45, y1 * 0.52, z1 * 0.45),
      new THREE.Vector3(x1, y1, z1),
    ]);
    branchParts.push(new THREE.TubeGeometry(curve, 5, 0.032, 5, false));

    // Crown of dark elliptic leaves at branch tips
    for (let l = 0; l < 5; l++) {
      const leaf = buildCuppedPetal(0.14, 0.28, 0.03);
      leaf.rotateX(1.05);
      leaf.rotateY((l / 5) * Math.PI * 2 + x1 * 4);
      leaf.translate(x1, y1 - 0.04, z1);
      leafParts.push(leaf);
    }

    // Truss of 4 bell-shaped pink blossoms
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + z1 * 3;
      const bell = new THREE.ConeGeometry(0.062, 0.11, 6, 1, true);
      bell.rotateX(Math.PI * 0.72);
      bell.rotateY(ang);
      bell.translate(x1 + Math.cos(ang) * 0.055, y1 + 0.075, z1 + Math.sin(ang) * 0.055);
      bloomParts.push(bell);
    }
  }

  return {
    stemGeo: mergeSafe([...branchParts, ...leafParts]),
    petalGeo: mergeSafe(bloomParts),
    centerGeo: new THREE.SphereGeometry(0.02, 4, 4), // minimal unused anchor
  };
}

/**
 * Multi-blade alpine meadow grass tuft geometry
 */
function createGrassTuftGeo(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const bladeCount = 7;
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2 + (i % 2) * 0.25;
    const h = 0.24 + (i % 3) * 0.11;
    const lean = 0.06 + (i % 3) * 0.035;
    const g = new THREE.PlaneGeometry(0.032, h, 1, 3);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < p.count; v++) {
      const y = p.getY(v) + h * 0.5;
      const t = y / h;
      const x = p.getX(v) * (1 - t * 0.88);
      const z = t * t * lean;
      p.setXYZ(v, x, y, z);
    }
    g.rotateY(ang);
    g.translate(Math.cos(ang) * 0.04, 0, Math.sin(ang) * 0.04);
    g.computeVertexNormals();
    blades.push(g);
  }
  return mergeSafe(blades);
}

/**
 * Composite Himalayan Alpine Pine & Silver Birch Trees (merged trunks + tiered foliage canopies)
 */
function createPineGeometries(): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.26, 4.6, 7);
  trunkGeo.translate(0, 2.3, 0);

  const tiers: THREE.BufferGeometry[] = [];
  const tierSpecs = [
    { y: 2.1, r: 1.75, h: 2.0 },
    { y: 3.3, r: 1.42, h: 1.9 },
    { y: 4.45, r: 1.08, h: 1.8 },
    { y: 5.5, r: 0.72, h: 1.55 },
  ];
  for (const t of tierSpecs) {
    const cone = new THREE.ConeGeometry(t.r, t.h, 8);
    cone.translate(0, t.y + t.h * 0.5, 0);
    tiers.push(cone);
  }

  return { trunkGeo, foliageGeo: mergeSafe(tiers) };
}

function createBirchGeometries(): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const mainTrunk = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.15, 1.8, -0.08),
    new THREE.Vector3(-0.08, 3.6, 0.12),
    new THREE.Vector3(0.05, 4.9, 0.05),
  ]);
  const sideBranch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.1, 2.2, -0.02),
    new THREE.Vector3(0.7, 3.2, 0.35),
    new THREE.Vector3(1.1, 3.9, 0.55),
  ]);
  const sideBranch2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 2.8, 0.08),
    new THREE.Vector3(-0.68, 3.6, -0.3),
    new THREE.Vector3(-1.05, 4.3, -0.45),
  ]);
  const trunkGeo = mergeSafe([
    new THREE.TubeGeometry(mainTrunk, 8, 0.14, 6, false),
    new THREE.TubeGeometry(sideBranch, 5, 0.065, 5, false),
    new THREE.TubeGeometry(sideBranch2, 5, 0.06, 5, false),
  ]);

  const clusters: THREE.BufferGeometry[] = [];
  const crownPositions: [number, number, number, number][] = [
    [0.05, 5.1, 0.05, 1.35],
    [1.05, 4.1, 0.52, 1.05],
    [-0.98, 4.45, -0.42, 1.08],
    [0.35, 4.35, -0.65, 0.95],
    [-0.45, 4.05, 0.65, 0.92],
  ];
  for (const [cx, cy, cz, cr] of crownPositions) {
    const puff = new THREE.DodecahedronGeometry(cr, 1);
    puff.scale(1.15, 0.78, 1.1);
    puff.translate(cx, cy, cz);
    clusters.push(puff);
  }

  return { trunkGeo, foliageGeo: mergeSafe(clusters) };
}

/**
 * Composite 9-part Himalayan Stone Cairn with Fluttering Prayer Flags
 */
function createPrayerFlagCairn(windUniforms: WindUniformRef): {
  group: THREE.Group;
  disposables: { dispose: () => void }[];
} {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const cx = 24.5;
  const cz = -12.5;
  const cy = groundHeightAt(cx, cz);
  group.position.set(cx, cy, cz);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x7a7e82,
    roughness: 0.92,
    metalness: 0.05,
  });
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0x6f533a,
    roughness: 0.88,
    metalness: 0.02,
  });
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xd8cdb8,
    roughness: 0.96,
  });
  disposables.push(stoneMat, mastMat, cordMat);

  // Stacked flat alpine slate stones (5 tiers)
  const tierSizes = [
    { r: 1.05, h: 0.34, y: 0.16 },
    { r: 0.82, h: 0.28, y: 0.46 },
    { r: 0.62, h: 0.24, y: 0.71 },
    { r: 0.44, h: 0.2, y: 0.92 },
    { r: 0.28, h: 0.16, y: 1.09 },
  ];
  for (const tier of tierSizes) {
    const g = new THREE.CylinderGeometry(tier.r * 0.86, tier.r, tier.h, 7);
    disposables.push(g);
    const m = new THREE.Mesh(g, stoneMat);
    m.position.y = tier.y;
    m.rotation.y = tier.y * 2.1;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // Central wooden flagpole + secondary boulder stake
  const mastGeo = new THREE.CylinderGeometry(0.032, 0.048, 3.8, 7);
  const stakeGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.8, 6);
  disposables.push(mastGeo, stakeGeo);
  const mast = new THREE.Mesh(mastGeo, mastMat);
  mast.position.set(0, 2.35, 0);
  mast.castShadow = true;
  group.add(mast);

  const stakeOffset = new THREE.Vector3(-4.2, groundHeightAt(cx - 4.2, cz + 2.4) - cy, 2.4);
  const stake = new THREE.Mesh(stakeGeo, mastMat);
  stake.position.set(stakeOffset.x, stakeOffset.y + 0.85, stakeOffset.z);
  stake.castShadow = true;
  group.add(stake);

  // Catenary prayer cord + 10 colorful Tibetan prayer flags (Blue, White, Red, Green, Yellow)
  const pStart = new THREE.Vector3(0, 4.0, 0);
  const pMid = new THREE.Vector3(stakeOffset.x * 0.5, (4.0 + stakeOffset.y + 1.65) * 0.5 - 0.52, stakeOffset.z * 0.5);
  const pEnd = new THREE.Vector3(stakeOffset.x, stakeOffset.y + 1.65, stakeOffset.z);
  const cordCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
  const cordGeo = new THREE.TubeGeometry(cordCurve, 20, 0.012, 5, false);
  disposables.push(cordGeo);
  group.add(new THREE.Mesh(cordGeo, cordMat));

  const flagPalette = [0x2b6cb0, 0xf2f0ea, 0xc53030, 0x2f855a, 0xd69e2e];
  const flagGeo = new THREE.PlaneGeometry(0.32, 0.42, 4, 5);
  flagGeo.translate(0, -0.21, 0); // hang from top edge
  disposables.push(flagGeo);

  const flagMaterials = flagPalette.map((hex, i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.uniforms.uWind = windUniforms.uWind;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uWind;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float drop = clamp(-position.y / 0.42, 0.0, 1.0);
          float flutter = sin(uTime * 5.8 + position.x * 9.0 + position.y * 6.0 + ${(i * 1.1).toFixed(2)}) * 0.14 * drop * uWind;
          transformed.z += flutter + drop * 0.18 * uWind;
          transformed.x += sin(uTime * 3.1 + ${(i * 0.7).toFixed(2)}) * 0.05 * drop * uWind;
          `,
        );
    };
    mat.customProgramCacheKey = () => `prayer-flag-${i}`;
    disposables.push(mat);
    return mat;
  });

  const tangent = new THREE.Vector3();
  for (let i = 0; i < 10; i++) {
    const t = 0.08 + (i / 9) * 0.84;
    const pt = cordCurve.getPoint(t);
    cordCurve.getTangent(t, tangent);
    const flag = new THREE.Mesh(flagGeo, flagMaterials[i % flagMaterials.length]);
    flag.position.copy(pt);
    flag.rotation.y = Math.atan2(-tangent.z, tangent.x);
    flag.castShadow = true;
    group.add(flag);
  }

  return { group, disposables };
}

interface ButterflyActor {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

export interface HotspotHandle {
  speciesId: FloraSpeciesId;
  position: THREE.Vector3;
  collider: THREE.Mesh;
  ring: THREE.Mesh;
}

export interface FloraSystem {
  group: THREE.Group;
  hotspots: HotspotHandle[];
  signpostCollider: THREE.Mesh;
  setBrushPoint: (pos: THREE.Vector3 | null) => void;
  touchMeadowAt: (pos: THREE.Vector3, speciesId: FloraSpeciesId, plantBloom: boolean) => void;
  bloomRoyalCrown: (onTierBloom?: (tierIdx: number) => void) => void;
  update: (
    elapsed: number,
    delta: number,
    windStrength: number,
    hoveredSpecies: FloraSpeciesId | null,
    selectedSpecies: FloraSpeciesId | null,
  ) => void;
  dispose: () => void;
}

export function createValleyFlora(maxAnisotropy = 8): FloraSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const rand = seededRand(20260715);

  const isInsideRoyalGlade = (x: number, z: number) =>
    x > -17.6 && x < -2.4 && z > 12.8 && z < 19.6;

  const windUniforms: WindUniformRef = {
    uTime: { value: 0 },
    uWind: { value: 0.45 },
    uTouchPos: { value: new THREE.Vector3(999, 999, 999) },
    uTouchStrength: { value: 0 },
    uRippleOrigin: { value: new THREE.Vector3(999, 999, 999) },
    uRippleRadius: { value: 0 },
    uRippleStrength: { value: 0 },
  };

  // Shared templates for user-planted live blooms
  const bloomTemplateMap = new Map<
    FloraSpeciesId,
    {
      geos: FlowerGeometryPair;
      stemMat: THREE.MeshStandardMaterial;
      petalMat: THREE.MeshStandardMaterial;
      centerMat: THREE.MeshStandardMaterial;
      colorHex: number;
    }
  >();

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Helper to spawn an instanced flower species
  interface SpeciesSpawnConfig {
    id: FloraSpeciesId;
    geos: FlowerGeometryPair;
    count: number;
    basePetalHex: number;
    altPetalHex: number;
    centerHex: number;
    stemHex: number;
    scaleRange: [number, number];
    patchSeed: number;
    preferStream?: boolean;
    preferRocky?: boolean;
    hubCoords: [number, number][];
    sway: number;
  }

  const speciesConfigs: SpeciesSpawnConfig[] = [
    {
      id: 'blue-poppy',
      geos: createBluePoppyGeos(),
      count: 980,
      basePetalHex: 0x4b8ef5,
      altPetalHex: 0x7ab4ff,
      centerHex: 0xf4c430,
      stemHex: 0x496d43,
      scaleRange: [0.9, 1.48],
      patchSeed: 11.4,
      hubCoords: [
        [-21, 9],
        [-24, 15],
        [-16, 18],
        [-10, 4],
        [-18, 25],
        [-6, -4],
        [4, 18],
      ],
      sway: 0.18,
    },
    {
      id: 'brahma-kamal',
      geos: createBrahmaKamalGeos(),
      count: 460,
      basePetalHex: 0xdce8c5,
      altPetalHex: 0xf2f0d5,
      centerHex: 0x4e2647,
      stemHex: 0x4b6a44,
      scaleRange: [0.95, 1.42],
      patchSeed: 29.7,
      preferRocky: true,
      hubCoords: [
        [23, -11],
        [28, -16],
        [19, -18],
        [22, 6],
        [15, 14],
        [-26, -2],
      ],
      sway: 0.09,
    },
    {
      id: 'cinquefoil',
      geos: createCinquefoilGeos(),
      count: 1450,
      basePetalHex: 0xd93545,
      altPetalHex: 0xf25c4b,
      centerHex: 0xf5c842,
      stemHex: 0x4f7848,
      scaleRange: [0.85, 1.38],
      patchSeed: 43.2,
      hubCoords: [
        [-8, 17],
        [1, 22],
        [-14, 24],
        [14, 20],
        [-2, -6],
        [6, 28],
        [-19, 12],
        [11, -3],
      ],
      sway: 0.2,
    },
    {
      id: 'drumstick-primula',
      geos: createPrimulaGeos(),
      count: 1280,
      basePetalHex: 0x8d63e6,
      altPetalHex: 0xbc8ef8,
      centerHex: 0xf5e287,
      stemHex: 0x3f6b3e,
      scaleRange: [0.85, 1.38],
      patchSeed: 61.8,
      preferStream: true,
      hubCoords: [
        [11, 12],
        [10, 4],
        [3, -10],
        [-4, 10],
        [7, 22],
        [-9, 26],
        [16, -8],
      ],
      sway: 0.17,
    },
    {
      id: 'alpine-anemone',
      geos: createAnemoneGeos(),
      count: 2100,
      basePetalHex: 0xf4c430,
      altPetalHex: 0xfff3b8,
      centerHex: 0xd98218,
      stemHex: 0x48763e,
      scaleRange: [0.85, 1.4],
      patchSeed: 88.5,
      hubCoords: [
        [-4, 21],
        [6, 26],
        [-12, 12],
        [16, 4],
        [-6, -15],
        [8, -22],
        [-22, 20],
        [2, 34],
        [19, 16],
      ],
      sway: 0.22,
    },
    {
      id: 'alpine-rhododendron',
      geos: createRhododendronGeos(),
      count: 240,
      basePetalHex: 0xe875a8,
      altPetalHex: 0xf6b0cf,
      centerHex: 0x5c3e2e,
      stemHex: 0x2f5432,
      scaleRange: [0.9, 1.58],
      patchSeed: 105.1,
      hubCoords: [
        [-16, -8],
        [-30, -4],
        [24, 18],
        [-25, 28],
        [18, -28],
        [30, 4],
        [-32, 16],
      ],
      sway: 0.06,
    },
  ];

  for (const cfg of speciesConfigs) {
    const stemMat = new THREE.MeshStandardMaterial({
      color: cfg.stemHex,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const centerMat = new THREE.MeshStandardMaterial({
      color: cfg.centerHex,
      roughness: 0.65,
      metalness: 0.05,
    });

    applyWindSway(stemMat, windUniforms, cfg.sway, 1.9);
    applyWindSway(petalMat, windUniforms, cfg.sway, 1.9);
    applyWindSway(centerMat, windUniforms, cfg.sway, 1.9);

    // Save a tinted petal material clone for live blooms she plants by touching the meadow
    const singleBloomPetalMat = new THREE.MeshStandardMaterial({
      color: cfg.basePetalHex,
      emissive: cfg.basePetalHex,
      emissiveIntensity: 0.14,
      roughness: 0.48,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    applyWindSway(singleBloomPetalMat, windUniforms, cfg.sway, 1.9);
    disposables.push(singleBloomPetalMat);
    bloomTemplateMap.set(cfg.id, {
      geos: cfg.geos,
      stemMat,
      petalMat: singleBloomPetalMat,
      centerMat,
      colorHex: cfg.basePetalHex,
    });

    disposables.push(cfg.geos.stemGeo, cfg.geos.petalGeo, cfg.geos.centerGeo, stemMat, petalMat, centerMat);

    const stemInst = new THREE.InstancedMesh(cfg.geos.stemGeo, stemMat, cfg.count);
    const petalInst = new THREE.InstancedMesh(cfg.geos.petalGeo, petalMat, cfg.count);
    const centerInst = new THREE.InstancedMesh(cfg.geos.centerGeo, centerMat, cfg.count);

    const cBase = new THREE.Color(cfg.basePetalHex);
    const cAlt = new THREE.Color(cfg.altPetalHex);

    let placed = 0;
    let attempts = 0;
    while (placed < cfg.count && attempts < cfg.count * 12) {
      attempts++;
      let x = 0;
      let z = 0;
      // 65% clustered near organic botanical drift hubs, 35% sweeping across the full meadow basin
      if (rand() < 0.65) {
        const hub = cfg.hubCoords[Math.floor(rand() * cfg.hubCoords.length)];
        const spread = cfg.id === 'alpine-rhododendron' ? 11.5 : 10.5;
        const r = Math.sqrt(rand()) * spread;
        const theta = rand() * Math.PI * 2;
        x = hub[0] + Math.cos(theta) * r;
        z = hub[1] + Math.sin(theta) * r;
      } else {
        const angle = rand() * Math.PI * 2;
        const dist = 2.5 + Math.sqrt(rand()) * 54;
        x = Math.cos(angle) * dist;
        z = Math.sin(angle) * dist + 4;
      }

      // Natural clustering noise gate (softer threshold so blooms weave richer carpets)
      const patch = noise2D(x * 0.085 + cfg.patchSeed, z * 0.085 - cfg.patchSeed);
      if (patch < 0.22 && attempts < cfg.count * 7) continue;

      const dStream = distanceToStream(x, z);
      const hw = streamHalfWidth(z);
      if (dStream < hw + 0.45) continue;
      if (cfg.preferStream && dStream > hw + 15 && rand() < 0.62) continue;

      const dTrail = distanceToTrail(x, z);
      if (dTrail < 1.15) continue;

      // Reserve a serene emerald glade in the sunlit west meadow so the living floral crown blooms with crisp clarity
      if (isInsideRoyalGlade(x, z) && rand() < 0.9) continue;

      const y = groundHeightAt(x, z);
      if (y > 16.5) continue;

      const scale = cfg.scaleRange[0] + rand() * (cfg.scaleRange[1] - cfg.scaleRange[0]);
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set(
        (rand() - 0.5) * 0.16,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.16,
      );
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();

      stemInst.setMatrixAt(placed, dummy.matrix);
      petalInst.setMatrixAt(placed, dummy.matrix);
      centerInst.setMatrixAt(placed, dummy.matrix);

      tmpColor.copy(cBase).lerp(cAlt, rand());
      // Subtle brightness nuance
      tmpColor.offsetHSL((rand() - 0.5) * 0.025, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.06);
      petalInst.setColorAt(placed, tmpColor);

      placed++;
    }

    stemInst.count = placed;
    petalInst.count = placed;
    centerInst.count = placed;
    stemInst.instanceMatrix.needsUpdate = true;
    petalInst.instanceMatrix.needsUpdate = true;
    centerInst.instanceMatrix.needsUpdate = true;
    if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    petalInst.computeBoundingSphere();
    centerInst.computeBoundingSphere();

    group.add(stemInst, petalInst);
    if (cfg.id !== 'alpine-rhododendron') {
      group.add(centerInst);
    }
  }

  // 2. Lush Alpine Meadow Grass Tufts (InstancedMesh)
  const grassCount = 6400;
  const grassGeo = createGrassTuftGeo();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  applyWindSway(grassMat, windUniforms, 0.25, 2.25);
  disposables.push(grassGeo, grassMat);

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const gColor1 = new THREE.Color(0x3b6d31);
  const gColor2 = new THREE.Color(0x618d3a);
  const gColor3 = new THREE.Color(0x2e582b);

  let grassPlaced = 0;
  let grassTries = 0;
  while (grassPlaced < grassCount && grassTries < grassCount * 4) {
    grassTries++;
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 56;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist + 4;

    if (distanceToStream(x, z) < streamHalfWidth(z) + 0.45) continue;
    if (distanceToTrail(x, z) < 1.2) continue;

    const y = groundHeightAt(x, z);
    if (y > 16) continue;

    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const inGlade = isInsideRoyalGlade(x, z);
    const sx = (0.8 + rand() * 0.75) * (inGlade ? 0.85 : 1);
    const sy = (0.75 + rand() * 0.95) * (inGlade ? 0.55 : 1);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    grassInst.setMatrixAt(grassPlaced, dummy.matrix);

    const n = noise2D(x * 0.08, z * 0.08);
    tmpColor.copy(gColor1).lerp(gColor2, n).lerp(gColor3, rand() * 0.35);
    grassInst.setColorAt(grassPlaced, tmpColor);
    grassPlaced++;
  }
  grassInst.count = grassPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  grassInst.receiveShadow = true;
  group.add(grassInst);

  // 3. Himalayan Alpine Pines & Silver Birch Groves along the Valley Rim
  const pineGeos = createPineGeometries();
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x553f2f, roughness: 0.93 });
  const pineFoliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  applyWindSway(pineFoliageMat, windUniforms, 0.014, 1.1);
  disposables.push(pineGeos.trunkGeo, pineGeos.foliageGeo, pineTrunkMat, pineFoliageMat);

  const pineCount = 135;
  const pineTrunks = new THREE.InstancedMesh(pineGeos.trunkGeo, pineTrunkMat, pineCount);
  const pineFoliage = new THREE.InstancedMesh(pineGeos.foliageGeo, pineFoliageMat, pineCount);
  pineTrunks.castShadow = true;
  pineFoliage.castShadow = true;
  pineFoliage.receiveShadow = true;

  let pinePlaced = 0;
  let pineAttempts = 0;
  const pineC1 = new THREE.Color(0x21472c);
  const pineC2 = new THREE.Color(0x315c36);
  while (pinePlaced < pineCount && pineAttempts < 1200) {
    pineAttempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 34 + rand() * 44;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist + 2;
    if (distanceToStream(x, z) < streamHalfWidth(z) + 4.5) continue;
    if (distanceToTrail(x, z) < 5.5) continue;
    const y = groundHeightAt(x, z);
    if (y > 22) continue;

    const s = 0.78 + rand() * 0.75;
    dummy.position.set(x, y - 0.15, z);
    dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
    dummy.scale.set(s, s * (0.9 + rand() * 0.3), s);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(pinePlaced, dummy.matrix);
    pineFoliage.setMatrixAt(pinePlaced, dummy.matrix);
    tmpColor.copy(pineC1).lerp(pineC2, rand());
    pineFoliage.setColorAt(pinePlaced, tmpColor);
    pinePlaced++;
  }
  pineTrunks.count = pinePlaced;
  pineFoliage.count = pinePlaced;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineFoliage.instanceMatrix.needsUpdate = true;
  if (pineFoliage.instanceColor) pineFoliage.instanceColor.needsUpdate = true;
  pineTrunks.computeBoundingSphere();
  pineFoliage.computeBoundingSphere();
  group.add(pineTrunks, pineFoliage);

  const birchGeos = createBirchGeometries();
  const birchTrunkMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.78 });
  const birchLeafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74 });
  applyWindSway(birchLeafMat, windUniforms, 0.018, 1.35);
  disposables.push(birchGeos.trunkGeo, birchGeos.foliageGeo, birchTrunkMat, birchLeafMat);

  const birchCount = 58;
  const birchTrunks = new THREE.InstancedMesh(birchGeos.trunkGeo, birchTrunkMat, birchCount);
  const birchLeaves = new THREE.InstancedMesh(birchGeos.foliageGeo, birchLeafMat, birchCount);
  birchTrunks.castShadow = true;
  birchLeaves.castShadow = true;
  birchLeaves.receiveShadow = true;

  let birchPlaced = 0;
  let birchAttempts = 0;
  const birchC1 = new THREE.Color(0x638c3c);
  const birchC2 = new THREE.Color(0x95ad45);
  while (birchPlaced < birchCount && birchAttempts < 700) {
    birchAttempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 26 + rand() * 34;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist + 4;
    if (distanceToStream(x, z) < streamHalfWidth(z) + 4) continue;
    if (distanceToTrail(x, z) < 5) continue;
    const y = groundHeightAt(x, z);
    if (y > 16) continue;

    const s = 0.75 + rand() * 0.55;
    dummy.position.set(x, y - 0.12, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    birchTrunks.setMatrixAt(birchPlaced, dummy.matrix);
    birchLeaves.setMatrixAt(birchPlaced, dummy.matrix);
    tmpColor.copy(birchC1).lerp(birchC2, rand());
    birchLeaves.setColorAt(birchPlaced, tmpColor);
    birchPlaced++;
  }
  birchTrunks.count = birchPlaced;
  birchLeaves.count = birchPlaced;
  birchTrunks.instanceMatrix.needsUpdate = true;
  birchLeaves.instanceMatrix.needsUpdate = true;
  if (birchLeaves.instanceColor) birchLeaves.instanceColor.needsUpdate = true;
  birchTrunks.computeBoundingSphere();
  birchLeaves.computeBoundingSphere();
  group.add(birchTrunks, birchLeaves);

  // 4. Moss-Dappled Glacial Boulders
  const boulderGeo = new THREE.DodecahedronGeometry(1, 2);
  const bp = boulderGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const vx = bp.getX(i);
    const vy = bp.getY(i);
    const vz = bp.getZ(i);
    const warp = 0.84 + noise2D(vx * 2.2 + vy, vz * 2.2 - vy) * 0.34;
    bp.setXYZ(i, vx * warp * 1.15, vy * warp * 0.72, vz * warp);
  }
  boulderGeo.computeVertexNormals();
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.04 });
  disposables.push(boulderGeo, boulderMat);

  const boulderCount = 65;
  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;
  let bPlaced = 0;
  for (let i = 0; i < 300 && bPlaced < boulderCount; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 12 + rand() * 44;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist + 2;
    if (distanceToTrail(x, z) < 3.6) continue;
    const y = groundHeightAt(x, z);
    const s = 0.65 + rand() * 1.8;
    dummy.position.set(x, y + s * 0.15, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(s * (0.9 + rand() * 0.4), s * 0.75, s);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(bPlaced, dummy.matrix);
    const gShade = 0.36 + rand() * 0.2;
    boulderInst.setColorAt(bPlaced, new THREE.Color(gShade, gShade * 1.03, gShade * 0.99));
    bPlaced++;
  }
  boulderInst.count = bPlaced;
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);

  // 5. Himalayan Stone Cairn with Fluttering Prayer Flags
  const cairn = createPrayerFlagCairn(windUniforms);
  group.add(cairn.group);
  disposables.push(...cairn.disposables);

  // 5b. Composite 6-Part Carved Himalayan Cedar Signpost Dedicated to My Queen (Clickable!)
  let signpostCollider!: THREE.Mesh;
  {
    const signGroup = new THREE.Group();
    const sx = -1.6;
    const sz = 20.6;
    const sy = groundHeightAt(sx, sz);
    signGroup.position.set(sx, sy, sz);
    // Angled directly toward the Pushpawati trail arrival camera
    signGroup.rotation.y = 0.52;

    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4330, roughness: 0.9, metalness: 0.02 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x453224, roughness: 0.92, metalness: 0.02 });
    const collarStoneMat = new THREE.MeshStandardMaterial({ color: 0x73787a, roughness: 0.94, metalness: 0.04 });

    // High-DPI hand-lettered cedar plaque CanvasTexture with carved botanical crown & corner blossoms
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 448;
    const sCtx = signCanvas.getContext('2d')!;
    const woodGrad = sCtx.createLinearGradient(0, 0, 0, 448);
    woodGrad.addColorStop(0, '#684c35');
    woodGrad.addColorStop(0.5, '#5b412d');
    woodGrad.addColorStop(1, '#4c3524');
    sCtx.fillStyle = woodGrad;
    sCtx.fillRect(0, 0, 1024, 448);

    for (let i = 0; i < 64; i++) {
      sCtx.strokeStyle = `rgba(34, 21, 12, ${0.12 + (i % 4) * 0.045})`;
      sCtx.lineWidth = 3;
      sCtx.beginPath();
      sCtx.moveTo(0, i * 7.1);
      sCtx.bezierCurveTo(
        340,
        i * 7.1 + ((i % 3) - 1) * 5,
        680,
        i * 7.1 - ((i % 2) * 4),
        1024,
        i * 7.1 + ((i % 3) - 1) * 4,
      );
      sCtx.stroke();
    }

    // Carved double inlaid border
    sCtx.strokeStyle = 'rgba(242, 226, 192, 0.48)';
    sCtx.lineWidth = 6;
    sCtx.strokeRect(24, 24, 976, 400);
    sCtx.strokeStyle = 'rgba(242, 226, 192, 0.22)';
    sCtx.lineWidth = 2;
    sCtx.strokeRect(38, 38, 948, 372);

    // Subtle carved wildflower corner blossoms
    const drawCornerFlower = (cx: number, cy: number) => {
      sCtx.save();
      sCtx.translate(cx, cy);
      sCtx.fillStyle = 'rgba(242, 222, 178, 0.55)';
      for (let p = 0; p < 5; p++) {
        sCtx.rotate((Math.PI * 2) / 5);
        sCtx.beginPath();
        sCtx.ellipse(0, -10, 4.5, 8, 0, 0, Math.PI * 2);
        sCtx.fill();
      }
      sCtx.fillStyle = '#f2c96b';
      sCtx.beginPath();
      sCtx.arc(0, 0, 4, 0, Math.PI * 2);
      sCtx.fill();
      sCtx.restore();
    };
    drawCornerFlower(72, 72);
    drawCornerFlower(952, 72);
    drawCornerFlower(72, 376);
    drawCornerFlower(952, 376);

    // Carved golden botanical crown crest centered above title
    sCtx.save();
    sCtx.translate(512, 92);
    sCtx.strokeStyle = '#f4d382';
    sCtx.fillStyle = 'rgba(244, 211, 130, 0.22)';
    sCtx.lineWidth = 4;
    sCtx.lineJoin = 'round';
    sCtx.beginPath();
    sCtx.moveTo(-42, 16);
    sCtx.lineTo(-48, -14);
    sCtx.lineTo(-20, 2);
    sCtx.lineTo(0, -24);
    sCtx.lineTo(20, 2);
    sCtx.lineTo(48, -14);
    sCtx.lineTo(42, 16);
    sCtx.closePath();
    sCtx.fill();
    sCtx.stroke();
    // Three tiny crown jewels
    sCtx.fillStyle = '#f7d98b';
    for (const [jx, jy] of [
      [-48, -20],
      [0, -31],
      [48, -20],
    ]) {
      sCtx.beginPath();
      sCtx.arc(jx, jy, 4.5, 0, Math.PI * 2);
      sCtx.fill();
    }
    sCtx.restore();

    sCtx.textAlign = 'center';
    sCtx.fillStyle = '#faf0da';
    sCtx.font = '600 84px Georgia, serif';
    sCtx.fillText('A Valley For You', 512, 214);

    sCtx.fillStyle = '#e8d7b6';
    sCtx.font = 'italic 44px Georgia, serif';
    sCtx.fillText('Where every wildflower blooms for you', 512, 290);

    // Thin carved divider line
    sCtx.strokeStyle = 'rgba(242, 222, 178, 0.35)';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.moveTo(312, 324);
    sCtx.lineTo(712, 324);
    sCtx.stroke();

    sCtx.fillStyle = '#d4c3a0';
    sCtx.font = '500 26px sans-serif';
    sCtx.fillText('CLICK TO BLOOM THE WILDFLOWER CROWN  ·  3,658 M', 512, 372);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = maxAnisotropy;
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.74,
      metalness: 0.02,
    });

    const postGeo = new THREE.CylinderGeometry(0.065, 0.082, 1.82, 8);
    const collarGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.22, 7);
    const boardGeo = new THREE.BoxGeometry(1.56, 0.68, 0.08);
    const roofLeftGeo = new THREE.BoxGeometry(1.7, 0.05, 0.28);
    const finialGeo = new THREE.SphereGeometry(0.06, 8, 6);
    const signColliderGeo = new THREE.BoxGeometry(1.8, 1.4, 0.7);
    const signColliderMat = new THREE.MeshBasicMaterial({ visible: false });

    const post = new THREE.Mesh(postGeo, postMat);
    post.position.y = 0.9;
    post.castShadow = true;

    const collar = new THREE.Mesh(collarGeo, collarStoneMat);
    collar.position.y = 0.1;
    collar.receiveShadow = true;

    const board = new THREE.Mesh(boardGeo, [
      postMat,
      postMat,
      postMat,
      postMat,
      plaqueFrontMat,
      plaqueFrontMat,
    ]);
    board.position.set(0, 1.38, 0.06);
    board.castShadow = true;
    board.receiveShadow = true;

    const roofLeft = new THREE.Mesh(roofLeftGeo, roofMat);
    roofLeft.position.set(0, 1.78, -0.02);
    roofLeft.rotation.x = -0.34;
    roofLeft.castShadow = true;

    const roofRight = new THREE.Mesh(roofLeftGeo, roofMat);
    roofRight.position.set(0, 1.78, 0.14);
    roofRight.rotation.x = 0.34;
    roofRight.castShadow = true;

    const finial = new THREE.Mesh(finialGeo, postMat);
    finial.position.set(0, 1.9, 0.06);

    signpostCollider = new THREE.Mesh(signColliderGeo, signColliderMat);
    signpostCollider.position.set(0, 1.3, 0.06);
    signpostCollider.layers.set(1);
    signpostCollider.userData = { type: 'royal-signpost' };

    signGroup.add(post, collar, board, roofLeft, roofRight, finial, signpostCollider);
    group.add(signGroup);
    disposables.push(
      postMat,
      roofMat,
      collarStoneMat,
      signTex,
      plaqueFrontMat,
      postGeo,
      collarGeo,
      boardGeo,
      roofLeftGeo,
      finialGeo,
      signColliderGeo,
      signColliderMat,
    );
  }

  // 6. Animated Alpine Butterflies (Apollo & Painted Lady)
  const butterflies: ButterflyActor[] = [];
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.05, 0.06, 0.11, 0.05, 0.1, 0.01);
  wingShape.bezierCurveTo(0.08, -0.02, 0.09, -0.06, 0.04, -0.065);
  wingShape.bezierCurveTo(0.015, -0.065, 0.005, -0.03, 0, 0);
  const rightWingGeo = new THREE.ShapeGeometry(wingShape, 8);
  rightWingGeo.rotateX(-Math.PI / 2);
  const leftWingGeo = rightWingGeo.clone();
  leftWingGeo.scale(-1, 1, 1);
  const bodyGeo = new THREE.CapsuleGeometry(0.008, 0.055, 3, 5);
  bodyGeo.rotateX(Math.PI / 2);
  disposables.push(rightWingGeo, leftWingGeo, bodyGeo);

  const butterflyColors = [0xf7e8c8, 0xf29f38, 0x87c4ff, 0xf5d76e];
  const butterflyMats = butterflyColors.map((hex) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.45,
      side: THREE.DoubleSide,
      emissive: hex,
      emissiveIntensity: 0.12,
    });
    disposables.push(m);
    return m;
  });
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262320, roughness: 0.8 });
  disposables.push(bodyMat);

  for (let i = 0; i < 24; i++) {
    const bGroup = new THREE.Group();
    const wMat = butterflyMats[i % butterflyMats.length];
    const lw = new THREE.Mesh(leftWingGeo, wMat);
    const rw = new THREE.Mesh(rightWingGeo, wMat);
    const bd = new THREE.Mesh(bodyGeo, bodyMat);
    bGroup.add(lw, rw, bd);

    const ang = rand() * Math.PI * 2;
    const rad = 5 + rand() * 26;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad + 8;
    const cy = groundHeightAt(cx, cz) + 1.0 + rand() * 1.4;
    bGroup.position.set(cx, cy, cz);
    group.add(bGroup);

    butterflies.push({
      group: bGroup,
      leftWing: lw,
      rightWing: rw,
      center: new THREE.Vector3(cx, cy, cz),
      radius: 2.0 + rand() * 3.5,
      speed: 0.35 + rand() * 0.45,
      phase: rand() * Math.PI * 2,
      flapSpeed: 10 + rand() * 6,
    });
  }

  // 7. Interactive Botanical Inspection Hotspots (Layer 1 Raycasting)
  const hotspots: HotspotHandle[] = [];
  const colliderGeo = new THREE.SphereGeometry(1.55, 10, 8);
  const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
  const ringGeo = new THREE.RingGeometry(0.62, 0.74, 32);
  ringGeo.rotateX(-Math.PI / 2);
  disposables.push(colliderGeo, colliderMat, ringGeo);

  for (const species of FLORA_LIST) {
    const [sx, sz] = species.sampleCoords;
    const sy = groundHeightAt(sx, sz);

    const collider = new THREE.Mesh(colliderGeo, colliderMat);
    collider.position.set(sx, sy + 0.6, sz);
    collider.layers.set(1);
    collider.userData = { type: 'flora-hotspot', speciesId: species.id };
    group.add(collider);

    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(species.swatchHex),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(ringMat);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(sx, sy + 0.08, sz);
    ring.renderOrder = 3;
    group.add(ring);

    hotspots.push({
      speciesId: species.id,
      position: new THREE.Vector3(sx, sy, sz),
      collider,
      ring,
    });
  }

  // 8. Luminous Shimmer & Pollen Burst Pool (soft circular glow sprites, never square pixels)
  const burstSpriteCanvas = document.createElement('canvas');
  burstSpriteCanvas.width = 64;
  burstSpriteCanvas.height = 64;
  const bsCtx = burstSpriteCanvas.getContext('2d')!;
  const bsGrad = bsCtx.createRadialGradient(32, 32, 0, 32, 32, 30);
  bsGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  bsGrad.addColorStop(0.28, 'rgba(255, 250, 232, 0.85)');
  bsGrad.addColorStop(0.65, 'rgba(255, 240, 200, 0.25)');
  bsGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
  bsCtx.fillStyle = bsGrad;
  bsCtx.fillRect(0, 0, 64, 64);
  const burstTex = new THREE.CanvasTexture(burstSpriteCanvas);
  burstTex.colorSpace = THREE.SRGBColorSpace;

  const burstMax = 220;
  const burstPos = new Float32Array(burstMax * 3);
  const burstCol = new Float32Array(burstMax * 3);
  const burstVel = new Float32Array(burstMax * 3);
  const burstLife = new Float32Array(burstMax);
  for (let i = 0; i < burstMax; i++) {
    burstPos[i * 3 + 1] = -999;
    burstLife[i] = 0;
  }
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));
  const burstMat = new THREE.PointsMaterial({
    map: burstTex,
    size: 0.34,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  burstPoints.renderOrder = 6;
  group.add(burstPoints);
  disposables.push(burstTex, burstGeo, burstMat);
  let burstCursor = 0;

  // 9. User-Planted Living Blooms (spring-unfurl smoothly right where she touches!)
  interface PlantedBloom {
    group: THREE.Group;
    age: number;
    delay: number;
    targetScale: number;
    notified?: boolean;
    onReveal?: () => void;
  }
  const plantedBlooms: PlantedBloom[] = [];
  const maxPlantedBlooms = 64;
  const royalCrownBlooms: PlantedBloom[] = [];

  // Interactive brush + ripple + butterfly attraction state
  let brushActive = false;
  const targetBrushPos = new THREE.Vector3(999, 999, 999);
  const butterflyAttractPos = new THREE.Vector3();
  let butterflyAttractTimer = 0;
  const attractedIndices = new Set<number>();

  const emitShimmerBurst = (origin: THREE.Vector3, hexColor: number, count = 26) => {
    const cMain = new THREE.Color(hexColor);
    const cGold = new THREE.Color(0xfff1a8);
    for (let i = 0; i < count; i++) {
      const idx = burstCursor;
      burstCursor = (burstCursor + 1) % burstMax;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.35 + Math.random() * 1.15;
      burstPos[idx * 3] = origin.x + (Math.random() - 0.5) * 0.25;
      burstPos[idx * 3 + 1] = origin.y + 0.35 + Math.random() * 0.25;
      burstPos[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.25;

      burstVel[idx * 3] = Math.cos(ang) * spd;
      burstVel[idx * 3 + 1] = 0.85 + Math.random() * 1.35;
      burstVel[idx * 3 + 2] = Math.sin(ang) * spd;

      tmpColor.copy(cMain).lerp(cGold, Math.random() * 0.55);
      burstCol[idx * 3] = tmpColor.r;
      burstCol[idx * 3 + 1] = tmpColor.g;
      burstCol[idx * 3 + 2] = tmpColor.b;
      burstLife[idx] = 1.0;
    }
    (burstGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (burstGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  };

  // Sculpt a regal 3D Botanical Royal Crown woven in living Himalayan wildflowers across Queen's Meadow
  const buildRoyalCrownSamples = (): {
    x: number;
    z: number;
    tierIdx: number;
    speciesId: FloraSpeciesId;
    scaleMult: number;
  }[] => {
    const cx = -10.0;
    const cz = 16.4;
    const halfW = 5.4;
    const halfH = 2.85;
    const results: {
      x: number;
      z: number;
      tierIdx: number;
      speciesId: FloraSpeciesId;
      scaleMult: number;
    }[] = [];

    const toWorld = (u: number, v: number): [number, number] => [
      cx + u * halfW,
      cz + (v - 0.5) * (halfH * 2),
    ];

    const sampleLine = (
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      spacing: number,
      tierIdx: number,
      speciesId: FloraSpeciesId,
      scaleMult = 1.0,
    ) => {
      const [x0, z0] = toWorld(u0, v0);
      const [x1, z1] = toWorld(u1, v1);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(4, Math.round(len / spacing));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        results.push({
          x: x0 + (x1 - x0) * t + (Math.random() - 0.5) * 0.12,
          z: z0 + (z1 - z0) * t + (Math.random() - 0.5) * 0.12,
          tierIdx,
          speciesId,
          scaleMult,
        });
      }
    };

    // Tier 0: Curved Golden Diadem Band (Alpine Anemones)
    const bandPts = 28;
    for (let i = 0; i <= bandPts; i++) {
      const u = -0.78 + (i / bandPts) * 1.56;
      const archLift = 0.08 * (1 - u * u);
      const [bx, bz] = toWorld(u, 0.92 - archLift);
      results.push({
        x: bx,
        z: bz,
        tierIdx: 0,
        speciesId: 'alpine-anemone',
        scaleMult: 1.15,
      });
      if (i % 2 === 0) {
        const [bx2, bz2] = toWorld(u, 0.80 - archLift);
        results.push({
          x: bx2,
          z: bz2,
          tierIdx: 0,
          speciesId: 'alpine-anemone',
          scaleMult: 1.05,
        });
      }
    }

    // Tier 1: Five-Point Royal Arches woven in Himalayan Blue Poppies ("Queen of Himalayan Flowers")
    const crownPath: [number, number][] = [
      [-0.78, 0.84],
      [-0.94, 0.24],
      [-0.45, 0.55],
      [0.0, 0.02],
      [0.45, 0.55],
      [0.94, 0.24],
      [0.78, 0.84],
    ];
    for (let i = 0; i < crownPath.length - 1; i++) {
      const [u0, v0] = crownPath[i];
      const [u1, v1] = crownPath[i + 1];
      sampleLine(u0, v0, u1, v1, 0.36, 1, 'blue-poppy', 1.12);
    }

    // Tier 2: Crown Peak Jewels (Crimson Cinquefoils) & Royal Gems (Violet Drumstick Primulas)
    const peakJewels: [number, number][] = [
      [-0.95, 0.14],
      [0.0, -0.08],
      [0.95, 0.14],
    ];
    for (const [pu, pv] of peakJewels) {
      const [px, pz] = toWorld(pu, pv);
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2;
        const rad = k === 0 ? 0 : 0.28;
        results.push({
          x: px + Math.cos(ang) * rad,
          z: pz + Math.sin(ang) * rad,
          tierIdx: 2,
          speciesId: 'cinquefoil',
          scaleMult: 1.24,
        });
      }
    }

    // Violet Primula royal band gems + central diamond fleur-de-lis
    const violetGems: [number, number][] = [
      [-0.46, 0.83],
      [0.0, 0.80],
      [0.46, 0.83],
      [0.0, 0.44],
      [-0.14, 0.52],
      [0.14, 0.52],
      [0.0, 0.60],
    ];
    for (const [gu, gv] of violetGems) {
      const [gx, gz] = toWorld(gu, gv);
      results.push({
        x: gx,
        z: gz,
        tierIdx: 2,
        speciesId: 'drumstick-primula',
        scaleMult: 1.2,
      });
    }

    // Tier 3: Sacred Brahma Kamal lotus lanterns framing the crown like alpine starlight
    const lotusHalo: [number, number][] = [
      [-1.12, 0.62],
      [-1.08, 0.92],
      [1.12, 0.62],
      [1.08, 0.92],
      [-0.5, 0.15],
      [0.5, 0.15],
    ];
    for (const [lu, lv] of lotusHalo) {
      const [lx, lz] = toWorld(lu, lv);
      results.push({
        x: lx,
        z: lz,
        tierIdx: 3,
        speciesId: 'brahma-kamal',
        scaleMult: 1.18,
      });
    }

    return results;
  };

  return {
    group,
    hotspots,
    signpostCollider,
    setBrushPoint(pos) {
      if (pos) {
        targetBrushPos.copy(pos);
        brushActive = true;
      } else {
        brushActive = false;
      }
    },
    touchMeadowAt(pos, speciesId, plantBloom) {
      // Trigger velvety outward ripple wave through surrounding flowers & grass
      windUniforms.uRippleOrigin.value.copy(pos);
      windUniforms.uRippleRadius.value = 0.15;
      windUniforms.uRippleStrength.value = 1.0;

      const tpl = bloomTemplateMap.get(speciesId);
      const swatchHex = tpl ? tpl.colorHex : 0xf4c430;
      emitShimmerBurst(pos, swatchHex);

      // Invite 4 nearest butterflies to flutter over to her touch!
      butterflyAttractPos.set(pos.x, groundHeightAt(pos.x, pos.z) + 1.05, pos.z);
      butterflyAttractTimer = 6.5;
      attractedIndices.clear();
      const sortedIdx = butterflies
        .map((b, idx) => ({ idx, d: b.group.position.distanceToSquared(butterflyAttractPos) }))
        .sort((a, b) => a.d - b.d);
      for (let i = 0; i < Math.min(4, sortedIdx.length); i++) {
        attractedIndices.add(sortedIdx[i].idx);
      }

      // Plant a real, sculpted living wildflower cluster right beneath her touch!
      if (plantBloom && tpl) {
        const bloomGroup = new THREE.Group();
        const stem = new THREE.Mesh(tpl.geos.stemGeo, tpl.stemMat);
        const petals = new THREE.Mesh(tpl.geos.petalGeo, tpl.petalMat);
        bloomGroup.add(stem, petals);
        if (speciesId !== 'alpine-rhododendron') {
          const center = new THREE.Mesh(tpl.geos.centerGeo, tpl.centerMat);
          bloomGroup.add(center);
        }
        const gy = groundHeightAt(pos.x, pos.z);
        bloomGroup.position.set(pos.x, gy - 0.02, pos.z);
        bloomGroup.rotation.y = Math.random() * Math.PI * 2;
        bloomGroup.scale.setScalar(0.01);
        group.add(bloomGroup);

        plantedBlooms.push({
          group: bloomGroup,
          age: 0,
          delay: 0,
          targetScale: 1.05 + Math.random() * 0.42,
        });
        if (plantedBlooms.length > maxPlantedBlooms) {
          const oldest = plantedBlooms.shift();
          if (oldest) group.remove(oldest.group);
        }
      }
    },
    bloomRoyalCrown(onTierBloom) {
      // Clear any previous floral crown so she can replay the cascading reveal anytime
      while (royalCrownBlooms.length > 0) {
        const old = royalCrownBlooms.pop();
        if (old) group.remove(old.group);
      }

      const samples = buildRoyalCrownSamples();
      const tierNotified = new Set<number>();

      // Send a golden breeze ripple across the center of Queen's Meadow
      const centerPos = new THREE.Vector3(-10, groundHeightAt(-10, 16.4), 16.4);
      windUniforms.uRippleOrigin.value.copy(centerPos);
      windUniforms.uRippleRadius.value = 0.2;
      windUniforms.uRippleStrength.value = 1.25;

      // Invite 10 butterflies to dance in a graceful halo above the blooming floral crown!
      butterflyAttractPos.set(-10, groundHeightAt(-10, 16.4) + 1.45, 16.4);
      butterflyAttractTimer = 12.0;
      attractedIndices.clear();
      const sortedIdx = butterflies
        .map((b, idx) => ({ idx, d: b.group.position.distanceToSquared(butterflyAttractPos) }))
        .sort((a, b) => a.d - b.d);
      for (let i = 0; i < Math.min(10, sortedIdx.length); i++) {
        attractedIndices.add(sortedIdx[i].idx);
      }

      samples.forEach((sample, idx) => {
        const tpl = bloomTemplateMap.get(sample.speciesId);
        if (!tpl) return;

        const bloomGroup = new THREE.Group();
        const stem = new THREE.Mesh(tpl.geos.stemGeo, tpl.stemMat);
        const petals = new THREE.Mesh(tpl.geos.petalGeo, tpl.petalMat);
        const center = new THREE.Mesh(tpl.geos.centerGeo, tpl.centerMat);
        bloomGroup.add(stem, petals, center);

        const gy = groundHeightAt(sample.x, sample.z);
        bloomGroup.position.set(sample.x, gy - 0.02, sample.z);
        bloomGroup.rotation.y = (idx * 1.618) % (Math.PI * 2);
        bloomGroup.scale.setScalar(0.001);
        group.add(bloomGroup);

        // Cascade gracefully tier by tier: Golden Diadem -> Blue Poppy Arches -> Crimson & Violet Jewels -> Brahma Kamal Halo
        const delay = sample.tierIdx * 0.48 + (idx % 16) * 0.02;
        const shouldNotifyTier = !tierNotified.has(sample.tierIdx);
        if (shouldNotifyTier) tierNotified.add(sample.tierIdx);

        royalCrownBlooms.push({
          group: bloomGroup,
          age: 0,
          delay,
          targetScale: (1.42 + (idx % 3) * 0.14) * sample.scaleMult,
          notified: false,
          onReveal: shouldNotifyTier
            ? () => {
                emitShimmerBurst(new THREE.Vector3(sample.x, gy, sample.z), tpl.colorHex, 28);
                onTierBloom?.(sample.tierIdx);
              }
            : idx % 5 === 0
              ? () => emitShimmerBurst(new THREE.Vector3(sample.x, gy, sample.z), tpl.colorHex, 6)
              : undefined,
        });
      });
    },
    update(elapsed, delta, windStrength, hoveredSpecies, selectedSpecies) {
      const dt = Math.min(delta, 0.05);
      windUniforms.uTime.value = elapsed;
      windUniforms.uWind.value = windStrength;

      // Smoothly damp tactile hand-brush position & strength
      const targetStr = brushActive ? 1.0 : 0.0;
      windUniforms.uTouchStrength.value = THREE.MathUtils.damp(
        windUniforms.uTouchStrength.value,
        targetStr,
        8.5,
        dt,
      );
      if (brushActive) {
        windUniforms.uTouchPos.value.lerp(targetBrushPos, 1 - Math.exp(-16 * dt));
      }

      // Propagate expanding touch ripple wave across meadow
      if (windUniforms.uRippleStrength.value > 0.005) {
        windUniforms.uRippleRadius.value += dt * 6.8;
        windUniforms.uRippleStrength.value = THREE.MathUtils.damp(
          windUniforms.uRippleStrength.value,
          0,
          1.65,
          dt,
        );
      }

      // Spring-unfurl user-planted & Royal Crown tribute wildflowers
      const updateBloomList = (list: PlantedBloom[]) => {
        for (const pb of list) {
          if (pb.age < pb.delay + 1.2) {
            pb.age += dt;
            if (pb.age < pb.delay) continue;
            if (!pb.notified) {
              pb.notified = true;
              pb.onReveal?.();
            }
            const t = Math.min(1, (pb.age - pb.delay) / 0.72);
            const elastic =
              t === 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * Math.PI * 2.5);
            pb.group.scale.setScalar(Math.max(0.01, elastic * pb.targetScale));
          }
        }
      };
      updateBloomList(plantedBlooms);
      updateBloomList(royalCrownBlooms);

      // Update luminous shimmer burst particles
      let anyBurst = false;
      for (let i = 0; i < burstMax; i++) {
        if (burstLife[i] <= 0) continue;
        anyBurst = true;
        burstLife[i] -= dt * 0.58;
        if (burstLife[i] <= 0) {
          burstPos[i * 3 + 1] = -999;
          continue;
        }
        burstVel[i * 3] += windStrength * 0.25 * dt;
        burstVel[i * 3 + 1] -= 0.72 * dt; // soft buoyancy
        burstPos[i * 3] += burstVel[i * 3] * dt;
        burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
        burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
      }
      if (anyBurst) {
        (burstGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Animate alpine butterflies (with gentle attraction toward her last touched flower!)
      if (butterflyAttractTimer > 0) {
        butterflyAttractTimer = Math.max(0, butterflyAttractTimer - dt);
      }
      const calmFactor = Math.max(0.25, 1 - (windStrength - 0.4) * 0.65);
      for (let i = 0; i < butterflies.length; i++) {
        const b = butterflies[i];
        const t = elapsed * b.speed + b.phase;
        let nx: number;
        let ny: number;
        let nz: number;

        if (butterflyAttractTimer > 0 && attractedIndices.has(i)) {
          const orbitAngle = elapsed * 1.45 + b.phase;
          const orbitR = 0.55 + (i % 3) * 0.32;
          const tx = butterflyAttractPos.x + Math.cos(orbitAngle) * orbitR;
          const tz = butterflyAttractPos.z + Math.sin(orbitAngle) * orbitR;
          const ty = butterflyAttractPos.y + Math.sin(elapsed * 3.1 + b.phase) * 0.28;
          const pull = 1 - Math.exp(-2.6 * dt);
          nx = THREE.MathUtils.lerp(b.group.position.x, tx, pull);
          ny = THREE.MathUtils.lerp(b.group.position.y, ty, pull);
          nz = THREE.MathUtils.lerp(b.group.position.z, tz, pull);
        } else {
          nx = b.center.x + Math.cos(t) * b.radius;
          nz = b.center.z + Math.sin(t * 1.35) * b.radius * 0.78;
          ny =
            groundHeightAt(nx, nz) +
            (0.65 + (b.center.y - groundHeightAt(b.center.x, b.center.z)) * calmFactor) +
            Math.sin(t * 2.7) * 0.28;
        }

        const dx = nx - b.group.position.x;
        const dz = nz - b.group.position.z;
        b.group.position.set(nx, ny, nz);
        if (dx * dx + dz * dz > 1e-7) {
          b.group.rotation.y = Math.atan2(dx, dz);
        }
        const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.85;
        b.leftWing.rotation.z = -flap;
        b.rightWing.rotation.z = flap;
      }

      // Subtle botanical focus ring feedback
      for (const h of hotspots) {
        const isSelected = h.speciesId === selectedSpecies;
        const isHovered = h.speciesId === hoveredSpecies;
        const mat = h.ring.material as THREE.MeshBasicMaterial;
        const targetOpacity = isSelected ? 0.92 : isHovered ? 0.78 : 0.36;
        mat.opacity += (targetOpacity - mat.opacity) * 0.14;
        const targetScale = isSelected ? 1.18 : isHovered ? 1.12 : 1.0;
        h.ring.scale.setScalar(h.ring.scale.x + (targetScale - h.ring.scale.x) * 0.14);
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
