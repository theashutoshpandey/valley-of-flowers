import * as THREE from 'three';

// Deterministic hash and value noise for repeatable Himalayan terrain
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * (noise2D(x * frequency, z * frequency) * 2 - 1);
    frequency *= 2.03;
    amplitude *= 0.5;
  }
  return value;
}

export function ridgedFbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amplitude = 0.55;
  let frequency = 1;
  let weight = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2D(x * frequency, z * frequency) * 2 - 1);
    n = n * n * weight;
    weight = Math.min(1, Math.max(0, n * 1.8));
    value += n * amplitude;
    frequency *= 2.07;
    amplitude *= 0.5;
  }
  return value;
}

// Pushpawati glacial stream path meandering roughly north (-Z) to south (+Z)
export function streamCenterX(z: number): number {
  return 5.5 * Math.sin(z * 0.044 + 0.3) + 2.8 * Math.cos(z * 0.021 - 0.5);
}

export function streamHalfWidth(z: number): number {
  return 2.65 + 0.55 * Math.sin(z * 0.075 + 1.1);
}

export function distanceToStream(x: number, z: number): number {
  return Math.abs(x - streamCenterX(z));
}

// Gentle natural trail segments connecting the key meadow viewpoints
const TRAIL_POINTS: [number, number][] = [
  [0, 46],
  [2, 34],
  [2, 26],
  [6, 15],
  [7.5, 4.5],
  [4.0, 2.5], // Bridge crossing
  [-4.5, 2.5],
  [-15, 7],
  [-26, 12],
];

const EAST_BRANCH_POINTS: [number, number][] = [
  [7.5, 4.5],
  [16, -2],
  [27, -14],
];

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

export function distanceToTrail(x: number, z: number): number {
  let minD = 999;
  for (let i = 0; i < TRAIL_POINTS.length - 1; i++) {
    const [ax, az] = TRAIL_POINTS[i];
    const [bx, bz] = TRAIL_POINTS[i + 1];
    const d = distToSegment(x, z, ax, az, bx, bz);
    if (d < minD) minD = d;
  }
  for (let i = 0; i < EAST_BRANCH_POINTS.length - 1; i++) {
    const [ax, az] = EAST_BRANCH_POINTS[i];
    const [bx, bz] = EAST_BRANCH_POINTS[i + 1];
    const d = distToSegment(x, z, ax, az, bx, bz);
    if (d < minD) minD = d;
  }
  return minD;
}

export const SAFE_EXPLORE_RADIUS = 50;

export function isInsideSafeZone(x: number, z: number): boolean {
  const r = Math.hypot(x, z - 4);
  if (r > SAFE_EXPLORE_RADIUS) return false;
  // Prevent stepping directly into deep stream water (except near the footbridge)
  const nearBridge = Math.abs(z - 2.5) < 2.2 && Math.abs(x - streamCenterX(2.5)) < 6.5;
  if (!nearBridge && distanceToStream(x, z) < streamHalfWidth(z) - 0.15) return false;
  return true;
}

export function waterSurfaceHeightAt(z: number): number {
  // Subtle glacial descent from north (-Z) toward south (+Z)
  return -0.58 - z * 0.014;
}

/**
 * Continuous Himalayan Valley height function.
 * Meadow basin spans radius ~52m, then rises into jagged snow-capped peaks up to 118m.
 */
