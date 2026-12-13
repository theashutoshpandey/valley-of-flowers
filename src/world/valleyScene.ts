import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FLORA_SPECIES, VALLEY_WAYPOINTS, WEATHER_CONFIGS, WISH_NOTES } from './floraData';
import { createValleyFlora } from './flora';
import {
  createValleyTerrain,
  distanceToStream,
  groundHeightAt,
  isInsideSafeZone,
  SAFE_EXPLORE_RADIUS,
  walkableHeightAt,
} from './terrain';
import { createWeatherSystem } from './weather';
import type {
  FloraSpeciesId,
  NavigationMode,
  TelemetrySnapshot,
  ValleySceneAPI,
  WaypointId,
  WeatherPreset,
} from './types';

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _strollPos = new THREE.Vector3();
const _strollLook = new THREE.Vector3();
const _petalDummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface ValleySceneCallbacks {
  onSelectSpecies: (speciesId: FloraSpeciesId | null) => void;
  onHoverSpecies: (speciesId: FloraSpeciesId | null) => void;
  onHoverSignpost: (hovered: boolean) => void;
  onSignpostClick: () => void;
  onHoverWishNote: (noteId: string | null) => void;
  onSelectWishNote: (noteId: string) => void;
  onFlowerTouched: (speciesId: FloraSpeciesId, softBrush: boolean, planted: boolean) => void;
  onFootstep: () => void;
  onWaypointChange: (waypointId: WaypointId | null) => void;
  onStrollChange: (active: boolean) => void;
  onTelemetry: (telemetry: TelemetrySnapshot) => void;
  onGlidePulse: () => void;
  onContextLost: (lost: boolean) => void;
}

