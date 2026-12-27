/* ============================================================
   hologram.js — RAONE 10-Headed Ravan Hologram (Transparent)
   ============================================================ */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const MODEL_PATH = "/ravan_head.glb";

const MOOD_PRESETS = {
  idle:      { gold: 0xf4c45d, cyan: 0x2ec8ff, auraOpacity: 0.12, coneOpacity: 0.22, ringSpeed: 0.32, particleSpeed: 0.45, hoverAmp: 0.06, hoverFreq: 1.25, stageYawRate: 0.08, lightScale: 1.0,  exposure: 1.05, turnInward: 0.0 },
  listening: { gold: 0xffde8a, cyan: 0x45e8ff, auraOpacity: 0.18, coneOpacity: 0.28, ringSpeed: 0.48, particleSpeed: 0.72, hoverAmp: 0.05, hoverFreq: 1.5,  stageYawRate: 0.04, lightScale: 1.15, exposure: 1.1,  turnInward: 0.14 },
  thinking:  { gold: 0xffb347, cyan: 0x4b8dff, auraOpacity: 0.22, coneOpacity: 0.3,  ringSpeed: 1.1,  particleSpeed: 1.25, hoverAmp: 0.075, hoverFreq: 2.1, stageYawRate: 0.16, lightScale: 1.22, exposure: 1.12, turnInward: 0.08 },
  speaking:  { gold: 0xffd166, cyan: 0x22d3ee, auraOpacity: 0.26, coneOpacity: 0.34, ringSpeed: 0.72, particleSpeed: 1.1,  hoverAmp: 0.07, hoverFreq: 2.4,  stageYawRate: 0.05, lightScale: 1.32, exposure: 1.16, turnInward: 0.32 },
  happy:     { gold: 0xffe066, cyan: 0x4ef0d6, auraOpacity: 0.22, coneOpacity: 0.3,  ringSpeed: 0.62, particleSpeed: 0.95, hoverAmp: 0.1,  hoverFreq: 2.2,  stageYawRate: 0.12, lightScale: 1.28, exposure: 1.15, turnInward: 0.18 },
  alert:     { gold: 0xff6b35, cyan: 0xffc857, auraOpacity: 0.32, coneOpacity: 0.38, ringSpeed: 1.45, particleSpeed: 1.85, hoverAmp: 0.05, hoverFreq: 4.5,  stageYawRate: 0.02, lightScale: 1.45, exposure: 1.16, turnInward: 0.28 },
  sleep:     { gold: 0x7c6f52, cyan: 0x1a567a, auraOpacity: 0.04, coneOpacity: 0.08, ringSpeed: 0.08, particleSpeed: 0.14, hoverAmp: 0.025, hoverFreq: 0.55, stageYawRate: 0.02, lightScale: 0.42, exposure: 0.78, turnInward: 0.0 },
};

let scene, camera, renderer, controls, stageGroup, headsRoot, pedestalGroup, arcsGroup, particles;
let mouthOverlay, mouthOverlayMat, pulseRing, pulseRingMat, energyDisc, lightCone, coneMat;
let goldRingMat, cyanRingMat, keyGold, rimCyan, pedestalGlowCyan, crownGlowGold;
let headInstances = [];
let orbitingArcs = [];
let speakRings = [];
let particleGeo;
let activeMood = "idle";
let pulseAge = 99, pulseValue = 0, speakEnergy = 0;
let pointerX = 0, pointerY = 0, smoothPx = 0, smoothPy = 0;
let liveGold = new THREE.Color(), liveCyan = new THREE.Color();
let liveRingSpeed = 0.32, liveParticleSpeed = 0.45, liveAuraOpacity = 0.12, liveConeOpacity = 0.22;
let liveHoverAmp = 0.06, liveHoverFreq = 1.25, liveLightScale = 1.0, liveStageYawRate = 0.08, liveTurnInward = 0;
let particleTex, energyDiscTex, mouthGlowTex, envRT = null;
let clock = new THREE.Clock();
let frameId = 0;
let PARTICLE_COUNT = 340;
let pRadii, pAngles, pSpeeds;

