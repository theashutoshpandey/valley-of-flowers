import * as THREE from 'three';
import { WEATHER_CONFIGS } from './floraData';
import { walkableHeightAt } from './terrain';
import type { WeatherPreset } from './types';

function createSoftCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft overlapping radial mist puffs
  const puffs = [
    [128, 128, 112, 0.34],
    [82, 134, 78, 0.28],
    [176, 132, 74, 0.26],
    [118, 98, 68, 0.24],
    [152, 152, 62, 0.22],
  ];
  for (const [cx, cy, r, a] of puffs) {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, `rgba(244, 249, 252, ${a})`);
    grad.addColorStop(0.55, `rgba(235, 243, 248, ${a * 0.45})`);
    grad.addColorStop(1, 'rgba(235, 243, 248, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface WeatherSystem {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  sunDirection: THREE.Vector3;
  fogColor: THREE.Color;
  currentWindStrength: number;
  currentWetness: number;
  currentFogDensity: number;
  setPreset: (preset: WeatherPreset) => void;
  update: (elapsed: number, delta: number, viewerPos: THREE.Vector3, renderer: THREE.WebGLRenderer, scene: THREE.Scene) => void;
  dispose: () => void;
}

export function createWeatherSystem(scene: THREE.Scene, isSoftwareGl: boolean): WeatherSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const initial = WEATHER_CONFIGS.sunny;
  let targetConfig = initial;

  const sunDirection = new THREE.Vector3();
  const fogColor = new THREE.Color(initial.fogColor);
  const currentSkyTop = new THREE.Color(initial.skyTop);
  const currentSkyHorizon = new THREE.Color(initial.skyHorizon);
  const currentSunGlow = new THREE.Color(initial.skySunGlow);
  const targetColorTmp = new THREE.Color();

  let currentSunElev = initial.sunElevation;
  let currentSunAzim = initial.sunAzimuth;
  let currentCloudCov = initial.cloudCoverage;
  let currentMistOpacity = initial.mistOpacity;
  let currentRain = initial.rainIntensity;
  let currentPollen = initial.pollenOpacity;
  let currentWindStrength = initial.windStrength;
  let currentFogDensity = initial.fogDensity;
  let currentExposure = initial.exposure;
  let currentNightFactor = 0;
  let currentLanternGlow = 0;
  let targetPreset: WeatherPreset = 'sunny';

  // 1. Lights: Warm Directional Key Sun + Cool Sky/Meadow Hemisphere Fill
  const sunLight = new THREE.DirectionalLight(initial.sunColor, initial.sunIntensity);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const d = 64;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  sunLight.target.position.set(0, 0, 0);
  scene.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    initial.hemiSky,
    initial.hemiGround,
    initial.hemiIntensity,
  );
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  // Horizon-matched exponential fog
  const fog = new THREE.FogExp2(initial.fogColor, initial.fogDensity);
  scene.fog = fog;
  scene.background = fogColor;

  // 2. Procedural Atmospheric Himalayan Sky Dome (ShaderMaterial)
  const skyGeo = new THREE.SphereGeometry(320, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5) },
      uTopColor: { value: currentSkyTop.clone() },
      uHorizonColor: { value: currentSkyHorizon.clone() },
      uSunGlowColor: { value: currentSunGlow.clone() },
      uCloudCoverage: { value: initial.cloudCoverage },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform float uCloudCoverage;
      varying vec3 vWorldDir;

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
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth atmospheric gradient
        float horizonCurve = pow(1.0 - h, 2.35);
        vec3 sky = mix(uTopColor, uHorizonColor, horizonCurve);

        // Sun disc & Mie atmospheric scattering halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * 0.42 + pow(sunDot, 160.0) * 0.9;
        float sunDisc = smoothstep(0.9982, 0.9994, sunDot);
        sky += uSunGlowColor * (halo * (1.0 - uCloudCoverage * 0.6) + sunDisc * (1.0 - uCloudCoverage * 0.85));

        // Drifting high-altitude Himalayan cloud veil
        if (dir.y > 0.01) {
          vec2 cloudUv = dir.xz / (dir.y + 0.28) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float c = fbm(cloudUv);
          float threshold = mix(0.68, 0.22, uCloudCoverage);
          float cloudMask = smoothstep(threshold, threshold + 0.34, c) * smoothstep(0.01, 0.22, dir.y);
          vec3 cloudLit = mix(uHorizonColor * 0.96, uSunGlowColor, 0.35 + pow(sunDot, 4.0) * 0.35);
          vec3 cloudShadow = mix(uTopColor, uHorizonColor, 0.6) * 0.88;
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.35, 0.82, c));
          sky = mix(sky, cloudCol, cloudMask * 0.78);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  group.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 3. Drifting Low-Lying Valley Mist Ribbons
  const mistTex = createSoftCloudTexture();
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    color: 0xe6eff4,
    transparent: true,
    opacity: initial.mistOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistGeo = new THREE.PlaneGeometry(42, 14);
  disposables.push(mistTex, mistMat, mistGeo);

  const mistSheets: { mesh: THREE.Mesh; baseX: number; baseZ: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(mistGeo, mistMat);
    const angle = (i / 16) * Math.PI * 2;
    const rad = 28 + (i % 3) * 24;
    const bx = Math.cos(angle) * rad;
    const bz = Math.sin(angle) * rad - 8;
    const by = 4.5 + (i % 4) * 3.8;
    m.position.set(bx, by, bz);
    m.lookAt(0, by, 0);
    m.renderOrder = 4;
    group.add(m);
    mistSheets.push({
      mesh: m,
      baseX: bx,
      baseZ: bz,
      speed: 0.45 + (i % 5) * 0.16,
      phase: i * 1.3,
    });
  }

  // 4. Alpine Rainfall Streaks (LineSegments centered dynamically around viewer)
  const rainCount = 950;
  const rainPositions = new Float32Array(rainCount * 2 * 3);
  const rainSeeds = new Float32Array(rainCount * 4); // x, y, z, speed
  const rainSpread = 52;
  const rainHeight = 28;
  for (let i = 0; i < rainCount; i++) {
    rainSeeds[i * 4] = (Math.random() - 0.5) * rainSpread;
    rainSeeds[i * 4 + 1] = Math.random() * rainHeight;
    rainSeeds[i * 4 + 2] = (Math.random() - 0.5) * rainSpread;
    rainSeeds[i * 4 + 3] = 17 + Math.random() * 9;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd0e2ee,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.renderOrder = 5;
  group.add(rainLines);
  disposables.push(rainGeo, rainMat);

  // 5. Sunlit Alpine Pollen & Floating Golden Motes (soft circular bokeh glow)
  const pollenSpriteCanvas = document.createElement('canvas');
  pollenSpriteCanvas.width = 64;
  pollenSpriteCanvas.height = 64;
  const psCtx = pollenSpriteCanvas.getContext('2d')!;
  const psGrad = psCtx.createRadialGradient(32, 32, 0, 32, 32, 30);
  psGrad.addColorStop(0, 'rgba(255, 252, 232, 1)');
  psGrad.addColorStop(0.32, 'rgba(255, 240, 184, 0.72)');
  psGrad.addColorStop(0.7, 'rgba(255, 224, 140, 0.2)');
  psGrad.addColorStop(1, 'rgba(255, 224, 140, 0)');
  psCtx.fillStyle = psGrad;
  psCtx.fillRect(0, 0, 64, 64);
  const pollenTex = new THREE.CanvasTexture(pollenSpriteCanvas);
  pollenTex.colorSpace = THREE.SRGBColorSpace;

  const pollenCount = 340;
  const pollenPos = new Float32Array(pollenCount * 3);
  const pollenBase = new Float32Array(pollenCount * 3);
  for (let i = 0; i < pollenCount; i++) {
    const px = (Math.random() - 0.5) * 76;
    const py = 0.6 + Math.random() * 9;
    const pz = (Math.random() - 0.5) * 76 + 6;
    pollenBase[i * 3] = px;
    pollenBase[i * 3 + 1] = py;
    pollenBase[i * 3 + 2] = pz;
    pollenPos[i * 3] = px;
    pollenPos[i * 3 + 1] = py;
    pollenPos[i * 3 + 2] = pz;
  }
  const pollenGeo = new THREE.BufferGeometry();
  pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
  const pollenMat = new THREE.PointsMaterial({
    map: pollenTex,
    color: 0xfff3c4,
    size: 0.26,
    transparent: true,
    opacity: initial.pollenOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  pollenPoints.frustumCulled = false;
  group.add(pollenPoints);
  disposables.push(pollenTex, pollenGeo, pollenMat);

  // 6. Himalayan Starfield Dome (fades in gracefully during Starlit Night)
  const starCount = 720;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.08 + Math.random() * 0.92); // upper sky hemisphere above horizon
    const r = 285;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    map: pollenTex,
    color: 0xeaf2ff,
    size: 2.8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.visible = false;
  group.add(starPoints);
  disposables.push(starGeo, starMat);

  // 7. Glowing Golden Meadow Fireflies (drift lazily over wildflowers during Starlit Night & dusk)
  const fireflyCount = 260;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  const fireflyBase = new Float32Array(fireflyCount * 4); // x, y, z, phase
  for (let i = 0; i < fireflyCount; i++) {
    const fx = (Math.random() - 0.5) * 68;
    const fz = (Math.random() - 0.5) * 68 + 6;
    const fy = walkableHeightAt(fx, fz) + 0.35 + Math.random() * 2.8;
    fireflyBase[i * 4] = fx;
    fireflyBase[i * 4 + 1] = fy;
    fireflyBase[i * 4 + 2] = fz;
    fireflyBase[i * 4 + 3] = Math.random() * Math.PI * 2;
    fireflyPos[i * 3] = fx;
    fireflyPos[i * 3 + 1] = fy;
    fireflyPos[i * 3 + 2] = fz;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    map: pollenTex,
    color: 0xffdf78,
    size: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  fireflyPoints.frustumCulled = false;
  fireflyPoints.visible = false;
  group.add(fireflyPoints);
  disposables.push(fireflyGeo, fireflyMat);

  // 8. Sculpted Brass Footbridge Lantern Post (casts warm amber pool over the timber bridge at dusk & night)
  const bridgeLanternX = 5.95;
  const bridgeLanternZ = 3.15;
  const bridgeLanternGroundY = walkableHeightAt(bridgeLanternX, bridgeLanternZ);
  const lanternPostGroup = new THREE.Group();
  lanternPostGroup.position.set(bridgeLanternX, bridgeLanternGroundY, bridgeLanternZ);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x8f6f3b, roughness: 0.42, metalness: 0.65 });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffa638,
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });
  const postGeo = new THREE.CylinderGeometry(0.055, 0.075, 2.05, 8);
  const postMesh = new THREE.Mesh(postGeo, postMat);
  postMesh.position.y = 1.02;
  const armGeo = new THREE.BoxGeometry(0.46, 0.055, 0.055);
  const armMesh = new THREE.Mesh(armGeo, postMat);
  armMesh.position.set(-0.2, 1.96, 0);
  const capGeo = new THREE.ConeGeometry(0.14, 0.11, 6);
  const capMesh = new THREE.Mesh(capGeo, brassMat);
  capMesh.position.set(-0.38, 1.88, 0);
  const glassGeo = new THREE.CylinderGeometry(0.085, 0.072, 0.22, 6);
  const glassMesh = new THREE.Mesh(glassGeo, lanternGlassMat);
  glassMesh.position.set(-0.38, 1.73, 0);

  const bridgeLanternLight = new THREE.PointLight(0xffb454, 0, 18, 1.6);
  bridgeLanternLight.position.set(-0.38, 1.72, 0);

  lanternPostGroup.add(postMesh, armMesh, capMesh, glassMesh, bridgeLanternLight);
  group.add(lanternPostGroup);
  disposables.push(postMat, brassMat, lanternGlassMat, postGeo, armGeo, capGeo, glassGeo);

  scene.add(group);

  const updateSunVector = () => {
    const phi = THREE.MathUtils.degToRad(90 - currentSunElev);
    const theta = THREE.MathUtils.degToRad(currentSunAzim);
    sunDirection.setFromSphericalCoords(1, phi, theta).normalize();
    sunLight.position.copy(sunDirection).multiplyScalar(115);
    skyMat.uniforms.uSunDir.value.copy(sunDirection);
  };
  updateSunVector();

  return {
    group,
    sunLight,
    hemiLight,
    sunDirection,
    fogColor,
    get currentWindStrength() {
      return currentWindStrength;
    },
    get currentWetness() {
      return currentRain;
    },
    get currentFogDensity() {
      return currentFogDensity;
    },
    setPreset(preset) {
      targetPreset = preset;
      targetConfig = WEATHER_CONFIGS[preset];
    },
    update(elapsed, delta, viewerPos, renderer) {
      const dt = Math.min(delta, 0.05);
      const dampRate = 2.1;

      // Smoothly damp all atmospheric parameters
      currentSunElev = THREE.MathUtils.damp(currentSunElev, targetConfig.sunElevation, dampRate, dt);
      currentSunAzim = THREE.MathUtils.damp(currentSunAzim, targetConfig.sunAzimuth, dampRate, dt);
      currentCloudCov = THREE.MathUtils.damp(currentCloudCov, targetConfig.cloudCoverage, dampRate, dt);
      currentMistOpacity = THREE.MathUtils.damp(currentMistOpacity, targetConfig.mistOpacity, dampRate, dt);
      currentRain = THREE.MathUtils.damp(currentRain, targetConfig.rainIntensity, dampRate, dt);
      currentPollen = THREE.MathUtils.damp(currentPollen, targetConfig.pollenOpacity, dampRate, dt);
      currentWindStrength = THREE.MathUtils.damp(currentWindStrength, targetConfig.windStrength, dampRate, dt);
      currentFogDensity = THREE.MathUtils.damp(currentFogDensity, targetConfig.fogDensity, dampRate, dt);
      currentExposure = THREE.MathUtils.damp(currentExposure, targetConfig.exposure, dampRate, dt);
      currentNightFactor = THREE.MathUtils.damp(
        currentNightFactor,
        targetPreset === 'twilight' ? 1 : 0,
        1.8,
        dt,
      );
      currentLanternGlow = THREE.MathUtils.damp(
        currentLanternGlow,
        targetPreset === 'twilight' ? 1 : 0,
        2.0,
        dt,
      );

      const colorAlpha = 1 - Math.exp(-dampRate * dt);
      targetColorTmp.setHex(targetConfig.sunColor);
      sunLight.color.lerp(targetColorTmp, colorAlpha);
      sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, targetConfig.sunIntensity, dampRate, dt);

      targetColorTmp.setHex(targetConfig.hemiSky);
      hemiLight.color.lerp(targetColorTmp, colorAlpha);
      targetColorTmp.setHex(targetConfig.hemiGround);
      hemiLight.groundColor.lerp(targetColorTmp, colorAlpha);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, targetConfig.hemiIntensity, dampRate, dt);

      targetColorTmp.setHex(targetConfig.fogColor);
      fogColor.lerp(targetColorTmp, colorAlpha);
      fog.color.copy(fogColor);
      fog.density = currentFogDensity;

      targetColorTmp.setHex(targetConfig.skyTop);
      currentSkyTop.lerp(targetColorTmp, colorAlpha);
      targetColorTmp.setHex(targetConfig.skyHorizon);
      currentSkyHorizon.lerp(targetColorTmp, colorAlpha);
      targetColorTmp.setHex(targetConfig.skySunGlow);
      currentSunGlow.lerp(targetColorTmp, colorAlpha);

      renderer.toneMappingExposure = currentExposure;

      updateSunVector();
      skyMat.uniforms.uTime.value = elapsed;
      skyMat.uniforms.uTopColor.value.copy(currentSkyTop);
      skyMat.uniforms.uHorizonColor.value.copy(currentSkyHorizon);
      skyMat.uniforms.uSunGlowColor.value.copy(currentSunGlow);
      skyMat.uniforms.uCloudCoverage.value = currentCloudCov;

      // Center sky dome around viewer so horizon never shifts
      skyDome.position.copy(viewerPos);

      // Update drifting valley mist curtains
      mistMat.opacity = currentMistOpacity;
      mistMat.color.copy(fogColor).lerp(new THREE.Color(0xffffff), 0.35);
      for (const s of mistSheets) {
        s.mesh.visible = currentMistOpacity > 0.02;
        if (!s.mesh.visible) continue;
        s.mesh.position.x = s.baseX + Math.sin(elapsed * 0.08 * s.speed + s.phase) * 9.5;
        s.mesh.position.z = s.baseZ + Math.cos(elapsed * 0.06 * s.speed + s.phase) * 5.5;
      }

      // Update rain streaks dynamically around viewer
      rainLines.visible = currentRain > 0.03;
      if (rainLines.visible) {
        rainMat.opacity = currentRain * 0.46;
        const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const windTiltX = 0.24 * currentWindStrength;
        const windTiltZ = 0.08 * currentWindStrength;

        for (let i = 0; i < rainCount; i++) {
          const speed = rainSeeds[i * 4 + 3];
          let ry = rainSeeds[i * 4 + 1] - speed * dt;
          if (ry < -2) ry += rainHeight;
          rainSeeds[i * 4 + 1] = ry;

          const rx = viewerPos.x + rainSeeds[i * 4];
          const wy = viewerPos.y - 4 + ry;
          const rz = viewerPos.z + rainSeeds[i * 4 + 2];

          const baseIdx = i * 6;
          arr[baseIdx] = rx;
          arr[baseIdx + 1] = wy;
          arr[baseIdx + 2] = rz;
          arr[baseIdx + 3] = rx - windTiltX;
          arr[baseIdx + 4] = wy - 0.68;
          arr[baseIdx + 5] = rz - windTiltZ;
        }
        posAttr.needsUpdate = true;
      }

      // Update sunlit drifting pollen motes
      pollenPoints.visible = currentPollen > 0.03;
      if (pollenPoints.visible) {
        pollenMat.opacity = currentPollen * 0.68;
        const pAttr = pollenGeo.attributes.position as THREE.BufferAttribute;
        const pArr = pAttr.array as Float32Array;
        for (let i = 0; i < pollenCount; i++) {
          const bx = pollenBase[i * 3];
          const by = pollenBase[i * 3 + 1];
          const bz = pollenBase[i * 3 + 2];
          pArr[i * 3] = bx + Math.sin(elapsed * 0.45 + i * 0.7) * 1.4;
          pArr[i * 3 + 1] = by + Math.cos(elapsed * 0.52 + i * 1.1) * 0.65;
          pArr[i * 3 + 2] = bz + Math.sin(elapsed * 0.36 + i * 1.7) * 1.2;
        }
        pAttr.needsUpdate = true;
      }

      // Update Himalayan stars & twinkling sky canopy during Starlit Night
      starPoints.visible = currentNightFactor > 0.02;
      if (starPoints.visible) {
        starPoints.position.copy(viewerPos);
        starPoints.rotation.y = elapsed * 0.004;
        starMat.opacity = currentNightFactor * (0.78 + Math.sin(elapsed * 1.9) * 0.14);
      }

      // Update glowing golden fireflies hovering over the wildflowers
      fireflyPoints.visible = currentNightFactor > 0.03;
      if (fireflyPoints.visible) {
        fireflyMat.opacity = currentNightFactor * (0.72 + Math.sin(elapsed * 2.8) * 0.24);
        fireflyMat.size = 0.36 + Math.sin(elapsed * 3.1) * 0.08;
        const fAttr = fireflyGeo.attributes.position as THREE.BufferAttribute;
        const fArr = fAttr.array as Float32Array;
        for (let i = 0; i < fireflyCount; i++) {
          const bx = fireflyBase[i * 4];
          const by = fireflyBase[i * 4 + 1];
          const bz = fireflyBase[i * 4 + 2];
          const ph = fireflyBase[i * 4 + 3];
          fArr[i * 3] = bx + Math.sin(elapsed * 0.55 + ph) * 1.35;
          fArr[i * 3 + 1] = by + Math.sin(elapsed * 0.95 + ph * 1.7) * 0.45;
          fArr[i * 3 + 2] = bz + Math.cos(elapsed * 0.48 + ph * 1.3) * 1.25;
        }
        fAttr.needsUpdate = true;
      }

      // Warm candle-like flicker on the timber footbridge lantern (night only)
      const flicker = 0.92 + Math.sin(elapsed * 7.3) * 0.05 + Math.sin(elapsed * 13.1) * 0.03;
      bridgeLanternLight.intensity = currentLanternGlow * 6.2 * flicker;
      lanternGlassMat.emissiveIntensity = currentLanternGlow * 2.6 * flicker;
    },
    dispose() {
      scene.remove(group, sunLight, sunLight.target, hemiLight);
      disposables.forEach((d) => d.dispose());
    },
  };
}