export function mountValleyScene(
  container: HTMLElement,
  callbacks: ValleySceneCallbacks,
): ValleySceneAPI {
  const isSoftwareGl = detectSoftwareGl();

  const scene = new THREE.Scene();

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 450);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Studio Environment Reflection (RoomEnvironment via PMREMGenerator)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmremGenerator.dispose();

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Build world subsystems
  const terrain = createValleyTerrain(maxAniso);
  scene.add(terrain.group);

  const flora = createValleyFlora(maxAniso);
  scene.add(flora.group);

  const weather = createWeatherSystem(scene, isSoftwareGl);

  // Gentle drifting wildflower petals carried on the mountain breeze
  const petalCount = 110;
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.bezierCurveTo(0.03, 0.025, 0.032, 0.075, 0, 0.09);
  petalShape.bezierCurveTo(-0.032, 0.075, -0.03, 0.025, 0, 0);
  const petalGeo = new THREE.ShapeGeometry(petalShape, 6);
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const driftingPetals = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
  driftingPetals.frustumCulled = false;

  const petalPalette = [
    new THREE.Color(0xf7b2cc), // rhododendron blush
    new THREE.Color(0x90beff), // blue poppy sky
    new THREE.Color(0xffe17d), // alpine anemone gold
    new THREE.Color(0xfff5e4), // ivory brahma kamal
    new THREE.Color(0xc5a8f7), // primula lavender
  ];
  const petalSeeds: {
    x: number;
    y: number;
    z: number;
    speedX: number;
    fallSpeed: number;
    phase: number;
    scale: number;
  }[] = [];

  for (let i = 0; i < petalCount; i++) {
    const px = (Math.random() - 0.5) * 64;
    const pz = (Math.random() - 0.5) * 64 + 6;
    const py = walkableHeightAt(px, pz) + 0.5 + Math.random() * 6.5;
    petalSeeds.push({
      x: px,
      y: py,
      z: pz,
      speedX: 0.45 + Math.random() * 0.65,
      fallSpeed: 0.16 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
      scale: 0.65 + Math.random() * 0.8,
    });
    driftingPetals.setColorAt(i, petalPalette[i % petalPalette.length]);
  }
  if (driftingPetals.instanceColor) driftingPetals.instanceColor.needsUpdate = true;
  scene.add(driftingPetals);

  // Smooth Closed Scenic Stroll Path through the Heart of the Valley
  const strollPoints = [
    [2, 26],
    [6.5, 13],
    [7.2, 3.2],
    [2.5, 2.5], // Crosses timber footbridge over Pushpawati stream
    [-5.5, 3.2],
    [-19, 9], // Past Himalayan Blue Poppy slope
    [-14, -7], // Near Alpine Rhododendrons
    [2, -16], // Northern meadow facing Nilgiri Parbat
    [21, -12], // Past Brahma Kamal & fluttering prayer flags
    [18, 6],
    [10, 20],
  ].map(([x, z]) => new THREE.Vector3(x, walkableHeightAt(x, z) + 2.1, z));

  const strollCurve = new THREE.CatmullRomCurve3(strollPoints, true, 'catmullrom', 0.5);

  // Hidden Glowing Wish Stones tucked across the valley (click to reveal sweet notes)
  const wishStoneGroup = new THREE.Group();
  const wishStoneGeo = new THREE.DodecahedronGeometry(0.28, 1);
  const wishStoneMat = new THREE.MeshStandardMaterial({
    color: 0x677074,
    roughness: 0.86,
    metalness: 0.05,
  });
  const wishOrbGeo = new THREE.OctahedronGeometry(0.11, 1);
  const wishOrbMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffb84d,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const wishRingGeo = new THREE.RingGeometry(0.18, 0.23, 24);
  wishRingGeo.rotateX(-Math.PI / 2);
  const wishRingMat = new THREE.MeshBasicMaterial({
    color: 0xf9d884,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wishColliderGeo = new THREE.SphereGeometry(0.72, 8, 8);
  const wishColliderMat = new THREE.MeshBasicMaterial({ visible: false });

  const wishNodes: {
    id: string;
    orb: THREE.Mesh;
    ring: THREE.Mesh;
    baseY: number;
    phase: number;
    pos: THREE.Vector3;
  }[] = [];
  const wishColliders: THREE.Object3D[] = [];

  WISH_NOTES.forEach((note, idx) => {
    const [wx, wz] = note.coords;
    const wy = groundHeightAt(wx, wz);

    const holder = new THREE.Group();
    holder.position.set(wx, wy, wz);

    const stone = new THREE.Mesh(wishStoneGeo, wishStoneMat);
    stone.scale.set(1.25, 0.72, 1.08);
    stone.position.y = 0.14;
    stone.rotation.y = idx * 1.1;
    stone.castShadow = true;
    stone.receiveShadow = true;

    const orb = new THREE.Mesh(wishOrbGeo, wishOrbMat);
    orb.position.y = 0.62;

    const ring = new THREE.Mesh(wishRingGeo, wishRingMat);
    ring.position.y = 0.32;

    const collider = new THREE.Mesh(wishColliderGeo, wishColliderMat);
    collider.position.y = 0.52;
    collider.layers.set(1);
    collider.userData = { type: 'wish-stone', noteId: note.id };

    holder.add(stone, orb, ring, collider);
    wishStoneGroup.add(holder);
    wishColliders.push(collider);
    wishNodes.push({
      id: note.id,
      orb,
      ring,
      baseY: 0.62,
      phase: idx * 1.7,
      pos: new THREE.Vector3(wx, wy + 0.5, wz),
    });
  });
  scene.add(wishStoneGroup);

  // Raycasters
  const raycaster = new THREE.Raycaster();
  const hotspotRaycaster = new THREE.Raycaster();
  hotspotRaycaster.layers.set(1);
  const interactiveColliders: THREE.Object3D[] = [
    ...flora.hotspots.map((h) => h.collider),
    flora.signpostCollider,
    ...wishColliders,
  ];

  // State
  let navMode: NavigationMode = 'orbit';
  let strollActive = false;
  let strollProgress = 0;
  let currentWeatherPreset: WeatherPreset = 'sunny';
  let hoveredSpecies: FloraSpeciesId | null = null;
  let hoveredSignpost = false;
  let hoveredWishNoteId: string | null = null;
  let selectedSpecies: FloraSpeciesId | null = null;

  // OrbitControls for effortless desktop & mobile touch exploration
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.055;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = 0.18;
  controls.minDistance = 1.8;
  controls.maxDistance = 72;
  controls.panSpeed = 0.72;

  // Initial scenic vista: Pushpawati Meadow looking north toward Nilgiri Parbat & footbridge
  const initialWp = VALLEY_WAYPOINTS[0];
  const initGroundY = walkableHeightAt(initialWp.position[0], initialWp.position[2]);
  camera.position.set(initialWp.position[0], initGroundY + 2.35, initialWp.position[2]);
  controls.target.set(initialWp.lookAt[0], initialWp.lookAt[1], initialWp.lookAt[2]);
  controls.update();

  // First-person Walk Mode look & motion state
  const walkEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  let isDraggingLook = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let walkDistAccum = 0;
  let walkBobPhase = 0;
  let virtualMoveFwd = 0;
  let virtualMoveStrafe = 0;
  const pressedKeys: Record<string, boolean> = {};

  // Smooth damped camera transition state
  const camTransition = {
    active: false,
    destPos: new THREE.Vector3(),
    destTarget: new THREE.Vector3(),
  };

  function stopAutoMotion() {
    camTransition.active = false;
    if (strollActive) {
      strollActive = false;
      callbacks.onStrollChange(false);
    }
  }

  controls.addEventListener('start', stopAutoMotion);

  // Pointer & touch interactions
  const pointer = new THREE.Vector2();
  let lastHoverCheck = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let lookPointerId: number | null = null;
  let tapPointerId: number | null = null;

  const updatePointerNdc = (e: PointerEvent | MouseEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const raycastMeadowPoint = (e: PointerEvent | MouseEvent): THREE.Vector3 | null => {
    updatePointerNdc(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(terrain.terrainMesh, false);
    if (hits.length === 0) return null;
    const pt = hits[0].point;
    if (Math.hypot(pt.x, pt.z - 4) > SAFE_EXPLORE_RADIUS + 8) return null;
    return pt;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (navMode === 'walk' && isDraggingLook && e.pointerId === lookPointerId) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      walkEuler.y -= dx * 0.0044;
      walkEuler.x = THREE.MathUtils.clamp(walkEuler.x - dy * 0.004, -Math.PI * 0.36, Math.PI * 0.36);
      camera.quaternion.setFromEuler(walkEuler);
      return;
    }

    // Skip hover raycasting on touch pointers to save mobile GPU/CPU
    if (e.pointerType === 'touch') return;

    const now = performance.now();
    if (now - lastHoverCheck < 36) return;
    lastHoverCheck = now;

    // Gentle passive meadow grass parting under cursor
    const groundPt = raycastMeadowPoint(e);
    flora.setBrushPoint(groundPt);

    // Check botanical species hotspots, carved valley signpost, & hidden wish stones hover
    hotspotRaycaster.setFromCamera(pointer, camera);
    const hits = hotspotRaycaster.intersectObjects(interactiveColliders, false);
    const hitData = hits.length > 0 ? hits[0].object.userData : null;
    const nextHoverSign = hitData?.type === 'royal-signpost';
    const nextHoverWish = hitData?.type === 'wish-stone' ? (hitData.noteId as string) : null;
    const nextHover =
      hitData?.type === 'flora-hotspot' ? (hitData.speciesId as FloraSpeciesId) : null;

    if (nextHoverSign !== hoveredSignpost) {
      hoveredSignpost = nextHoverSign;
      callbacks.onHoverSignpost(nextHoverSign);
    }

    if (nextHoverWish !== hoveredWishNoteId) {
      hoveredWishNoteId = nextHoverWish;
      callbacks.onHoverWishNote(nextHoverWish);
    }

    const anyInteractive = Boolean(nextHover || nextHoverSign || nextHoverWish);
    if (nextHover !== hoveredSpecies || nextHoverSign || nextHoverWish) {
      if (nextHover !== hoveredSpecies) {
        hoveredSpecies = nextHover;
        callbacks.onHoverSpecies(nextHover);
      }
      renderer.domElement.style.cursor = anyInteractive
        ? 'pointer'
        : navMode === 'walk'
          ? 'grab'
          : 'default';
    } else if (!anyInteractive) {
      renderer.domElement.style.cursor = navMode === 'walk' ? 'grab' : 'default';
    }
  };

  const onPointerLeave = () => {
    flora.setBrushPoint(null);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.target !== renderer.domElement) return;
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    tapPointerId = e.pointerId;
    if (navMode === 'walk' && lookPointerId === null) {
      isDraggingLook = true;
      lookPointerId = e.pointerId;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      stopAutoMotion();
      renderer.domElement.style.cursor = 'grabbing';
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (navMode === 'walk' && e.pointerId === lookPointerId) {
      isDraggingLook = false;
      lookPointerId = null;
      renderer.domElement.style.cursor =
        hoveredSpecies || hoveredSignpost || hoveredWishNoteId ? 'pointer' : 'grab';
    }

    if (e.pointerId !== tapPointerId) return;
    tapPointerId = null;
    if (e.target !== renderer.domElement) return;

    const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (moved > 10) return;

    updatePointerNdc(e);
    // Check if clicking the carved cedar signpost, a hidden wish stone, or a featured wildflower patch
    hotspotRaycaster.setFromCamera(pointer, camera);
    const hits = hotspotRaycaster.intersectObjects(interactiveColliders, false);
    if (hits.length > 0) {
      const hitData = hits[0].object.userData;
      if (hitData?.type === 'royal-signpost') {
        callbacks.onSignpostClick();
        return;
      }
      if (hitData?.type === 'wish-stone') {
        const noteId = hitData.noteId as string;
        const node = wishNodes.find((w) => w.id === noteId);
        if (node) {
          flora.touchMeadowAt(node.pos, 'blue-poppy', false);
        }
        callbacks.onSelectWishNote(noteId);
        return;
      }
      const spId = hitData.speciesId as FloraSpeciesId;
      selectedSpecies = spId;
      const hotspot = flora.hotspots.find((h) => h.speciesId === spId);
      if (hotspot) {
        flora.touchMeadowAt(hotspot.position, spId, false);
      }
      callbacks.onSelectSpecies(spId);
      callbacks.onFlowerTouched(spId, false, false);
    }
  };

  const onDoubleClick = (e: MouseEvent) => {
    const pt = raycastMeadowPoint(e);
    if (!pt || !isInsideSafeZone(pt.x, pt.z)) return;

    stopAutoMotion();
    const gy = walkableHeightAt(pt.x, pt.z);
    if (navMode === 'walk') {
      camTransition.destPos.set(pt.x, gy + 1.65, pt.z);
      camera.getWorldDirection(_dir);
      camTransition.destTarget.copy(camTransition.destPos).addScaledVector(_dir, 5);
    } else {
      _v1.subVectors(camera.position, controls.target);
      const dist = THREE.MathUtils.clamp(_v1.length(), 5.5, 16);
      _v1.normalize().multiplyScalar(dist);
      camTransition.destTarget.set(pt.x, gy + 1.15, pt.z);
      camTransition.destPos.set(pt.x + _v1.x, Math.max(gy + 1.75, pt.y + _v1.y), pt.z + _v1.z);
    }
    camTransition.active = true;
    callbacks.onWaypointChange(null);
    callbacks.onGlidePulse();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    pressedKeys[e.code] = true;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      stopAutoMotion();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    pressedKeys[e.code] = false;
  };

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    callbacks.onContextLost(true);
  };
  const onContextRestored = () => {
    callbacks.onContextLost(false);
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerleave', onPointerLeave);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  renderer.domElement.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Main Animation Loop (with software-WebGL sync fence pacing)
  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let lastTelemetryEmit = 0;

  const stepFrame = () => {
    const now = performance.now();
    const delta = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    elapsed += delta;

    // 1. Guided Scenic Stroll along the closed valley loop
    if (strollActive) {
      strollProgress = (strollProgress + delta * 0.014) % 1;
      strollCurve.getPointAt(strollProgress, _strollPos);
      strollCurve.getPointAt((strollProgress + 0.024) % 1, _strollLook);
      const groundY = walkableHeightAt(_strollPos.x, _strollPos.z);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _strollPos.x, 3.2, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, groundY + 1.95, 3.2, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _strollPos.z, 3.2, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _strollLook.x, 3.2, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _strollLook.y - 0.2, 3.2, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _strollLook.z, 3.2, delta);
      camera.lookAt(controls.target);
    } else {
      // 2. Smooth damped waypoint / specimen transitions
      if (camTransition.active) {
        const dampRate = 3.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransition.destPos.x, dampRate, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransition.destPos.y, dampRate, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransition.destPos.z, dampRate, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransition.destTarget.x, dampRate, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransition.destTarget.y, dampRate, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransition.destTarget.z, dampRate, delta);

        if (navMode === 'walk') {
          camera.lookAt(controls.target);
          walkEuler.setFromQuaternion(camera.quaternion, 'YXZ');
        }

        if (
          camera.position.distanceToSquared(camTransition.destPos) < 0.04 &&
          controls.target.distanceToSquared(camTransition.destTarget) < 0.04
        ) {
          camTransition.active = false;
        }
      }

      if (navMode === 'orbit') {
        controls.enabled = true;
        controls.enableRotate = true;
        controls.enablePan = true;
        controls.update();

        const floorY = walkableHeightAt(camera.position.x, camera.position.z) + 0.85;
        if (camera.position.y < floorY) {
          camera.position.y = floorY;
        }
        const r = Math.hypot(controls.target.x, controls.target.z - 4);
        if (r > SAFE_EXPLORE_RADIUS) {
          const scale = SAFE_EXPLORE_RADIUS / r;
          controls.target.x *= scale;
          controls.target.z = 4 + (controls.target.z - 4) * scale;
        }
      } else {
        // First-person Meadow Walk Mode (WASD / Arrow keys OR Mobile Walk Pad + drag-to-look + footsteps)
        controls.enabled = false;
        const keyFwd =
          (pressedKeys['KeyW'] || pressedKeys['ArrowUp'] ? 1 : 0) -
          (pressedKeys['KeyS'] || pressedKeys['ArrowDown'] ? 1 : 0);
        const keyStrafe =
          (pressedKeys['KeyD'] || pressedKeys['ArrowRight'] ? 1 : 0) -
          (pressedKeys['KeyA'] || pressedKeys['ArrowLeft'] ? 1 : 0);
        const moveFwd = THREE.MathUtils.clamp(keyFwd + virtualMoveFwd, -1, 1);
        const moveStrafe = THREE.MathUtils.clamp(keyStrafe + virtualMoveStrafe, -1, 1);

        let movedDist = 0;
        const isSprinting = Boolean(pressedKeys['ShiftLeft'] || pressedKeys['ShiftRight']);

        if (Math.abs(moveFwd) > 0.02 || Math.abs(moveStrafe) > 0.02) {
          camera.getWorldDirection(_dir);
          _dir.y = 0;
          if (_dir.lengthSq() > 0.0001) _dir.normalize();
          _v1.set(-_dir.z, 0, _dir.x); // right vector

          let stepX = _dir.x * moveFwd + _v1.x * moveStrafe;
          let stepZ = _dir.z * moveFwd + _v1.z * moveStrafe;
          const stepLen = Math.hypot(stepX, stepZ);
          if (stepLen > 1) {
            stepX /= stepLen;
            stepZ /= stepLen;
          }

          const speed = isSprinting ? 6.8 : 3.9;
          const nx = camera.position.x + stepX * speed * delta;
          const nz = camera.position.z + stepZ * speed * delta;
          if (isInsideSafeZone(nx, nz)) {
            movedDist = Math.hypot(nx - camera.position.x, nz - camera.position.z);
            camera.position.x = nx;
            camera.position.z = nz;
          }
        }

        const strideLength = isSprinting ? 2.15 : 1.75;
        if (movedDist > 0.0005) {
          walkDistAccum += movedDist;
          walkBobPhase += (movedDist / strideLength) * Math.PI;
          if (walkDistAccum >= strideLength) {
            walkDistAccum -= strideLength;
            callbacks.onFootstep();
          }
        } else {
          // Prime slightly so the first step plays promptly on movement start
          walkDistAccum = Math.max(walkDistAccum, strideLength * 0.72);
        }

        const bobOffset = movedDist > 0.0005 ? Math.abs(Math.sin(walkBobPhase)) * 0.045 : 0;
        const targetEyeY = walkableHeightAt(camera.position.x, camera.position.z) + 1.65 + bobOffset;
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetEyeY, 12, delta);
      }
    }

    // Gently bob & glow hidden Wish Stones across the valley
    for (const w of wishNodes) {
      w.orb.position.y = w.baseY + Math.sin(elapsed * 2.1 + w.phase) * 0.07;
      w.orb.rotation.y = elapsed * 0.9 + w.phase;
      const pulse = 1 + Math.sin(elapsed * 2.4 + w.phase) * 0.14;
      w.ring.scale.setScalar(pulse);
    }

    // Update drifting wildflower petals in the breeze
    const wind = weather.currentWindStrength;
    for (let i = 0; i < petalCount; i++) {
      const p = petalSeeds[i];
      p.x += p.speedX * wind * delta * 1.4;
      p.y -= p.fallSpeed * delta;
      p.z += Math.sin(elapsed * 0.7 + p.phase) * 0.35 * delta;

      const groundY = walkableHeightAt(p.x, p.z);
      if (p.y < groundY + 0.1 || p.x > 36) {
        p.x = -34 + Math.random() * 52;
        p.z = -24 + Math.random() * 58;
        p.y = walkableHeightAt(p.x, p.z) + 4.5 + Math.random() * 3.5;
      }

      _petalDummy.position.set(p.x, p.y, p.z);
      _petalDummy.rotation.set(
        elapsed * 1.2 + p.phase,
        elapsed * 0.8 + p.phase * 1.3,
        Math.sin(elapsed * 1.9 + p.phase) * 0.9,
      );
      _petalDummy.scale.setScalar(p.scale);
      _petalDummy.updateMatrix();
      driftingPetals.setMatrixAt(i, _petalDummy.matrix);
    }
    driftingPetals.instanceMatrix.needsUpdate = true;

    // Update world subsystems
    _v2.copy(camera.position);
    weather.update(elapsed, delta, _v2, renderer, scene);
    terrain.update(elapsed, weather.sunDirection, weather.fogColor, weather.currentFogDensity, weather.currentWetness);
    flora.update(elapsed, delta, weather.currentWindStrength, hoveredSpecies, selectedSpecies);

    renderer.render(scene, camera);

    // Emit lightweight HUD telemetry ~4x/s
    if (now - lastTelemetryEmit > 240) {
      lastTelemetryEmit = now;
      camera.getWorldDirection(_dir);
      const heading = ((Math.atan2(_dir.x, -_dir.z) * 180) / Math.PI + 360) % 360;
      const elev = Math.round(3658 + (walkableHeightAt(_v2.x, _v2.z) - 1.2) * 8.5);
      callbacks.onTelemetry({
        elevationM: elev,
        headingDeg: Math.round(heading),
        distanceToStreamM: Math.round(distanceToStream(_v2.x, _v2.z)),
        windKmh: WEATHER_CONFIGS[currentWeatherPreset].windKmh,
      });
    }
  };

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    stepFrame();
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }
  tick();

  return {
    setWeather(preset) {
      currentWeatherPreset = preset;
      weather.setPreset(preset);
    },
    goToWaypoint(id) {
      const wp = VALLEY_WAYPOINTS.find((w) => w.id === id);
      if (!wp) return;
      stopAutoMotion();
      const gy = walkableHeightAt(wp.position[0], wp.position[2]);
      const eyeOffset = navMode === 'walk' ? 1.65 : id === 'summit-overlook' ? 4.2 : 2.35;
      camTransition.destPos.set(wp.position[0], gy + eyeOffset, wp.position[2]);
      camTransition.destTarget.set(wp.lookAt[0], wp.lookAt[1], wp.lookAt[2]);
      camTransition.active = true;
      callbacks.onWaypointChange(id);
      callbacks.onGlidePulse();
    },
    focusSpecies(id) {
      const sp = FLORA_SPECIES[id];
      if (!sp) return;
      stopAutoMotion();
      selectedSpecies = id;
      const [sx, sz] = sp.sampleCoords;
      const sy = groundHeightAt(sx, sz);
      camTransition.destTarget.set(sx, sy + 0.52, sz);
      camTransition.destPos.set(sx + 2.4, sy + 1.75, sz + 2.9);
      camTransition.active = true;
      flora.touchMeadowAt(new THREE.Vector3(sx, sy, sz), id, false);
      callbacks.onSelectSpecies(id);
      callbacks.onFlowerTouched(id, false, false);
    },
    setNavigationMode(mode) {
      if (navMode === mode) return;
      stopAutoMotion();
      navMode = mode;
      virtualMoveFwd = 0;
      virtualMoveStrafe = 0;
      if (mode === 'walk') {
        walkEuler.setFromQuaternion(camera.quaternion, 'YXZ');
        renderer.domElement.style.cursor = 'grab';
      } else {
        camera.getWorldDirection(_dir);
        controls.target.copy(camera.position).addScaledVector(_dir, 9);
        controls.update();
        renderer.domElement.style.cursor = 'default';
      }
    },
    setVirtualMove(fwd, strafe) {
      virtualMoveFwd = THREE.MathUtils.clamp(fwd, -1, 1);
      virtualMoveStrafe = THREE.MathUtils.clamp(strafe, -1, 1);
      if (Math.abs(fwd) > 0.05 || Math.abs(strafe) > 0.05) {
        stopAutoMotion();
      }
    },
    setStrollActive(active) {
      strollActive = active;
      if (active) {
        camTransition.active = false;
        callbacks.onWaypointChange(null);
      }
      callbacks.onStrollChange(active);
    },
    triggerRoyalCrownBloom() {
      stopAutoMotion();
      if (navMode === 'walk') {
        navMode = 'orbit';
        renderer.domElement.style.cursor = 'default';
      }
      const centerX = -10.0;
      const centerZ = 16.4;
      const centerY = groundHeightAt(centerX, centerZ);
      const camZ = 28.4;
      const camY = groundHeightAt(centerX, camZ) + 10.4;

      camTransition.destPos.set(centerX, camY, camZ);
      camTransition.destTarget.set(centerX, centerY + 0.25, centerZ - 0.5);
      camTransition.active = true;
      callbacks.onWaypointChange('meadow');

      const tierVoices: FloraSpeciesId[] = [
        'alpine-anemone',
        'blue-poppy',
        'cinquefoil',
        'brahma-kamal',
      ];
      flora.bloomRoyalCrown((tierIdx) => {
        const sp = tierVoices[tierIdx % tierVoices.length];
        callbacks.onFlowerTouched(sp, false, false);
      });
    },
    capturePostcard() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    resetView() {
      stopAutoMotion();
      selectedSpecies = null;
      callbacks.onSelectSpecies(null);
      const wp = VALLEY_WAYPOINTS[0];
      const gy = walkableHeightAt(wp.position[0], wp.position[2]);
      camTransition.destPos.set(wp.position[0], gy + 2.35, wp.position[2]);
      camTransition.destTarget.set(wp.lookAt[0], wp.lookAt[1], wp.lookAt[2]);
      camTransition.active = true;
      callbacks.onWaypointChange(wp.id);
    },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);

      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      controls.dispose();
      terrain.dispose();
      flora.dispose();
      weather.dispose();
      wishStoneGeo.dispose();
      wishStoneMat.dispose();
      wishOrbGeo.dispose();
      wishOrbMat.dispose();
      wishRingGeo.dispose();
      wishRingMat.dispose();
      wishColliderGeo.dispose();
      wishColliderMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      envTex.dispose();
      renderer.dispose();
    },
  };
}