function createParticleSprite() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.25, "rgba(255, 240, 200, 0.85)");
  grad.addColorStop(0.6, "rgba(64, 210, 255, 0.28)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEnergyDiscTexture(anisotropy) {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cx = size / 2, cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(cx, cy, 24, cx, cy, 495);
  glow.addColorStop(0.0, "rgba(34, 211, 238, 0.42)");
  glow.addColorStop(0.45, "rgba(34, 150, 224, 0.18)");
  glow.addColorStop(0.78, "rgba(244, 196, 93, 0.18)");
  glow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  [[470, "rgba(244, 196, 93, 0.88)", 3.5],
   [440, "rgba(34, 211, 238, 0.72)", 2],
   [388, "rgba(244, 196, 93, 0.78)", 2.5],
   [318, "rgba(34, 211, 238, 0.6)", 2],
   [232, "rgba(244, 196, 93, 0.82)", 2.5],
   [136, "rgba(72, 228, 255, 0.88)", 2.5]].forEach(([r, color, width]) => {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  });

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 136, cy + Math.sin(a) * 136);
    ctx.lineTo(cx + Math.cos(a) * 440, cy + Math.sin(a) * 440);
    ctx.strokeStyle = "rgba(244, 196, 93, 0.28)"; ctx.lineWidth = 1.6; ctx.stroke();
    const nextA = (((i + 3) % 10) / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
    ctx.lineTo(cx + Math.cos(nextA) * 232, cy + Math.sin(nextA) * 232);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const major = i % 12 === 0;
    const r0 = major ? 404 : 422;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * 438, cy + Math.sin(a) * 438);
    ctx.strokeStyle = major ? "rgba(255, 224, 138, 0.92)" : "rgba(56, 189, 248, 0.56)";
    ctx.lineWidth = major ? 3 : 1.3; ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createMouthGlowTexture() {
  const w = 256, h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.46);
  grad.addColorStop(0.0, "rgba(255, 212, 102, 0.95)");
  grad.addColorStop(0.32, "rgba(218, 152, 40, 0.72)");
  grad.addColorStop(0.68, "rgba(34, 211, 238, 0.34)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.save(); ctx.scale(1, 0.48); ctx.translate(0, h * 0.54);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h); ctx.restore();
  const bar = ctx.createLinearGradient(w * 0.2, 0, w * 0.8, 0);
  bar.addColorStop(0.0, "rgba(34, 211, 238, 0)");
  bar.addColorStop(0.28, "rgba(255, 212, 102, 0.9)");
  bar.addColorStop(0.5, "rgba(255, 244, 200, 1)");
  bar.addColorStop(0.72, "rgba(34, 211, 238, 0.9)");
  bar.addColorStop(1.0, "rgba(34, 211, 238, 0)");
  ctx.fillStyle = bar; ctx.fillRect(w * 0.2, h / 2 - 4, w * 0.6, 8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLightConeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGold: { value: new THREE.Color(MOOD_PRESETS.idle.gold) },
      uCyan: { value: new THREE.Color(MOOD_PRESETS.idle.cyan) },
      uOpacity: { value: MOOD_PRESETS.idle.coneOpacity },
      uPulse: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uGold;
      uniform vec3 uCyan;
      uniform float uOpacity;
      uniform float uPulse;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float softEdge = pow(clamp(abs(dot(n, v)), 0.0, 1.0), 0.95);
        float vFade = pow(1.0 - vUv.y, 1.65);
        float rays = 0.68 + 0.32 * sin(vUv.x * 42.0 + uTime * 1.1) * sin(vUv.x * 16.0 - uTime * 0.7);
        float scan = 0.78 + 0.22 * sin(vUv.y * 28.0 - uTime * 3.2);
        vec3 col = mix(uGold, uCyan, smoothstep(0.0, 0.72, vUv.y));
        float alpha = vFade * softEdge * rays * scan * (uOpacity + uPulse * 0.22);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createAuraShellMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGold: { value: new THREE.Color(MOOD_PRESETS.idle.gold) },
      uCyan: { value: new THREE.Color(MOOD_PRESETS.idle.cyan) },
      uOpacity: { value: MOOD_PRESETS.idle.auraOpacity },
      uPulse: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uGold;
      uniform vec3 uCyan;
      uniform float uOpacity;
      uniform float uPulse;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.8);
        float scan = 0.65 + 0.35 * sin(vWorldPos.y * 22.0 - uTime * 3.0);
        float crownMix = smoothstep(1.3, 3.0, vWorldPos.y);
        vec3 col = mix(uCyan, uGold, clamp(crownMix * 0.68 + fresnel * 0.45, 0.0, 1.0));
        float alpha = fresnel * scan * (uOpacity + uPulse * 0.48);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

function createWireframeFallbackHead() {
  const group = new THREE.Group();
  group.name = "WireframeRavanFallback";

  const cyanWire = new THREE.MeshBasicMaterial({ color: 0x2ec8ff, wireframe: true, transparent: true, opacity: 0.78 });
  const goldWire = new THREE.MeshBasicMaterial({ color: 0xf4c45d, wireframe: true, transparent: true, opacity: 0.9 });

  const craniumGeo = new THREE.SphereGeometry(0.54, 16, 14);
  craniumGeo.scale(0.84, 1.08, 0.92);
  const cranium = new THREE.Mesh(craniumGeo, cyanWire);
  cranium.position.y = 0.12;
  group.add(cranium);

  const jawGeo = new THREE.CylinderGeometry(0.32, 0.18, 0.42, 12);
  const jaw = new THREE.Mesh(jawGeo, cyanWire);
  jaw.name = "Jaw";
  jaw.position.set(0, -0.34, 0.14);
  group.add(jaw);

  const noseGeo = new THREE.ConeGeometry(0.1, 0.34, 4);
  const nose = new THREE.Mesh(noseGeo, cyanWire);
  nose.rotation.x = 0.25; nose.rotation.y = Math.PI / 4;
  nose.position.set(0, 0.02, 0.48);
  group.add(nose);

  const neckGeo = new THREE.CylinderGeometry(0.28, 0.38, 0.52, 12);
  const neck = new THREE.Mesh(neckGeo, cyanWire);
  neck.position.set(0, -0.62, -0.04);
  group.add(neck);

  const crownProfile = [
    new THREE.Vector2(0.4, 0.42), new THREE.Vector2(0.5, 0.52),
    new THREE.Vector2(0.44, 0.72), new THREE.Vector2(0.34, 0.96),
    new THREE.Vector2(0.24, 1.24), new THREE.Vector2(0.1, 1.54),
    new THREE.Vector2(0.0, 1.72),
  ];
  const crownGeo = new THREE.LatheGeometry(crownProfile, 16);
  const crown = new THREE.Mesh(crownGeo, goldWire);
  crown.scale.set(0.95, 1.0, 0.9);
  group.add(crown);

  const earGeo = new THREE.TorusGeometry(0.12, 0.026, 6, 14);
  [-0.48, 0.48].forEach((x) => {
    const ear = new THREE.Mesh(earGeo, goldWire);
    ear.position.set(x, -0.04, 0.02); ear.rotation.y = Math.PI / 2;
    group.add(ear);
  });

  const eyeGeo = new THREE.SphereGeometry(0.075, 10, 8);
  eyeGeo.scale(1.3, 0.55, 0.65);
  [-0.17, 0.17].forEach((x) => {
    const eye = new THREE.Mesh(eyeGeo, goldWire);
    eye.position.set(x, 0.17, 0.43);
    group.add(eye);
  });

  const haloGeo = new THREE.TorusGeometry(0.7, 0.022, 6, 28);
  const halo = new THREE.Mesh(haloGeo, goldWire);
  halo.position.set(0, 0.42, -0.34);
  group.add(halo);

  return group;
}

function normalizeHead(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return;
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  box.getSize(size); box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = 2.05 / maxDim;
  root.scale.multiplyScalar(scale);
  root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
}

function collectMorphTargets(root) {
  const targets = [];
  root.traverse((obj) => {
    if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
      const dict = obj.morphTargetDictionary;
      Object.keys(dict).forEach((name) => {
        const lower = name.toLowerCase();
        if (lower.includes("jaw") || lower.includes("mouth") || lower.includes("open") ||
            lower.includes("viseme") || lower === "aa" || lower === "ah" || lower === "oh") {
          targets.push({ mesh: obj, index: dict[name] });
        }
      });
    }
  });
  return targets;
}