export function groundHeightAt(x: number, z: number): number {
  // Gentle valley floor tilt (higher towards north/south ends, cradle in middle)
  const baseTilt = -z * 0.015;

  // Soft undulating alpine meadow hills
  const meadowUndulation =
    fbm2D(x * 0.026 + 3.1, z * 0.026 - 1.7, 3) * 2.4 +
    fbm2D(x * 0.07 - 5.2, z * 0.07 + 2.4, 2) * 0.45;

  // Subtle overlook terrace at the southern end (z ~ 46)
  const southOverlook =
    Math.exp(-((x * x) / 360 + ((z - 46) * (z - 46)) / 180)) * 6.8;

  // Western blue poppy knoll & eastern brahma kamal rise
  const poppyKnoll =
    Math.exp(-(((x + 26) * (x + 26)) / 240 + ((z - 12) * (z - 12)) / 240)) * 3.1;
  const cairnRise =
    Math.exp(-(((x - 27) * (x - 27)) / 260 + ((z + 14) * (z + 14)) / 260)) * 4.4;

  // Amphitheater mountain ring outside the meadow basin
  const radialX = x / 62;
  const radialZ = (z - 5) / 72;
  const rNorm = Math.hypot(radialX, radialZ);
  const rimStart = Math.max(0, rNorm - 0.86);
  const rimCurve = Math.pow(rimStart, 1.72) * 32;

  // Dramatic Himalayan ridges & Nilgiri Parbat peak directly to the north (-Z)
  const mountainRidges =
    rimStart > 0
      ? ridgedFbm2D(x * 0.0135 + 1.4, z * 0.0135 - 0.8, 4) *
        Math.min(1, rimStart * 1.35) *
        56
      : 0;

  // Iconic pyramidal Nilgiri Parbat silhouette in the north distance
  const nilgiriPeak =
    Math.exp(-(((x + 12) * (x + 12)) / 2800 + ((z + 155) * (z + 155)) / 2100)) *
    68;
  const ratabanPeak =
    Math.exp(-(((x - 95) * (x - 95)) / 3200 + ((z + 125) * (z + 125)) / 2600)) *
    56;
  const westPeak =
    Math.exp(-(((x + 115) * (x + 115)) / 3100 + ((z + 85) * (z + 85)) / 2900)) *
    48;

  let h =
    baseTilt +
    meadowUndulation +
    southOverlook +
    poppyKnoll +
    cairnRise +
    rimCurve +
    mountainRidges +
    nilgiriPeak +
    ratabanPeak +
    westPeak;

  // Carve Pushpawati glacial stream channel smoothly across the meadow
  if (z > -85 && z < 75) {
    const dStream = distanceToStream(x, z);
    const halfW = streamHalfWidth(z);
    const bankOuter = halfW + 4.8;
    if (dStream < bankOuter) {
      const t = Math.max(0, Math.min(1, (dStream - halfW) / (bankOuter - halfW)));
      const smooth = t * t * (3 - 2 * t);
      const bedDepth = waterSurfaceHeightAt(z) - 0.85;
      h = THREE.MathUtils.lerp(bedDepth, h, smooth);
    }
  }

  // Gently flatten the hiking trail surface for comfortable walking/VR teleport
  const dTrail = distanceToTrail(x, z);
  if (dTrail < 2.2) {
    const trailBlend = 1 - dTrail / 2.2;
    h = h - trailBlend * 0.06;
  }

  return h;
}

/**
 * Returns walkable height including the arched timber footbridge deck.
 */
export function walkableHeightAt(x: number, z: number): number {
  const bx = streamCenterX(2.5);
  const dx = x - bx;
  const dz = z - 2.5;
  if (Math.abs(dz) < 1.35 && Math.abs(dx) < 5.6) {
    const spanT = dx / 5.6; // -1..1
    const arch = Math.cos(spanT * Math.PI * 0.5) * 1.15;
    const deckBase = waterSurfaceHeightAt(2.5) + 0.95;
    return Math.max(groundHeightAt(x, z), deckBase + arch);
  }
  return groundHeightAt(x, z);
}

function createTerrainTextures(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  detailMap: THREE.CanvasTexture;
} {
  const size = 512;
  const detailCanvas = document.createElement('canvas');
  detailCanvas.width = size;
  detailCanvas.height = size;
  const dCtx = detailCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const detailImg = dCtx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Tileable periodic multi-frequency grain
      const n1 =
        Math.sin(u * Math.PI * 12 + Math.cos(v * Math.PI * 10)) * 0.25 +
        Math.cos(v * Math.PI * 16 - Math.sin(u * Math.PI * 14)) * 0.25;
      const micro = hash2(x * 0.7, y * 0.7) * 0.5;
      const grain = 0.86 + (n1 + micro) * 0.14;

      const idx = (y * size + x) * 4;
      const val = Math.min(255, Math.max(0, Math.round(grain * 240)));
      detailImg.data[idx] = val;
      detailImg.data[idx + 1] = Math.min(255, Math.round(val * 1.02));
      detailImg.data[idx + 2] = Math.round(val * 0.96);
      detailImg.data[idx + 3] = 255;

      const bVal = Math.min(255, Math.max(0, Math.round((0.5 + n1 * 0.35 + (micro - 0.25) * 0.6) * 255)));
      bumpImg.data[idx] = bVal;
      bumpImg.data[idx + 1] = bVal;
      bumpImg.data[idx + 2] = bVal;
      bumpImg.data[idx + 3] = 255;
    }
  }

  dCtx.putImageData(detailImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  const detailMap = new THREE.CanvasTexture(detailCanvas);
  detailMap.wrapS = detailMap.wrapT = THREE.RepeatWrapping;
  detailMap.repeat.set(36, 36);
  detailMap.colorSpace = THREE.SRGBColorSpace;
  detailMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(36, 36);
  bumpMap.anisotropy = maxAnisotropy;

  return { bumpMap, detailMap };
}

function createWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6f543d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const y = (i / 90) * 256;
    const tone = 82 + Math.floor(hash2(i, 4.1) * 38);
    ctx.strokeStyle = `rgb(${tone + 18}, ${tone}, ${Math.max(30, tone - 18)})`;
    ctx.lineWidth = 1.5 + hash2(i, 9.2) * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (hash2(i, 1) - 0.5) * 6, 170, y + (hash2(i, 2) - 0.5) * 6, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface TerrainSystem {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  waterMaterial: THREE.ShaderMaterial;
  update: (elapsed: number, sunDirection: THREE.Vector3, fogColor: THREE.Color, fogDensity: number, wetness: number) => void;
  dispose: () => void;
}

export function createValleyTerrain(maxAnisotropy: number): TerrainSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Main Valley & Himalayan Peaks Terrain Mesh
  const terrainSize = 460;
  const segments = 210;
  const geo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  // Palette for alpine biome zones
  const cLushMeadow = new THREE.Color(0x3a6a33);
  const cWarmMeadow = new THREE.Color(0x527a39);
  const cAlpineMoss = new THREE.Color(0x2d5533);
  const cTrailEarth = new THREE.Color(0x8c7b66);
  const cStreamCobble = new THREE.Color(0x555d60);
  const cGraniteRock = new THREE.Color(0x5f6368);
  const cDarkSlate = new THREE.Color(0x414850);
  const cGlacierSnow = new THREE.Color(0xeef4fa);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = groundHeightAt(x, z);
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  const normals = geo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = normals.getY(i); // 1 = flat, < 0.72 = steep cliff

    const patchNoise = noise2D(x * 0.055 + 8.3, z * 0.055 - 4.2);
    tmpColor.copy(cLushMeadow).lerp(cWarmMeadow, patchNoise);

    // Shaded alpine moss pockets
    const mossNoise = noise2D(x * 0.09 - 2.1, z * 0.09 + 7.4);
    tmpColor.lerp(cAlpineMoss, Math.max(0, mossNoise - 0.5) * 0.7);

    // Rocky scree on steeper slopes and higher ridges
    const steepness = THREE.MathUtils.smoothstep(1 - ny, 0.14, 0.42);
    const highAltRock = THREE.MathUtils.smoothstep(y, 12, 26);
    const rockFactor = Math.min(1, Math.max(steepness, highAltRock * 0.85));
    const rockShade = cGraniteRock.clone().lerp(cDarkSlate, patchNoise * 0.65);
    tmpColor.lerp(rockShade, rockFactor);

    // Snow-capped Himalayan peaks (snow settles more on flatter high faces)
    const snowLine = 28 + noise2D(x * 0.04, z * 0.04) * 9 - (ny - 0.6) * 14;
    const snowFactor = THREE.MathUtils.smoothstep(y, snowLine, snowLine + 12);
    tmpColor.lerp(cGlacierSnow, snowFactor * (0.72 + ny * 0.28));

    // Glacial stream cobble bed & damp gravel banks
    if (z > -85 && z < 75) {
      const dStream = distanceToStream(x, z);
      const halfW = streamHalfWidth(z);
      const cobbleFactor = 1 - THREE.MathUtils.smoothstep(dStream, halfW - 0.3, halfW + 2.2);
      tmpColor.lerp(cStreamCobble, cobbleFactor * 0.9);
    }

    // Subtle stone-pebble hiking trail
    const dTrail = distanceToTrail(x, z);
    if (dTrail < 2.1) {
      const trailFactor = 1 - THREE.MathUtils.smoothstep(dTrail, 0.85, 2.1);
      tmpColor.lerp(cTrailEarth, trailFactor * 0.78);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();

  const { bumpMap, detailMap } = createTerrainTextures(maxAnisotropy);
  disposables.push(geo, bumpMap, detailMap);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detailMap,
    bumpMap,
    bumpScale: 0.16,
    roughness: 0.9,
    metalness: 0.02,
  });
  disposables.push(terrainMat);

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'valley-terrain';
  group.add(terrainMesh);

  // 2. Pushpawati Glacial Stream Ribbon (Animated GLSL Shader)
  const riverLength = 150;
  const riverSegsZ = 140;
  const riverSegsX = 10;
  const riverGeo = new THREE.BufferGeometry();
  const rVerts: number[] = [];
  const rUvs: number[] = [];
  const rIndices: number[] = [];

  for (let iz = 0; iz <= riverSegsZ; iz++) {
    const v = iz / riverSegsZ;
    const z = -80 + v * riverLength;
    const cx = streamCenterX(z);
    const hw = streamHalfWidth(z) + 0.55;
    const wy = waterSurfaceHeightAt(z);

    for (let ix = 0; ix <= riverSegsX; ix++) {
      const u = ix / riverSegsX;
      const x = cx + (u * 2 - 1) * hw;
      rVerts.push(x, wy, z);
      rUvs.push(u, v * 28);
    }
  }

  const rowStride = riverSegsX + 1;
  for (let iz = 0; iz < riverSegsZ; iz++) {
    for (let ix = 0; ix < riverSegsX; ix++) {
      const a = iz * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      rIndices.push(a, c, b, b, c, d);
    }
  }

  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
  riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
  riverGeo.setIndex(rIndices);
  riverGeo.computeVertexNormals();
  disposables.push(riverGeo);

  const waterMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
      uFogColor: { value: new THREE.Color(0xb9d7ea) },
      uFogDensity: { value: 0.0046 },
      uRainRipple: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float wave = sin(pos.z * 1.4 - uTime * 3.8 + pos.x * 1.9) * 0.028
                   + cos(pos.z * 2.6 - uTime * 5.2 - pos.x * 1.3) * 0.016;
        pos.y += wave;
        vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uRainRipple;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Flowing glacial turquoise meltwater
        vec2 flowUv1 = vec2(vUv.x * 3.6, vUv.y * 1.8 - uTime * 0.95);
        vec2 flowUv2 = vec2(vUv.x * 6.4 + 0.5, vUv.y * 3.1 - uTime * 1.55);
        float n1 = vnoise(flowUv1);
        float n2 = vnoise(flowUv2);
        float ripple = n1 * 0.6 + n2 * 0.4;

        // Rain concentric shimmer
        float rainRing = sin(length(fract(vWorldPos.xz * 1.4) - 0.5) * 28.0 - uTime * 11.0);
        ripple += max(0.0, rainRing) * 0.18 * uRainRipple;

        vec3 normal = normalize(vec3((n1 - 0.5) * 0.45, 1.0, (n2 - 0.5) * 0.45));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);

        vec3 deepGlacial = vec3(0.09, 0.34, 0.42);
        vec3 shallowTurquoise = vec3(0.24, 0.61, 0.67);
        vec3 skyReflect = mix(vec3(0.75, 0.88, 0.96), uFogColor, 0.5);

        float edgeDist = min(vUv.x, 1.0 - vUv.x);
        vec3 waterCol = mix(shallowTurquoise, deepGlacial, smoothstep(0.05, 0.42, edgeDist));
        waterCol = mix(waterCol, skyReflect, fresnel * 0.65);

        // Specular sun glint
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 48.0) * 0.9;
        waterCol += vec3(1.0, 0.97, 0.9) * spec;

        // Glacial whitewater foam along edges and fast currents
        float bankFoam = smoothstep(0.18, 0.02, edgeDist) * (0.45 + 0.55 * n2);
        float crestFoam = smoothstep(0.74, 0.92, ripple) * 0.55;
        waterCol = mix(waterCol, vec3(0.93, 0.97, 0.99), clamp(bankFoam + crestFoam, 0.0, 0.85));

        // Exponential distance fog matching scene.fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

        float alpha = smoothstep(0.0, 0.09, edgeDist) * 0.92;
        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });
  disposables.push(waterMaterial);

  const waterMesh = new THREE.Mesh(riverGeo, waterMaterial);
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  // 3. Composite 10-Part Himalayan Timber Footbridge across the Pushpawati Stream
  const bridgeGroup = new THREE.Group();
  const bridgeZ = 2.5;
  const bridgeX = streamCenterX(bridgeZ);
  const deckBaseY = waterSurfaceHeightAt(bridgeZ) + 0.95;

  const woodTex = createWoodTexture(maxAnisotropy);
  const cedarMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.86,
    metalness: 0.02,
    color: 0xb79678,
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.92,
    metalness: 0.02,
    color: 0x6b523e,
  });
  const abutmentStoneMat = new THREE.MeshStandardMaterial({
    color: 0x696d70,
    roughness: 0.95,
    metalness: 0.04,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xc2ab82,
    roughness: 0.98,
    metalness: 0.0,
  });
  disposables.push(woodTex, cedarMat, darkTimberMat, abutmentStoneMat, ropeMat);

  // Twin arched main timber stringer beams (TubeGeometry along smooth arch)
  const spanHalf = 5.6;
  const archHeight = 1.15;
  const buildArchCurve = (zOffset: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = (i / 16) * 2 - 1;
      const px = bridgeX + t * spanHalf;
      const py = deckBaseY + Math.cos(t * Math.PI * 0.5) * archHeight - 0.16;
      pts.push(new THREE.Vector3(px, py, bridgeZ + zOffset));
    }
    return new THREE.CatmullRomCurve3(pts);
  };

  for (const zOff of [-0.95, 0.95]) {
    const beamGeo = new THREE.TubeGeometry(buildArchCurve(zOff), 24, 0.14, 8, false);
    disposables.push(beamGeo);
    const beam = new THREE.Mesh(beamGeo, darkTimberMat);
    beam.castShadow = true;
    beam.receiveShadow = true;
    bridgeGroup.add(beam);
  }

  // Dry-stacked stone abutments anchoring both ends into the banks
  const abutGeo = new THREE.BoxGeometry(1.7, 1.8, 3.1);
  disposables.push(abutGeo);
  for (const side of [-1, 1]) {
    const abut = new THREE.Mesh(abutGeo, abutmentStoneMat);
    abut.position.set(bridgeX + side * (spanHalf + 0.35), deckBaseY - 0.85, bridgeZ);
    abut.castShadow = true;
    abut.receiveShadow = true;
    bridgeGroup.add(abut);
  }

  // Arched cedar deck planks
  const plankCount = 29;
  const plankGeo = new THREE.BoxGeometry(0.32, 0.08, 2.35);
  disposables.push(plankGeo);
  for (let i = 0; i < plankCount; i++) {
    const t = (i / (plankCount - 1)) * 2 - 1;
    const px = bridgeX + t * (spanHalf - 0.15);
    const py = deckBaseY + Math.cos(t * Math.PI * 0.5) * archHeight;
    const slope = -Math.sin(t * Math.PI * 0.5) * (archHeight / spanHalf) * (Math.PI * 0.5);
    const plank = new THREE.Mesh(plankGeo, cedarMat);
    plank.position.set(px, py, bridgeZ);
    plank.rotation.z = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }

  // Timber handrail posts + curved upper and middle railings + rope lashings
  const postGeo = new THREE.CylinderGeometry(0.055, 0.068, 1.12, 8);
  const lashGeo = new THREE.TorusGeometry(0.075, 0.02, 6, 12);
  disposables.push(postGeo, lashGeo);

  for (const zSide of [-1.1, 1.1]) {
    const railPtsTop: THREE.Vector3[] = [];
    const railPtsMid: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = (i / 6) * 2 - 1;
      const px = bridgeX + t * (spanHalf - 0.35);
      const py = deckBaseY + Math.cos(t * Math.PI * 0.5) * archHeight;

      const post = new THREE.Mesh(postGeo, darkTimberMat);
      post.position.set(px, py + 0.52, bridgeZ + zSide);
      post.castShadow = true;
      bridgeGroup.add(post);

      const lash = new THREE.Mesh(lashGeo, ropeMat);
      lash.position.set(px, py + 1.0, bridgeZ + zSide);
      lash.rotation.x = Math.PI / 2;
      bridgeGroup.add(lash);

      railPtsTop.push(new THREE.Vector3(px, py + 1.02, bridgeZ + zSide));
      railPtsMid.push(new THREE.Vector3(px, py + 0.56, bridgeZ + zSide));
    }

    const topRailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPtsTop), 24, 0.045, 7, false);
    const midRailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPtsMid), 24, 0.026, 6, false);
    disposables.push(topRailGeo, midRailGeo);
    const topRail = new THREE.Mesh(topRailGeo, cedarMat);
    const midRail = new THREE.Mesh(midRailGeo, ropeMat);
    topRail.castShadow = true;
    bridgeGroup.add(topRail, midRail);
  }

  group.add(bridgeGroup);

  // 4. Trail Border Stones & Stream Cobbles (InstancedMesh)
  const cobbleGeo = new THREE.DodecahedronGeometry(0.32, 1);
  // Slightly flatten into natural river cobble
  cobbleGeo.scale(1.2, 0.58, 0.95);
  const cobbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.04,
  });
  disposables.push(cobbleGeo, cobbleMat);

  const cobbleTransforms: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3; color: THREE.Color }[] = [];
  for (let i = 0; i < 240; i++) {
    const z = -58 + (i / 240) * 116 + (hash2(i, 1.3) - 0.5) * 1.5;
    const side = i % 2 === 0 ? 1 : -1;
    const cx = streamCenterX(z);
    const hw = streamHalfWidth(z);
    const x = cx + side * (hw - 0.15 + hash2(i, 2.7) * 1.65);
    const y = groundHeightAt(x, z) + 0.04;
    const s = 0.55 + hash2(i, 5.1) * 1.55;
    const shade = 0.34 + hash2(i, 7.9) * 0.24;
    cobbleTransforms.push({
      pos: new THREE.Vector3(x, y, z),
      rot: new THREE.Euler(hash2(i, 3.1) * 0.4, hash2(i, 4.4) * Math.PI * 2, hash2(i, 6.2) * 0.4),
      scale: new THREE.Vector3(s, s * (0.75 + hash2(i, 8.1) * 0.4), s),
      color: new THREE.Color(shade, shade * 1.03, shade * 1.05),
    });
  }

  const cobbleInst = new THREE.InstancedMesh(cobbleGeo, cobbleMat, cobbleTransforms.length);
  const dummy = new THREE.Object3D();
  cobbleTransforms.forEach((item, idx) => {
    dummy.position.copy(item.pos);
    dummy.rotation.copy(item.rot);
    dummy.scale.copy(item.scale);
    dummy.updateMatrix();
    cobbleInst.setMatrixAt(idx, dummy.matrix);
    cobbleInst.setColorAt(idx, item.color);
  });
  cobbleInst.instanceMatrix.needsUpdate = true;
  if (cobbleInst.instanceColor) cobbleInst.instanceColor.needsUpdate = true;
  cobbleInst.computeBoundingSphere();
  cobbleInst.receiveShadow = true;
  group.add(cobbleInst);

  return {
    group,
    terrainMesh,
    waterMaterial,
    update(elapsed, sunDirection, fogColor, fogDensity, wetness) {
      waterMaterial.uniforms.uTime.value = elapsed;
      waterMaterial.uniforms.uSunDir.value.copy(sunDirection);
      waterMaterial.uniforms.uFogColor.value.copy(fogColor);
      waterMaterial.uniforms.uFogDensity.value = fogDensity;
      waterMaterial.uniforms.uRainRipple.value = wetness;
      // Wet rocks and damp alpine turf gain subtle specular sheen in rain
      terrainMat.roughness = THREE.MathUtils.lerp(0.91, 0.58, wetness);
      cobbleMat.roughness = THREE.MathUtils.lerp(0.86, 0.35, wetness);
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