function findJawBoneOrMesh(root) {
  let jaw = null;
  root.traverse((obj) => {
    if (jaw) return;
    const n = (obj.name || "").toLowerCase();
    if (n === "jaw" || n.includes("jaw") || n.includes("mouth_lower")) jaw = obj;
  });
  return jaw;
}

function buildRoyalFan(sourceObject, isFallback) {
  headInstances = [];
  while (headsRoot.children.length > 0) headsRoot.remove(headsRoot.children[0]);

  normalizeHead(sourceObject);
  sourceObject.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(sourceObject);
  const normSize = new THREE.Vector3();
  normBox.getSize(normSize);

  const layout = [{ pos: [0, 1.98, 0.45], yaw: 0, scale: 1.35 }];

  for (let i = 1; i <= 4; i++) {
    const t = i / 4, angle = 0.14 + t * 1.16;
    layout.push({
      pos: [-Math.sin(angle) * 3.85, 1.92 - t * 0.24, 0.36 - (1 - Math.cos(angle)) * 2.8],
      yaw: -angle * 0.56, scale: 0.78 - t * 0.15,
    });
  }
  for (let i = 1; i <= 4; i++) {
    const t = i / 4, angle = 0.14 + t * 1.16;
    layout.push({
      pos: [Math.sin(angle) * 3.85, 1.92 - t * 0.24, 0.36 - (1 - Math.cos(angle)) * 2.8],
      yaw: angle * 0.56, scale: 0.78 - t * 0.15,
    });
  }
  layout.push({ pos: [0, 3.42, -1.25], yaw: 0, scale: 0.56 });

  layout.forEach((slot, index) => {
    const outer = new THREE.Group();
    outer.position.set(slot.pos[0], slot.pos[1], slot.pos[2]);
    outer.scale.setScalar(slot.scale);

    const inner = new THREE.Group();
    inner.rotation.y = slot.yaw;

    const clone = sourceObject.clone(true);
    const isCenter = index === 0;
    const auraMat = createAuraShellMaterial();

    const overlayTargets = [];
    clone.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false; child.receiveShadow = false;
        if (!isFallback) overlayTargets.push(child);
      }
    });

    overlayTargets.forEach((mesh) => {
      const auraMesh = new THREE.Mesh(mesh.geometry, auraMat);
      auraMesh.position.copy(mesh.position);
      auraMesh.rotation.copy(mesh.rotation);
      auraMesh.scale.copy(mesh.scale).multiplyScalar(1.015);
      auraMesh.renderOrder = 4;
      if (mesh.parent) mesh.parent.add(auraMesh);
    });

    const morphs = isCenter ? collectMorphTargets(clone) : [];
    const jaw = isCenter ? findJawBoneOrMesh(clone) : null;

    if (isCenter) {
      mouthOverlay.position.set(0, -normSize.y * 0.16, normBox.max.z + 0.08);
      inner.add(mouthOverlay);
    }

    inner.add(clone);
    outer.add(inner);
    headsRoot.add(outer);

    headInstances.push({
      index, outer, inner,
      baseY: slot.pos[1], baseYaw: slot.yaw, baseScale: slot.scale,
      auraMat, morphs, jaw,
      jawBaseRotX: jaw ? jaw.rotation.x : 0,
      jawBaseY: jaw ? jaw.position.y : 0,
      hasNativeMouth: morphs.length > 0 || Boolean(jaw),
    });
  });
    headsRoot.scale.setScalar(1.25);
  headsRoot.position.y = 0.35;
}

export function setHologramMood(mood) {
  const key = String(mood || "idle").toLowerCase().trim();
  activeMood = Object.prototype.hasOwnProperty.call(MOOD_PRESETS, key) ? key : "idle";
}

export function triggerRavanPulse() { pulseAge = 0; }

export function initRavanHologram() {
  const canvas = document.getElementById("brainCanvas");
  const stage  = document.getElementById("brainStage");
  if (!canvas || !stage) return;

  const W = stage.clientWidth  || 640;
  const H = stage.clientHeight || 470;

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = MOOD_PRESETS.idle.exposure;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.setClearAlpha(0);

  scene = new THREE.Scene();
  scene.background = null;
  scene.fog = null;

  camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 80);
 camera.position.set(0, 2.4, 8.8);

  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2.0, -0.2);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 3.2;
  controls.maxDistance = 18.0;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.update();

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    envRT = pmrem.fromScene(roomEnv, 0.05);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;
    roomEnv.dispose(); pmrem.dispose();
  } catch {}

  scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x161d2e, 1.05));

  const keyNeutral = new THREE.DirectionalLight(0xfff4e0, 1.65);
  keyNeutral.position.set(1.2, 6.2, 7.5);
  scene.add(keyNeutral);

  keyGold = new THREE.DirectionalLight(0xffcb66, 1.85);
  keyGold.position.set(6.0, 5.2, 4.0);
  scene.add(keyGold);

  rimCyan = new THREE.DirectionalLight(0x2ec8ff, 2.05);
  rimCyan.position.set(-6.0, 4.0, -4.5);
  scene.add(rimCyan);

  pedestalGlowCyan = new THREE.PointLight(0x22d3ee, 4.5, 11, 2);
  pedestalGlowCyan.position.set(0, 0.65, 0.5);
  scene.add(pedestalGlowCyan);

  crownGlowGold = new THREE.PointLight(0xf4c45d, 3.2, 10, 2);
  crownGlowGold.position.set(0, 3.6, -2.0);
  scene.add(crownGlowGold);

  stageGroup = new THREE.Group();
  stageGroup.position.y = -0.85;   // 👈 bring hologram down near mic
  scene.add(stageGroup);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  energyDiscTex = createEnergyDiscTexture(maxAniso);
  particleTex = createParticleSprite();
  mouthGlowTex = createMouthGlowTexture();
  
  pedestalGroup = new THREE.Group();
  pedestalGroup.visible = false;   // hide base disc + rings
  stageGroup.add(pedestalGroup);

  const daisProfile = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(3.55, 0.0),
    new THREE.Vector2(3.62, 0.09), new THREE.Vector2(3.22, 0.22),
    new THREE.Vector2(2.75, 0.28), new THREE.Vector2(2.68, 0.42),
    new THREE.Vector2(2.22, 0.5), new THREE.Vector2(0.0, 0.5),
  ];
  const daisMat = new THREE.MeshStandardMaterial({ color: 0x090f1f, metalness: 0.78, roughness: 0.36 });
  const dais = new THREE.Mesh(new THREE.LatheGeometry(daisProfile, 64), daisMat);
  pedestalGroup.add(dais);

  goldRingMat = new THREE.MeshStandardMaterial({
    color: 0xf4c45d, metalness: 0.92, roughness: 0.2, emissive: 0x8f5e0c, emissiveIntensity: 0.65,
  });
  cyanRingMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 });

  [[3.58, 0.07, 0.036, goldRingMat],
   [3.16, 0.22, 0.028, cyanRingMat],
   [2.72, 0.35, 0.032, goldRingMat],
   [2.24, 0.5, 0.038, cyanRingMat],
   [1.45, 0.52, 0.022, goldRingMat]].forEach(([r, y, t, mat]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 12, 88), mat);
    ring.rotation.x = Math.PI / 2; ring.position.y = y;
    pedestalGroup.add(ring);
  });

  const discMat = new THREE.MeshBasicMaterial({
    map: energyDiscTex, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  energyDisc = new THREE.Mesh(new THREE.PlaneGeometry(4.58, 4.58), discMat);
  energyDisc.rotation.x = -Math.PI / 2; energyDisc.position.y = 0.525;
  pedestalGroup.add(energyDisc);

  coneMat = createLightConeMaterial();
  lightCone = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 2.08, 3.85, 56, 1, true), coneMat);
  lightCone.position.y = 2.4;
  pedestalGroup.add(lightCone);

  pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd166, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  pulseRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.048, 12, 72), pulseRingMat);
  pulseRing.rotation.x = Math.PI / 2; pulseRing.position.y = 0.58;
  pedestalGroup.add(pulseRing);

  arcsGroup = new THREE.Group();
  arcsGroup.position.set(0, 2.0, -0.35);
  stageGroup.add(arcsGroup);

  const arcDefs = [
    { r: 4.15, tube: 0.026, arc: Math.PI * 0.62, tiltX: Math.PI / 2 - 0.18, tiltY: 0.12, mat: goldRingMat, speed: 0.55 },
    { r: 4.15, tube: 0.022, arc: Math.PI * 0.45, tiltX: Math.PI / 2 - 0.18, tiltY: 0.12, mat: cyanRingMat, speed: 0.55, offset: Math.PI },
    { r: 4.58, tube: 0.024, arc: Math.PI * 0.55, tiltX: Math.PI / 2 + 0.24, tiltY: -0.22, mat: cyanRingMat, speed: -0.42 },
    { r: 4.58, tube: 0.022, arc: Math.PI * 0.42, tiltX: Math.PI / 2 + 0.24, tiltY: -0.22, mat: goldRingMat, speed: -0.42, offset: Math.PI * 1.1 },
    { r: 3.68, tube: 0.018, arc: Math.PI * 0.72, tiltX: Math.PI / 2 - 0.42, tiltY: -0.1, mat: goldRingMat, speed: 0.78 },
  ];
  orbitingArcs = arcDefs.map((d) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(d.tiltX, d.tiltY, 0);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(d.r, d.tube, 10, 64, d.arc), d.mat);
    if (d.offset) mesh.rotation.z = d.offset;
    pivot.add(mesh); arcsGroup.add(pivot);
    return { pivot, speed: d.speed };
  });

  PARTICLE_COUNT = 340;
  const pPos = new Float32Array(PARTICLE_COUNT * 3);
  const pCol = new Float32Array(PARTICLE_COUNT * 3);
  pRadii = new Float32Array(PARTICLE_COUNT);
  pAngles = new Float32Array(PARTICLE_COUNT);
  pSpeeds = new Float32Array(PARTICLE_COUNT);
  const cGold = new THREE.Color(0xf4c45d), cCyan = new THREE.Color(0x22d3ee);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r = 1.6 + Math.random() * 4.1;
    const a = Math.random() * Math.PI * 2;
    const y = 0.48 + Math.random() * 4.5;
    pRadii[i] = r; pAngles[i] = a; pSpeeds[i] = 0.16 + Math.random() * 0.42;
    pPos[i * 3] = Math.cos(a) * r; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = Math.sin(a) * r - 0.35;
    const c = Math.random() > 0.45 ? cCyan : cGold;
    pCol[i * 3] = c.r; pCol[i * 3 + 1] = c.g; pCol[i * 3 + 2] = c.b;
  }
  particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const particleMat = new THREE.PointsMaterial({
    size: 0.14, map: particleTex, vertexColors: true, transparent: true,
    opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  particles = new THREE.Points(particleGeo, particleMat);
  stageGroup.add(particles);

  mouthOverlayMat = new THREE.MeshBasicMaterial({
    map: mouthGlowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  mouthOverlay = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.32), mouthOverlayMat);
  mouthOverlay.renderOrder = 6; mouthOverlay.visible = false;

  const speakRingGeo = new THREE.TorusGeometry(0.46, 0.015, 8, 48);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xffd166 : 0x22d3ee, transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ring = new THREE.Mesh(speakRingGeo, m);
    ring.position.set(0, 1.72, 1.15);
    stageGroup.add(ring);
    speakRings.push(ring);
  }

  headsRoot = new THREE.Group();
  stageGroup.add(headsRoot);

  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    MODEL_PATH,
    (gltf) => buildRoyalFan(gltf.scene, false),
    undefined,
    () => buildRoyalFan(createWireframeFallbackHead(), true)
  );

  window.addEventListener("pointermove", (e) => {
    pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  window.addEventListener("resize", () => {
    const W2 = stage.clientWidth || 640;
    const H2 = stage.clientHeight || 470;
    camera.aspect = W2 / H2;
    camera.updateProjectionMatrix();
    renderer.setSize(W2, H2, false);
  });

  window.setHologramMood = setHologramMood;
  window.triggerRavanPulse = triggerRavanPulse;

  tick();
}

function tick() {
  frameId = requestAnimationFrame(tick);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const preset = MOOD_PRESETS[activeMood];

  const colorLerp = 1 - Math.exp(-4.2 * delta);
  liveGold.lerp(new THREE.Color(preset.gold), colorLerp);
  liveCyan.lerp(new THREE.Color(preset.cyan), colorLerp);

  liveRingSpeed = THREE.MathUtils.damp(liveRingSpeed, preset.ringSpeed, 4, delta);
  liveParticleSpeed = THREE.MathUtils.damp(liveParticleSpeed, preset.particleSpeed, 4, delta);
  liveAuraOpacity = THREE.MathUtils.damp(liveAuraOpacity, preset.auraOpacity, 4, delta);
  liveConeOpacity = THREE.MathUtils.damp(liveConeOpacity, preset.coneOpacity, 4, delta);
  liveHoverAmp = THREE.MathUtils.damp(liveHoverAmp, preset.hoverAmp, 4, delta);
  liveHoverFreq = THREE.MathUtils.damp(liveHoverFreq, preset.hoverFreq, 4, delta);
  liveLightScale = THREE.MathUtils.damp(liveLightScale, preset.lightScale, 4, delta);
  liveStageYawRate = THREE.MathUtils.damp(liveStageYawRate, preset.stageYawRate, 3.5, delta);
  liveTurnInward = THREE.MathUtils.damp(liveTurnInward, preset.turnInward, 4.5, delta);
  renderer.toneMappingExposure = THREE.MathUtils.damp(renderer.toneMappingExposure, preset.exposure, 4, delta);

  pulseAge += delta;
  if (pulseAge < 1.55) {
    const t = pulseAge / 1.55;
    pulseValue = Math.sin(t * Math.PI) * Math.exp(-pulseAge * 1.1);
    pulseRing.scale.setScalar(1.0 + t * 5.6);
    pulseRing.position.y = 0.58 + t * 3.1;
    pulseRingMat.color.copy(liveGold);
    pulseRingMat.opacity = (1 - t) * 0.92;
  } else {
    pulseValue = 0; pulseRingMat.opacity = 0;
  }

  keyGold.color.copy(liveGold);
  keyGold.intensity = (1.85 + pulseValue * 2.2) * liveLightScale;
  rimCyan.color.copy(liveCyan);
  rimCyan.intensity = (2.05 + pulseValue * 2.4) * liveLightScale;
  pedestalGlowCyan.color.copy(liveCyan);
  pedestalGlowCyan.intensity = (4.5 + pulseValue * 4.5) * liveLightScale;
  crownGlowGold.color.copy(liveGold);
  crownGlowGold.intensity = (3.2 + pulseValue * 4.0) * liveLightScale;

  goldRingMat.color.copy(liveGold);
  goldRingMat.emissive.copy(liveGold).multiplyScalar(0.45 + pulseValue * 0.65);
  cyanRingMat.color.copy(liveCyan);
  energyDisc.rotation.z += delta * liveRingSpeed * 0.45;

  coneMat.uniforms.uTime.value = elapsed;
  coneMat.uniforms.uGold.value.copy(liveGold);
  coneMat.uniforms.uCyan.value.copy(liveCyan);
  coneMat.uniforms.uOpacity.value = liveConeOpacity;
  coneMat.uniforms.uPulse.value = pulseValue;

  orbitingArcs.forEach((arc) => {
    arc.pivot.rotation.z += delta * arc.speed * liveRingSpeed * (1 + pulseValue * 0.9);
  });

  const isSpeaking = activeMood === "speaking";
  const speakTarget = isSpeaking ? Math.max(0, Math.min(1,
    0.5 + 0.3 * Math.sin(elapsed * 14.0) + 0.22 * Math.sin(elapsed * 22.5 + 0.9) + 0.16 * Math.sin(elapsed * 6.0))) : 0;
  speakEnergy = THREE.MathUtils.damp(speakEnergy, speakTarget, 15, delta);

  speakRings.forEach((ring, i) => {
    if (speakEnergy > 0.05) {
      const phase = (elapsed * 1.55 + i * 0.33) % 1;
      ring.scale.setScalar(0.55 + phase * 2.1);
      ring.position.z = 1.12 + phase * 1.3;
      ring.material.opacity = (1 - phase) * speakEnergy * 0.62;
      ring.material.color.copy(i % 2 === 0 ? liveGold : liveCyan);
    } else {
      ring.material.opacity = THREE.MathUtils.damp(ring.material.opacity, 0, 8, delta);
    }
  });

  headInstances.forEach((h) => {
    const isCenter = h.index === 0;
    const distIdx = isCenter ? 0 : h.index === 9 ? 1.2 : ((h.index - 1) % 4) + 1;
    const sideSign = h.index >= 1 && h.index <= 4 ? 1 : h.index >= 5 && h.index <= 8 ? -1 : 0;

    const amp = isCenter ? liveHoverAmp : liveHoverAmp * 0.72;
    h.outer.position.y = h.baseY + Math.sin(elapsed * liveHoverFreq + distIdx * 0.55) * amp;

    const targetYaw = h.baseYaw + sideSign * liveTurnInward;
    const targetPitch = isCenter && isSpeaking ? Math.sin(elapsed * 7.2) * 0.04 : 0;
    h.inner.rotation.y = THREE.MathUtils.damp(h.inner.rotation.y, targetYaw, 4.2, delta);
    h.inner.rotation.x = THREE.MathUtils.damp(h.inner.rotation.x, targetPitch, 8.0, delta);

    if (isCenter) {
      h.morphs.forEach((m) => {
        m.mesh.morphTargetInfluences[m.index] =
          THREE.MathUtils.damp(m.mesh.morphTargetInfluences[m.index], speakEnergy * 0.85, 18, delta);
      });
      if (h.jaw) {
        const jawOpen = speakEnergy * 0.22;
        h.jaw.rotation.x = THREE.MathUtils.damp(h.jaw.rotation.x, h.jawBaseRotX + jawOpen, 18, delta);
        h.jaw.position.y = THREE.MathUtils.damp(h.jaw.position.y, h.jawBaseY - jawOpen * 0.14, 18, delta);
      }
      const overlayStrength = h.hasNativeMouth ? speakEnergy * 0.42 : speakEnergy * 0.9;
      mouthOverlay.visible = speakEnergy > 0.03;
      mouthOverlayMat.opacity = overlayStrength;
      mouthOverlay.scale.set(0.85 + speakEnergy * 0.36, 0.52 + speakEnergy * 0.85, 1);
    }

    const flankWave = !isCenter ? 0.5 + 0.5 * Math.sin(elapsed * 3.8 - distIdx * 0.72) : 0;
    const moodBoost = isCenter
      ? liveAuraOpacity + speakEnergy * 0.22
      : liveAuraOpacity * 0.7 + (isSpeaking ? flankWave * 0.24 : 0.04 * flankWave);

    h.auraMat.uniforms.uTime.value = elapsed;
    h.auraMat.uniforms.uGold.value.copy(liveGold);
    h.auraMat.uniforms.uCyan.value.copy(liveCyan);
    h.auraMat.uniforms.uOpacity.value = moodBoost;
    h.auraMat.uniforms.uPulse.value = pulseValue;
  });

  const posAttr = particleGeo.attributes.position;
  const pBoost = 1 + pulseValue * 2.5;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    pAngles[i] += delta * (0.14 + (i % 5) * 0.03) * liveParticleSpeed * pBoost;
    let y = posAttr.getY(i) + delta * pSpeeds[i] * liveParticleSpeed * pBoost;
    if (y > 5.05) y = 0.48;
    const rad = pRadii[i] + pulseValue * 0.52;
    posAttr.setXYZ(i, Math.cos(pAngles[i]) * rad, y, Math.sin(pAngles[i]) * rad - 0.35);
  }
  posAttr.needsUpdate = true;

  smoothPx = THREE.MathUtils.damp(smoothPx, pointerX, 3.6, delta);
  smoothPy = THREE.MathUtils.damp(smoothPy, pointerY, 3.6, delta);
  stageGroup.rotation.y = Math.sin(elapsed * liveStageYawRate) * 0.12 + smoothPx * 0.14;
  stageGroup.rotation.x = smoothPy * 0.05;

  controls.update();
  renderer.render(scene, camera);
}