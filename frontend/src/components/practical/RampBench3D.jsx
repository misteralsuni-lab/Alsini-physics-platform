import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MEDIA_CONFIG } from '../../lib/practicalMediaConfig';
import { Eye, AlertTriangle, Tag } from 'lucide-react';
import {
  RAMP_LENGTH_M,
  START_MARK_M,
  DEFAULT_CARD_LENGTH_M,
  computeRampAngleDeg,
  computeGateInterruptState,
} from '../../lib/rampLabPhysics';
import { resolvePerimeterCallouts } from '../../lib/ramp3dCallouts';

const RAMP_WIDTH = 0.22;
const RAMP_THICKNESS = 0.028;
const PIVOT_X = 0.62;
const BENCH_Y = 0;
const CAMERA_FOV_DEG = 34;

const CAMERA_PRESETS = Object.freeze([
  {
    id: 'side',
    label: 'Side: Eye Level',
    dir: [0.0, 0.09, 1.0],
    baseDist: 1.72,
    targetOffset: [-0.05, 0.14, 0],
  },
  {
    id: 'bench',
    label: '3/4 Bench',
    dir: [0.22, 0.36, 0.91],
    baseDist: 1.66,
    targetOffset: [-0.04, 0.13, 0],
  },
]);

function computeFittedCamera(preset, aspect, rampHeightM, boundingBox = null) {
  const safeAspect = Math.max(0.95, Number.isFinite(aspect) ? aspect : 1.9);
  const halfTanV = Math.tan((CAMERA_FOV_DEG * Math.PI) / 360);

  let requiredSpanW = 1.68;
  let requiredSpanH = 0.56 + rampHeightM * 0.42;
  let boxCenterX = preset.targetOffset[0];
  let boxCenterY = preset.targetOffset[1] + rampHeightM * 0.18;

  if (boundingBox && !boundingBox.isEmpty()) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    boundingBox.getSize(size);
    boundingBox.getCenter(center);
    requiredSpanW = Math.max(1.35, size.x);
    requiredSpanH = Math.max(0.48, size.y);
    boxCenterX = center.x;
    boxCenterY = center.y;
  }

  const distForW = (requiredSpanW / (2 * halfTanV * safeAspect)) * 1.10;
  const distForH = (requiredSpanH / (2 * halfTanV)) * 1.10;
  const fittedDist = Math.max(distForW, distForH, 1.38);

  const dirVec = new THREE.Vector3(...preset.dir).normalize();
  const target = new THREE.Vector3(boxCenterX, boxCenterY, preset.targetOffset[2]);
  const position = target.clone().addScaledVector(dirVec, fittedDist);
  return { position, target };
}

function detectWebgl2Error() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (typeof window.WebGL2RenderingContext === 'undefined') {
    return 'WebGL2 is unavailable on this browser or tablet. Switching to Variant A (2D SVG Bench) keeps full functionality.';
  }
  return null;
}

function createToonGradientMap() {
  const data = new Uint8Array([92, 92, 92, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function createCalibratedRulerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0D0F13';
  ctx.fillRect(0, 0, 1200, 96);
  ctx.fillStyle = '#00D4AA';
  ctx.fillRect(0, 0, 1200, 4);

  for (let cm = 0; cm <= 120; cm += 1) {
    const x = cm * 10;
    const isMajor = cm % 10 === 0;
    const isMid = cm % 5 === 0 && !isMajor;
    ctx.fillStyle = isMajor ? '#F5F5F5' : isMid ? '#9CA3AF' : '#525866';
    ctx.fillRect(x, 5, isMajor ? 2.5 : 1.5, isMajor ? 38 : isMid ? 24 : 14);

    if (cm % 20 === 0 && cm <= 100) {
      ctx.fillStyle = '#E5E7EB';
      ctx.font = '600 24px monospace';
      ctx.fillText(`${(cm / 100).toFixed(1)}m`, x + 6, 76);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVerticalRulerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 380;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0D0F13';
  ctx.fillRect(0, 0, 96, 380);
  ctx.fillStyle = '#00D4AA';
  ctx.fillRect(88, 0, 8, 380);

  for (let cm = 0; cm <= 35; cm += 1) {
    const y = 370 - cm * 10;
    const isMajor = cm % 5 === 0;
    ctx.fillStyle = isMajor ? '#F5F5F5' : '#6B7280';
    ctx.fillRect(isMajor ? 46 : 64, y, isMajor ? 42 : 24, isMajor ? 3 : 1.5);
    if (cm % 10 === 0 && cm > 0 && cm <= 30) {
      ctx.fillStyle = '#00D4AA';
      ctx.font = '600 20px monospace';
      ctx.fillText(`${(cm / 100).toFixed(1)}`, 6, y + 7);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addOutlineEdges(mesh, colorHex = 0x050505, opacity = 0.55) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity })
  );
  mesh.add(line);
  return line;
}

function disposeSceneResources(root) {
  root.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (mat.map) mat.map.dispose();
        if (mat.gradientMap) mat.gradientMap.dispose();
        mat.dispose();
      }
    }
  });
}

function projectWorldToScreen(worldPos, camera, width, height) {
  if (width <= 0 || height <= 0) return null;
  const projected = worldPos.clone().project(camera);
  if (projected.z > 1) return null;
  return {
    x: (projected.x * 0.5 + 0.5) * width,
    y: (-projected.y * 0.5 + 0.5) * height,
  };
}

function applyCalloutVisual(slot, labelEl, lineEl, dotEl) {
  if (!labelEl) return;
  if (!slot || !slot.visible) {
    labelEl.style.opacity = '0';
    if (lineEl) lineEl.style.opacity = '0';
    if (dotEl) dotEl.style.opacity = '0';
    return;
  }
  labelEl.style.opacity = '1';
  labelEl.style.transform = `translate3d(${slot.x}px, ${slot.y}px, 0) translate(-50%, -50%)`;

  if (lineEl) {
    lineEl.setAttribute('x1', String(slot.anchorX));
    lineEl.setAttribute('y1', String(slot.anchorY));
    lineEl.setAttribute('x2', String(slot.lineEndX));
    lineEl.setAttribute('y2', String(slot.lineEndY));
    lineEl.style.opacity = '1';
  }
  if (dotEl) {
    dotEl.setAttribute('cx', String(slot.anchorX));
    dotEl.setAttribute('cy', String(slot.anchorY));
    dotEl.style.opacity = '1';
  }
}

/**
 * Variant B: Procedural Toon-Shaded 3D Ramp Bench using vanilla Three.js.
 * - Inverted U-shaped open-arch light gates straddling the outer ramp edges with
 *   glowing #00D4AA infrared beams at card height that shift strictly to #FF6B35
 *   while interrupted by the 0.10 m card strip.
 * - Full AO3 visual parity via 3D vertical metre ruler, 90 degree set-square,
 *   calibrated slope metre ruler, and projected HTML overlay labels.
 * - Container-aware ResizeObserver updates renderer size, camera aspect, framing,
 *   and projected labels cleanly when the right-hand AI Tutor split dock toggles.
 */
export default function RampBench3D({
  rampHeightM = 0.2,
  rampLengthM = RAMP_LENGTH_M,
  trackDistanceM = 0.8,
  timingMode = 'stopwatch',
  cardLengthM = DEFAULT_CARD_LENGTH_M,
  currentMotion,
  motionRef = null,
  onFallbackTo2D,
  setupAudit = null,
  modelVariant = 'classic',
}) {
  const mountRef = useRef(null);
  const runtimeRef = useRef(null);

  // Imperative DOM refs for zero-re-render 3D->2D perimeter AO3 labels & thin leader lines
  const labelHRef = useRef(null);
  const labelSetSquareRef = useRef(null);
  const labelStartRef = useRef(null);
  const labelFinishRef = useRef(null);
  const labelSRef = useRef(null);
  const labelEyeRef = useRef(null);
  const labelCardRef = useRef(null);

  const lineHRef = useRef(null);
  const lineSetSquareRef = useRef(null);
  const lineStartRef = useRef(null);
  const lineFinishRef = useRef(null);
  const lineSRef = useRef(null);
  const lineEyeRef = useRef(null);
  const lineCardRef = useRef(null);

  const dotHRef = useRef(null);
  const dotSetSquareRef = useRef(null);
  const dotStartRef = useRef(null);
  const dotFinishRef = useRef(null);
  const dotSRef = useRef(null);
  const dotEyeRef = useRef(null);
  const dotCardRef = useRef(null);

  const [showLabels, setShowLabels] = useState(true);
  const [showAo3Hints, setShowAo3Hints] = useState(false);
  const [, setScultaReady] = useState(false);

  const propsRef = useRef({
    rampHeightM,
    rampLengthM,
    trackDistanceM,
    timingMode,
    cardLengthM,
    currentMotion,
    showLabels: true,
    showAo3Hints: false,
    modelVariant,
    setupAudit,
  });

  const [cameraPreset, setCameraPreset] = useState('bench');
  const [webglError, setWebglError] = useState(detectWebgl2Error);

  const angleDeg = useMemo(
    () => computeRampAngleDeg(rampHeightM, rampLengthM),
    [rampHeightM, rampLengthM]
  );

  useEffect(() => {
    propsRef.current = {
      rampHeightM,
      rampLengthM,
      trackDistanceM,
      timingMode,
      cardLengthM,
      currentMotion,
      showLabels,
      showAo3Hints,
      modelVariant,
      setupAudit,
    };
    const rt = runtimeRef.current;
    if (rt) {
      const preset = CAMERA_PRESETS.find((p) => p.id === rt.presetId) || CAMERA_PRESETS[1];
      const fitted = computeFittedCamera(preset, rt.aspect, rampHeightM);
      rt.targetCamPos.copy(fitted.position);
      rt.targetLookAt.copy(fitted.target);
      rt.isLerping = true;
    }
  }, [rampHeightM, rampLengthM, trackDistanceM, timingMode, cardLengthM, currentMotion, showLabels, showAo3Hints, modelVariant, setupAudit]);

  const handleSelectCamera = useCallback((presetId) => {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId) || CAMERA_PRESETS[1];
    setCameraPreset(preset.id);
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.presetId = preset.id;
    const fitted = computeFittedCamera(preset, rt.aspect, propsRef.current.rampHeightM);
    rt.targetCamPos.copy(fitted.position);
    rt.targetLookAt.copy(fitted.target);
    rt.isLerping = true;
  }, []);

  useEffect(() => {
    if (webglError) return undefined;
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      // Three.js r163+ uses WebGL2 natively. Use an opaque drawing buffer with
      // preserveDrawingBuffer so live screenshots, resizes, and compositor swaps
      // never flash blank black behind the projected perimeter labels.
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        depth: true,
        powerPreference: 'default',
        preserveDrawingBuffer: true,
      });
    } catch {
      queueMicrotask(() => {
        setWebglError('WebGL2 renderer failed to start on this device.');
      });
      return undefined;
    }

    const rect = container.getBoundingClientRect();
    const initW = Math.max(240, Math.floor(rect.width || container.clientWidth || 680));
    const initH = Math.max(220, Math.floor(rect.height || container.clientHeight || 328));
    const initAspect = initW / initH;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH, false);
    renderer.setClearColor(0x07090d, 1);
    renderer.domElement.className = 'block w-full h-full';
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren(renderer.domElement);

    let rafId = 0;
    const onContextLost = (e) => {
      e.preventDefault();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setWebglError('WebGL2 graphics context was interrupted. Switch back to Variant A (2D SVG).');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090d);

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, initAspect, 0.05, 16);
    const initialFit = computeFittedCamera(
      CAMERA_PRESETS[1],
      initAspect,
      propsRef.current.rampHeightM
    );
    camera.position.copy(initialFit.position);
    const currentLookAt = initialFit.target.clone();
    camera.lookAt(currentLookAt);

    // Clean diagram lighting for MeshToonMaterial
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.85);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(1.4, 2.4, 1.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x00d4aa, 0.5);
    rimLight.position.set(-1.6, 1.2, -1.4);
    scene.add(rimLight);

    const gradientMap = createToonGradientMap();

    // Static bench group
    const staticBenchGroup = new THREE.Group();
    const benchMat = new THREE.MeshToonMaterial({ color: 0x1b2230, gradientMap });
    const benchMesh = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.05, 0.84), benchMat);
    benchMesh.position.set(-0.04, BENCH_Y - 0.025, 0);
    addOutlineEdges(benchMesh, 0x3b475c, 0.78);
    staticBenchGroup.add(benchMesh);

    // Calibrated bench reference grid lines
    const gridHelper = new THREE.GridHelper(1.9, 19, 0x00d4aa, 0x1f2430);
    gridHelper.position.set(-0.04, BENCH_Y + 0.001, 0);
    gridHelper.scale.set(1, 1, 0.42);
    staticBenchGroup.add(gridHelper);
    scene.add(staticBenchGroup);

    // EXP-01 Sculta CAD GLB root (articulated 12-node hierarchy matching sculta_articulation_spec.json)
    const scultaRoot = new THREE.Group();
    scultaRoot.visible = false;
    scene.add(scultaRoot);
    let scultaNodes = null;
    let scultaBox = null;
    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      MEDIA_CONFIG.glbSculta,
      (gltf) => {
        const model = gltf.scene;
        // Align Sculta bench base flush on BENCH_Y and center X/Z identically to 3D Classic (-0.04, 0, 0)
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawCenter = new THREE.Vector3();
        rawBox.getCenter(rawCenter);
        model.position.set(-0.04 - rawCenter.x, BENCH_Y - rawBox.min.y, -rawCenter.z);
        scultaRoot.add(model);

        const rampPlankGroup = model.getObjectByName('ramp_plank_group');
        const supportBlocksGroup = model.getObjectByName('support_blocks_group');
        const verticalRulerGroup = model.getObjectByName('vertical_ruler_group');
        const setSquareGroup = model.getObjectByName('set_square_group');
        const toyCarGroup = model.getObjectByName('toy_car_group');
        const cardStripMesh = model.getObjectByName('card_strip_mesh');
        const gate1ArchGroup = model.getObjectByName('gate1_arch_group');
        const gate1Beam = model.getObjectByName('gate1_beam');
        const gate2ArchGroup = model.getObjectByName('gate2_arch_group');
        const gate2Beam = model.getObjectByName('gate2_beam');
        const endStopMesh = model.getObjectByName('end_stop_mesh');

        // Clone optical beam materials so Gate 1 and Gate 2 flash independently (#00D4AA -> #FF6B35)
        if (gate1Beam?.material) gate1Beam.material = gate1Beam.material.clone();
        if (gate2Beam?.material) gate2Beam.material = gate2Beam.material.clone();

        // Painted Start (fiducial, #00D4AA) & Finish (#FF6B35) stripes parented directly to ramp_plank_group
        // so they articulate seamlessly with the plank at every height h (0.10 m - 0.30 m)
        const scultaStartStripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.012, 0.0032, 0.164),
          new THREE.MeshBasicMaterial({ color: 0x00d4aa })
        );
        scultaStartStripe.position.set(-RAMP_LENGTH_M, 0.0238, 0);

        const scultaFinishStripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.012, 0.0032, 0.164),
          new THREE.MeshBasicMaterial({ color: 0xff6b35 })
        );
        scultaFinishStripe.position.set(0.8 - RAMP_LENGTH_M, 0.0238, 0);

        // Callout anchors parented directly to articulated runway nodes
        const sAnchorStart = new THREE.Object3D();
        sAnchorStart.position.set(-RAMP_LENGTH_M, 0.036, 0);
        const sAnchorFinish = new THREE.Object3D();
        sAnchorFinish.position.set(0.8 - RAMP_LENGTH_M, 0.036, 0);
        const sAnchorS = new THREE.Object3D();
        sAnchorS.position.set(0.4 - RAMP_LENGTH_M, 0.018, 0.10);

        if (rampPlankGroup) {
          rampPlankGroup.add(
            scultaStartStripe,
            scultaFinishStripe,
            sAnchorStart,
            sAnchorFinish,
            sAnchorS
          );
        } else {
          model.add(
            scultaStartStripe,
            scultaFinishStripe,
            sAnchorStart,
            sAnchorFinish,
            sAnchorS
          );
        }

        // Sculta eye-level sightline bar anchored strictly to the vertical metre ruler (x = -0.60, z = +0.155)
        const scultaEyeSightMat = new THREE.MeshBasicMaterial({
          color: 0xa79bff,
          transparent: true,
          opacity: 0.9,
        });
        const scultaEyeSight = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0024, 0.0024, 0.13, 10),
          scultaEyeSightMat
        );
        scultaEyeSight.rotation.z = Math.PI / 2;
        scultaEyeSight.position.set(-0.675, 0.24, 0.155);
        scultaEyeSight.visible = false;
        model.add(scultaEyeSight);

        const sAnchorH = new THREE.Object3D();
        sAnchorH.position.set(0, 0.20, 0);
        if (verticalRulerGroup) {
          verticalRulerGroup.add(sAnchorH);
        } else {
          sAnchorH.position.set(-0.6, 0.24, 0.155);
          model.add(sAnchorH);
        }

        const sAnchorSetSquare = new THREE.Object3D();
        sAnchorSetSquare.position.set(0.035, 0.045, 0);
        if (setSquareGroup) {
          setSquareGroup.add(sAnchorSetSquare);
        } else {
          sAnchorSetSquare.position.set(-0.55, 0.085, 0.155);
          model.add(sAnchorSetSquare);
        }

        const sAnchorEye = new THREE.Object3D();
        sAnchorEye.position.set(-0.74, 0.24, 0.155);
        model.add(sAnchorEye);

        scultaRoot.updateMatrixWorld(true);
        scultaBox = new THREE.Box3().setFromObject(scultaRoot);
        scultaNodes = {
          rampPlankGroup,
          supportBlocksGroup,
          verticalRulerGroup,
          setSquareGroup,
          toyCarGroup,
          cardStripMesh,
          gate1ArchGroup,
          gate1Beam,
          gate2ArchGroup,
          gate2Beam,
          endStopMesh,
          startStripe: scultaStartStripe,
          finishStripe: scultaFinishStripe,
          eyeSight: scultaEyeSight,
          eyeSightMat: scultaEyeSightMat,
          anchors: {
            h: sAnchorH,
            setSquare: sAnchorSetSquare,
            start: sAnchorStart,
            finish: sAnchorFinish,
            s: sAnchorS,
            eye: sAnchorEye,
          },
        };
        setScultaReady(true);
      },
      undefined,
      () => {}
    );

    // Vertical Metre Ruler + 90 degree Set-Square (AO3 vertical height reference)
    const verticalRulerGroup = new THREE.Group();
    const verticalRulerPivot = new THREE.Group();
    const verticalRulerTex = createVerticalRulerTexture();
    const vRulerH = 0.36;
    const vRulerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, vRulerH, 0.012),
      new THREE.MeshBasicMaterial({ map: verticalRulerTex })
    );
    vRulerMesh.position.set(0, vRulerH / 2, 0);
    addOutlineEdges(vRulerMesh, 0x343a46, 0.8);
    verticalRulerPivot.add(vRulerMesh);
    verticalRulerGroup.add(verticalRulerPivot);

    // 90 degree Set-square triangle resting flush on the bench next to the vertical ruler
    const setSquareShape = new THREE.Shape();
    setSquareShape.moveTo(0, 0);
    setSquareShape.lineTo(0.085, 0);
    setSquareShape.lineTo(0, 0.085);
    setSquareShape.closePath();
    const setSquareGeo = new THREE.ExtrudeGeometry(setSquareShape, {
      depth: 0.006,
      bevelEnabled: false,
    });
    const setSquareMat = new THREE.MeshBasicMaterial({
      color: 0x00d4aa,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    const setSquareMesh = new THREE.Mesh(setSquareGeo, setSquareMat);
    setSquareMesh.position.set(0.019, 0.001, -0.003);
    addOutlineEdges(setSquareMesh, 0x00d4aa, 0.9);
    verticalRulerGroup.add(setSquareMesh);

    // Horizontal height pointer bar connecting vertical ruler to raised ramp top
    const heightPointer = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.004, 0.004),
      new THREE.MeshBasicMaterial({ color: 0x00d4aa })
    );
    verticalRulerGroup.add(heightPointer);
    scene.add(verticalRulerGroup);

    // Stackable wooden elevation blocks (up to 6 presets -> 0.05 m per block)
    const blockMat = new THREE.MeshToonMaterial({ color: 0x855a36, gradientMap });
    const blockPool = [];
    const blockUnitH = 0.048;
    for (let i = 0; i < 6; i += 1) {
      const blk = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, blockUnitH - 0.003, RAMP_WIDTH + 0.02),
        blockMat
      );
      addOutlineEdges(blk, 0x1a120a, 0.65);
      blk.visible = false;
      scene.add(blk);
      blockPool.push(blk);
    }

    // Ramp Pivot Group (pivots cleanly at right edge on bench)
    const rampPivot = new THREE.Group();
    rampPivot.position.set(PIVOT_X, BENCH_Y + RAMP_THICKNESS, 0);
    scene.add(rampPivot);

    const rampLocal = new THREE.Group();
    rampLocal.position.set(-RAMP_LENGTH_M, 0, 0);
    rampPivot.add(rampLocal);

    // Toon-shaded runway deck with crisp diagram outline
    const deckMat = new THREE.MeshToonMaterial({ color: 0x263240, gradientMap });
    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(RAMP_LENGTH_M, RAMP_THICKNESS, RAMP_WIDTH),
      deckMat
    );
    deckMesh.position.set(RAMP_LENGTH_M / 2, -RAMP_THICKNESS / 2, 0);
    addOutlineEdges(deckMesh, 0x00d4aa, 0.55);
    rampLocal.add(deckMesh);

    // End bumper
    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.036, RAMP_WIDTH),
      new THREE.MeshToonMaterial({ color: 0x991b1b, gradientMap })
    );
    bumper.position.set(RAMP_LENGTH_M - 0.01, 0.018, 0);
    addOutlineEdges(bumper, 0x050505, 0.6);
    rampLocal.add(bumper);

    // Calibrated metre ruler mounted alongside front edge of ramp
    const rulerTex = createCalibratedRulerTexture();
    const rulerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(RAMP_LENGTH_M, 0.006, 0.05),
      new THREE.MeshBasicMaterial({ map: rulerTex })
    );
    rulerMesh.position.set(RAMP_LENGTH_M / 2, 0.003, RAMP_WIDTH / 2 + 0.028);
    rampLocal.add(rulerMesh);

    // Distance s highlight rail along front of calibrated metre ruler
    const sSpanRail = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.005, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x00d4aa })
    );
    sSpanRail.position.set(0.44, 0.007, RAMP_WIDTH / 2 + 0.056);
    rampLocal.add(sSpanRail);

    // Fiducial Start & Finish strips
    const startStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.003, RAMP_WIDTH + 0.05),
      new THREE.MeshBasicMaterial({ color: 0x00d4aa })
    );
    startStrip.position.set(0.04, 0.002, 0.02);
    rampLocal.add(startStrip);

    const finishStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.003, RAMP_WIDTH + 0.05),
      new THREE.MeshBasicMaterial({ color: 0xff6b35 })
    );
    finishStrip.position.set(0.84, 0.002, 0.02);
    rampLocal.add(finishStrip);

    // Horizontal eye-level sightline bar anchored strictly to the Vertical Metre Ruler (height h)
    const sightlineMat = new THREE.MeshBasicMaterial({
      color: 0xa79bff,
      transparent: true,
      opacity: 0.88,
    });
    const sightlineMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0024, 0.0024, 0.13, 10),
      sightlineMat
    );
    sightlineMesh.rotation.z = Math.PI / 2;
    sightlineMesh.position.set(-0.085, 0.2, 0.012);
    sightlineMesh.visible = false;
    verticalRulerGroup.add(sightlineMesh);

    // Dual Inverted U-Shaped Open-Arch Light Gates (straddling outer ramp edges)
    const buildOpenArchGate = () => {
      const grp = new THREE.Group();
      const postMat = new THREE.MeshToonMaterial({ color: 0x1e242e, gradientMap });
      const podMat = new THREE.MeshToonMaterial({ color: 0x00d4aa, gradientMap });
      const archH = 0.134; // Clean overhead clearance above 0.10 m card top (0.096)
      const zOff = RAMP_WIDTH / 2 + 0.024;
      const beamY = 0.074; // Exact vertical center of the 0.10 m interrupt card

      for (const s of [-1, 1]) {
        // Outer base clamp gripping ramp side
        const clampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.024), postMat);
        clampMesh.position.set(0, 0.004, s * zOff);
        addOutlineEdges(clampMesh, 0x050505, 0.65);
        grp.add(clampMesh);

        // Outer vertical post outside track width
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.018, archH, 0.018), postMat);
        post.position.set(0, archH / 2, s * zOff);
        addOutlineEdges(post, 0x050505, 0.65);
        grp.add(post);

        // Emitter / receiver optical lens pod on inner face at card height
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 12), podMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(0, beamY, s * (zOff - 0.012));
        grp.add(pod);
      }

      // Overhead horizontal gantry bridge cleanly above the 0.10 m card height
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.018, zOff * 2 + 0.022),
        postMat
      );
      bridge.position.set(0, archH + 0.007, 0);
      addOutlineEdges(bridge, 0x00d4aa, 0.75);
      grp.add(bridge);

      // Status LED beacon centered on top of overhead arch
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x00d4aa });
      const ledBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 12), ledMat);
      ledBeacon.position.set(0, archH + 0.02, 0);
      grp.add(ledBeacon);

      // Glowing horizontal infrared beam across open arch (#00D4AA clear, #FF6B35 interrupted)
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x00d4aa,
        transparent: true,
        opacity: 0.9,
      });
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0026, 0.0026, zOff * 2 - 0.024, 10),
        beamMat
      );
      beam.rotation.x = Math.PI / 2;
      beam.position.set(0, beamY, 0);
      grp.add(beam);

      return { grp, ledMat, beamMat, podMat };
    };

    const gate1 = buildOpenArchGate();
    const gate2 = buildOpenArchGate();
    rampLocal.add(gate1.grp);
    rampLocal.add(gate2.grp);

    // Toon-shaded Toy Car with rotating wheels & optional 0.10 m interrupt card strip
    const carGroup = new THREE.Group();
    const carLen = 0.125;
    const carW = 0.068;
    const wheelR = 0.016;

    const bodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(carLen, 0.022, carW),
      new THREE.MeshToonMaterial({ color: 0x00a886, gradientMap })
    );
    bodyMesh.position.set(-carLen / 2, wheelR + 0.009, 0);
    addOutlineEdges(bodyMesh, 0x050505, 0.7);
    carGroup.add(bodyMesh);

    const cabinMesh = new THREE.Mesh(
      new THREE.BoxGeometry(carLen * 0.5, 0.018, carW * 0.82),
      new THREE.MeshToonMaterial({ color: 0x164e48, gradientMap })
    );
    cabinMesh.position.set(-carLen * 0.55, wheelR + 0.028, 0);
    addOutlineEdges(cabinMesh, 0x050505, 0.65);
    carGroup.add(cabinMesh);

    const frontDot = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.01, carW * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x00d4aa })
    );
    frontDot.position.set(-0.0025, wheelR + 0.008, 0);
    carGroup.add(frontDot);

    const wheels = [];
    const tireMat = new THREE.MeshToonMaterial({ color: 0x14171d, gradientMap });
    const spokeMat = new THREE.MeshBasicMaterial({ color: 0x00d4aa });
    for (const wx of [-carLen * 0.22, -carLen * 0.78]) {
      for (const wz of [carW / 2 + 0.003, -carW / 2 - 0.003]) {
        const wGrp = new THREE.Group();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.011, 18), tireMat);
        cyl.rotation.x = Math.PI / 2;
        wGrp.add(cyl);
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(wheelR * 1.5, 0.004, 0.013), spokeMat);
        wGrp.add(spoke);
        wGrp.position.set(wx, wheelR, wz);
        carGroup.add(wGrp);
        wheels.push(wGrp);
      }
    }

    const cardGroup = new THREE.Group();
    const cardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.044, 0.004),
      new THREE.MeshToonMaterial({ color: 0xf5f5f5, gradientMap })
    );
    cardMesh.position.set(-0.5, 0.022, 0);
    addOutlineEdges(cardMesh, 0x00d4aa, 0.85);
    cardGroup.add(cardMesh);
    cardGroup.position.set(0, wheelR + 0.036, 0);
    carGroup.add(cardGroup);
    rampLocal.add(carGroup);

    // 3D anchor nodes for crisp projected AO3 spatial labels + toy car bounding corners
    const anchorStart = new THREE.Object3D();
    const anchorFinish = new THREE.Object3D();
    const anchorS = new THREE.Object3D();
    const anchorEye = new THREE.Object3D();
    const anchorCard = new THREE.Object3D();
    const carCornerNodes = [
      new THREE.Object3D(),
      new THREE.Object3D(),
      new THREE.Object3D(),
      new THREE.Object3D(),
    ];
    rampLocal.add(anchorStart, anchorFinish, anchorS);
    carGroup.add(anchorCard, ...carCornerNodes);

    const anchorH = new THREE.Object3D();
    const anchorSetSquare = new THREE.Object3D();
    verticalRulerGroup.add(anchorH, anchorSetSquare, anchorEye);

    const rt = {
      presetId: 'bench',
      width: initW,
      height: initH,
      aspect: initAspect,
      targetCamPos: initialFit.position.clone(),
      targetLookAt: initialFit.target.clone(),
      isLerping: false,
    };
    runtimeRef.current = rt;

    const clearBeamColor = new THREE.Color(0x00d4aa);
    const interruptedBeamColor = new THREE.Color(0xff6b35);
    const tmpWorldPos = new THREE.Vector3();

    const renderFrame = () => {
      const p = propsRef.current;
      const live = motionRef ? motionRef.current : p.currentMotion;
      // BUG-02: physicalTravelM coasts cleanly past FINISH / GATE 2 to the end bumper cushion
      const travelM = live?.physicalTravelM ?? live?.s ?? 0;
      const audit = p.setupAudit;
      const isRulerFixed = !audit || Boolean(audit.rulerFixed);
      const isEyeFixed = !audit || Boolean(audit.eyeFixed);

      const curAngleDeg = computeRampAngleDeg(p.rampHeightM, p.rampLengthM);
      const angleRad = (curAngleDeg * Math.PI) / 180;
      rampPivot.rotation.z = -angleRad;

      // Update vertical ruler & 90 degree set-square position just left of raised ramp end
      const topWorldX = PIVOT_X - RAMP_LENGTH_M * Math.cos(angleRad);
      const topWorldY = BENCH_Y + RAMP_THICKNESS + RAMP_LENGTH_M * Math.sin(angleRad);
      verticalRulerGroup.position.set(topWorldX - 0.11, BENCH_Y, 0.02);
      verticalRulerPivot.rotation.z = isRulerFixed ? 0 : 0.24;
      setSquareMesh.visible = isRulerFixed;
      heightPointer.visible = isRulerFixed;
      heightPointer.position.set(0.062, topWorldY, 0);
      anchorH.position.set(0.0, Math.max(0.09, topWorldY * 0.92), 0.012);
      anchorSetSquare.position.set(0.045, 0.032, 0.012);

      // Stack wooden elevation blocks cleanly under raised ramp end
      const supportDist = RAMP_LENGTH_M - 0.1;
      const supportWorldX = PIVOT_X - supportDist * Math.cos(angleRad);
      const visibleBlocks = Math.min(blockPool.length, Math.max(1, Math.round(p.rampHeightM / 0.05)));
      const supportTotalH = Math.max(0.04, supportDist * Math.sin(angleRad));
      const perBlockScale = supportTotalH / (visibleBlocks * blockUnitH);
      for (let i = 0; i < blockPool.length; i += 1) {
        const blk = blockPool[i];
        if (i < visibleBlocks) {
          blk.visible = true;
          blk.scale.y = perBlockScale;
          blk.position.set(
            supportWorldX,
            BENCH_Y + (i + 0.5) * blockUnitH * perBlockScale,
            0
          );
        } else {
          blk.visible = false;
        }
      }

      const startM = START_MARK_M;
      const finishM = Math.min(RAMP_LENGTH_M - 0.04, startM + p.trackDistanceM);
      startStrip.position.x = startM;
      finishStrip.position.x = finishM;

      const spanLen = Math.max(0.05, finishM - startM);
      sSpanRail.scale.x = spanLen;
      sSpanRail.position.x = (startM + finishM) / 2;

      const isLG = p.timingMode === 'light_gates';
      const showEyeSightline = Boolean(p.setupAudit?.active) || Boolean(p.showAo3Hints);
      gate1.grp.visible = isLG;
      gate2.grp.visible = isLG;
      sightlineMesh.visible = showEyeSightline;

      const carFrontM = Math.min(RAMP_LENGTH_M - 0.025, startM + travelM);
      carGroup.position.set(carFrontM, 0, 0);
      cardGroup.visible = isLG;
      cardGroup.scale.x = p.cardLengthM;
      anchorCard.position.set(-p.cardLengthM * 0.5, wheelR + 0.082, 0);

      // Update toy car (+ optional card) bounding corners so projected labels stay cleanly off the car
      const carTopY = isLG ? wheelR + 0.084 : wheelR + 0.048;
      carCornerNodes[0].position.set(0.008, 0, carW / 2);
      carCornerNodes[1].position.set(-carLen - 0.008, 0, -carW / 2);
      carCornerNodes[2].position.set(0.008, carTopY, -carW / 2);
      carCornerNodes[3].position.set(-carLen - 0.008, carTopY, carW / 2);

      const wheelRot = travelM / wheelR;
      for (const wh of wheels) {
        wh.rotation.z = -wheelRot;
      }

      if (isLG) {
        gate1.grp.position.x = startM;
        gate2.grp.position.x = finishM;
        const gateState = computeGateInterruptState({
          carFrontM,
          startMarkM: startM,
          finishMarkM: finishM,
          cardLengthM: p.cardLengthM,
        });

        const updateGateBeam = (gate, broken) => {
          const activeColor = broken ? interruptedBeamColor : clearBeamColor;
          gate.beamMat.color.copy(activeColor);
          gate.ledMat.color.copy(activeColor);
          gate.podMat.color.copy(activeColor);
          gate.beamMat.opacity = broken ? 1.0 : 0.88;
        };
        updateGateBeam(gate1, gateState.gate1Interrupted);
        updateGateBeam(gate2, gateState.gate2Interrupted);
      }

      // Position AO3 3D anchor points directly on each physical apparatus feature
      const gateAnchorY = isLG ? 0.155 : 0.014;
      anchorStart.position.set(startM, gateAnchorY, 0);
      anchorFinish.position.set(finishM, gateAnchorY, 0);
      anchorS.position.set((startM + finishM) / 2, 0.005, RAMP_WIDTH / 2 + 0.06);
      // Anchor eye-level parallax sightline strictly to the vertical metre ruler at ramp height h
      const eyeRulerY = Math.max(0.11, topWorldY);
      sightlineMesh.position.set(-0.085, isEyeFixed ? eyeRulerY : eyeRulerY + 0.055, 0.014);
      sightlineMesh.rotation.z = isEyeFixed ? Math.PI / 2 : Math.PI / 2 - 0.34;
      sightlineMat.color.setHex(isEyeFixed ? 0xa79bff : 0xff6b35);
      anchorEye.position.set(-0.145, isEyeFixed ? eyeRulerY : eyeRulerY + 0.072, 0.014);

      if (rt.isLerping) {
        camera.position.lerp(rt.targetCamPos, 0.14);
        currentLookAt.lerp(rt.targetLookAt, 0.14);
        camera.lookAt(currentLookAt);
        if (
          camera.position.distanceTo(rt.targetCamPos) < 0.008 &&
          currentLookAt.distanceTo(rt.targetLookAt) < 0.008
        ) {
          camera.position.copy(rt.targetCamPos);
          currentLookAt.copy(rt.targetLookAt);
          camera.lookAt(currentLookAt);
          rt.isLerping = false;
        }
      }

      const useSculta = p.modelVariant === 'sculta' && Boolean(scultaNodes);
      staticBenchGroup.visible = !useSculta;
      verticalRulerGroup.visible = !useSculta;
      if (useSculta) { for (const blk of blockPool) blk.visible = false; }
      rampPivot.visible = !useSculta;
      scultaRoot.visible = useSculta;

      if (useSculta && scultaNodes) {
        // Exact articulated hinge kinematics per sculta_articulation_spec.json (12-node GLB)
        const clampedH = Math.min(0.3, Math.max(0.1, p.rampHeightM));
        const theta = Math.asin(clampedH / RAMP_LENGTH_M);
        if (scultaNodes.rampPlankGroup) {
          scultaNodes.rampPlankGroup.rotation.z = -theta;
        }
        if (scultaNodes.supportBlocksGroup) {
          const supportH = Math.max(
            0.04,
            1.1 * Math.sin(theta) - 0.07 * Math.tan(theta) - 0.002
          );
          scultaNodes.supportBlocksGroup.scale.y = supportH / 0.18;
          scultaNodes.supportBlocksGroup.position.x = 0.6 - 1.1 * Math.cos(theta);
        }

        // Spot the Error vertical ruler tilt (+0.22 rad) & 90 degree set square visibility
        if (scultaNodes.verticalRulerGroup) {
          scultaNodes.verticalRulerGroup.rotation.z = !isRulerFixed ? 0.22 : 0;
        }
        if (scultaNodes.setSquareGroup) {
          scultaNodes.setSquareGroup.visible = isRulerFixed;
        }

        // Toy car moves cleanly in ramp_plank_group local X from s = 0.00 m to BUG-02 coast-through 1.17 m
        // card_strip_mesh is a child of toy_car_group so only its visibility toggles (never double-translated)
        const liveElapsed = live?.elapsedS ?? live?.t ?? 0;
        const relPos = Math.max(0, carFrontM - startM);
        const atRest = relPos <= 1e-4 && liveElapsed <= 1e-4;
        const scultaCarPos = atRest ? 0 : Math.min(1.17, relPos);
        if (scultaNodes.toyCarGroup) {
          scultaNodes.toyCarGroup.position.set(scultaCarPos - RAMP_LENGTH_M, 0.022, 0);
        }
        if (scultaNodes.cardStripMesh) {
          scultaNodes.cardStripMesh.visible = isLG;
        }

        // Slide Finish stripe and Gate 2 cleanly along plank local X to current trackDistanceM
        const finishLocalX = p.trackDistanceM - RAMP_LENGTH_M;
        scultaNodes.finishStripe.position.set(finishLocalX, 0.0238, 0);
        if (scultaNodes.gate1ArchGroup) {
          scultaNodes.gate1ArchGroup.visible = isLG;
          scultaNodes.gate1ArchGroup.position.set(-RAMP_LENGTH_M, 0.022, 0);
        }
        if (scultaNodes.gate2ArchGroup) {
          scultaNodes.gate2ArchGroup.visible = isLG;
          scultaNodes.gate2ArchGroup.position.set(finishLocalX, 0.022, 0);
        }

        // Optical beams: idle #00D4AA at rest (Light-Gate Start Rule), interrupted #FF6B35 as 0.10 m card crosses
        const g1Hit = !atRest && scultaCarPos > 0.002 && scultaCarPos <= p.cardLengthM;
        const g2Hit = !atRest && Math.abs(scultaCarPos - p.trackDistanceM) <= p.cardLengthM / 2;
        if (scultaNodes.gate1Beam?.material) {
          const hex1 = g1Hit ? 0xff6b35 : 0x00d4aa;
          scultaNodes.gate1Beam.material.color.setHex(hex1);
          if (scultaNodes.gate1Beam.material.emissive) {
            scultaNodes.gate1Beam.material.emissive.setHex(hex1);
          }
        }
        if (scultaNodes.gate2Beam?.material) {
          const hex2 = g2Hit ? 0xff6b35 : 0x00d4aa;
          scultaNodes.gate2Beam.material.color.setHex(hex2);
          if (scultaNodes.gate2Beam.material.emissive) {
            scultaNodes.gate2Beam.material.emissive.setHex(hex2);
          }
        }

        // Position Sculta eye-level sightline strictly at the vertical metre ruler + update callout anchors
        const scultaRulerTopY = 0.04 + clampedH;
        scultaNodes.eyeSight.visible = showEyeSightline;
        scultaNodes.eyeSight.position.set(
          -0.675,
          isEyeFixed ? scultaRulerTopY : scultaRulerTopY + 0.055,
          0.155
        );
        scultaNodes.eyeSight.rotation.z = isEyeFixed ? Math.PI / 2 : Math.PI / 2 - 0.34;
        scultaNodes.eyeSightMat.color.setHex(isEyeFixed ? 0xa79bff : 0xff6b35);

        scultaNodes.anchors.h.position.set(0, Math.max(0.11, clampedH), 0);
        scultaNodes.anchors.start.position.set(-RAMP_LENGTH_M, isLG ? 0.168 : 0.036, 0);
        scultaNodes.anchors.finish.position.set(finishLocalX, isLG ? 0.168 : 0.036, 0);
        scultaNodes.anchors.s.position.set(p.trackDistanceM / 2 - RAMP_LENGTH_M, 0.018, 0.10);
        scultaNodes.anchors.eye.position.set(
          -0.74,
          isEyeFixed ? scultaRulerTopY : scultaRulerTopY + 0.072,
          0.155
        );

        scultaRoot.updateMatrixWorld(true);
        scultaBox = new THREE.Box3().setFromObject(scultaRoot);
        if (rt.lastFittedVariant !== 'sculta' || Math.abs((rt.lastFittedH || 0) - p.rampHeightM) > 1e-4) {
          const activePreset = CAMERA_PRESETS.find((pr) => pr.id === rt.presetId) || CAMERA_PRESETS[1];
          const tightFit = computeFittedCamera(activePreset, rt.width / Math.max(1, rt.height), p.rampHeightM, scultaBox);
          rt.targetCamPos.copy(tightFit.position);
          rt.targetLookAt.copy(tightFit.target);
          camera.position.copy(tightFit.position);
          currentLookAt.copy(tightFit.target);
          camera.lookAt(currentLookAt);
          rt.lastFittedVariant = 'sculta';
          rt.lastFittedH = p.rampHeightM;
        }
      } else if (rt.lastFittedVariant === 'sculta') {
        const activePreset = CAMERA_PRESETS.find((pr) => pr.id === rt.presetId) || CAMERA_PRESETS[1];
        const classicFit = computeFittedCamera(activePreset, rt.width / Math.max(1, rt.height), p.rampHeightM, null);
        rt.targetCamPos.copy(classicFit.position);
        rt.targetLookAt.copy(classicFit.target);
        camera.position.copy(classicFit.position);
        currentLookAt.copy(classicFit.target);
        camera.lookAt(currentLookAt);
        rt.lastFittedVariant = 'classic';
      }

      scene.updateMatrixWorld();
      renderer.render(scene, camera);

      // Project crisp perimeter AO3 callout pills + thin leader lines (0 React re-renders)
      const w = rt.width;
      const h = rt.height;
      const calloutEls = {
        h: [labelHRef.current, lineHRef.current, dotHRef.current],
        setSquare: [labelSetSquareRef.current, lineSetSquareRef.current, dotSetSquareRef.current],
        start: [labelStartRef.current, lineStartRef.current, dotStartRef.current],
        finish: [labelFinishRef.current, lineFinishRef.current, dotFinishRef.current],
        s: [labelSRef.current, lineSRef.current, dotSRef.current],
        eye: [labelEyeRef.current, lineEyeRef.current, dotEyeRef.current],
        card: [labelCardRef.current, lineCardRef.current, dotCardRef.current],
      };

      if (!p.showLabels) {
        for (const [lbl, ln, dt] of Object.values(calloutEls)) {
          applyCalloutVisual(null, lbl, ln, dt);
        }
        return;
      }

      // Project toy car bounding box into screen space so labels never overlap the car
      let minCarX = Infinity;
      let maxCarX = -Infinity;
      let minCarY = Infinity;
      let maxCarY = -Infinity;
      for (const node of carCornerNodes) {
        node.getWorldPosition(tmpWorldPos);
        const pt = projectWorldToScreen(tmpWorldPos, camera, w, h);
        if (!pt) continue;
        minCarX = Math.min(minCarX, pt.x);
        maxCarX = Math.max(maxCarX, pt.x);
        minCarY = Math.min(minCarY, pt.y);
        maxCarY = Math.max(maxCarY, pt.y);
      }
      const carBox =
        Number.isFinite(minCarX) && Number.isFinite(minCarY)
          ? { left: minCarX, right: maxCarX, top: minCarY, bottom: maxCarY }
          : null;

      const projectAnchor = (node) => {
        node.getWorldPosition(tmpWorldPos);
        return projectWorldToScreen(tmpWorldPos, camera, w, h);
      };

      const activeAnchors = useSculta && scultaNodes?.anchors
        ? scultaNodes.anchors
        : {
            h: anchorH,
            setSquare: anchorSetSquare,
            start: anchorStart,
            finish: anchorFinish,
            s: anchorS,
            eye: anchorEye,
          };
      const pH = projectAnchor(activeAnchors.h);
      const showVerboseHints = Boolean(p.setupAudit?.active) || Boolean(p.showAo3Hints);
      const pSet = projectAnchor(activeAnchors.setSquare);
      const pStart = projectAnchor(activeAnchors.start);
      const pFinish = projectAnchor(activeAnchors.finish);
      const pS = projectAnchor(activeAnchors.s);
      const pEye = showVerboseHints ? projectAnchor(activeAnchors.eye) : null;
      const pCard = showVerboseHints && isLG && !useSculta ? projectAnchor(anchorCard) : null;

      const measure = (el, fallbackW, fallbackH = 20) => ({
        width: el?.offsetWidth || fallbackW,
        height: el?.offsetHeight || fallbackH,
      });

      const resolved = resolvePerimeterCallouts({
        viewport: { width: w, height: h },
        carBox,
        items: [
          {
            id: 'h',
            zone: 'left',
            anchorX: pH?.x ?? 0,
            anchorY: pH?.y ?? 0,
            visible: Boolean(pH),
            ...measure(labelHRef.current, 108),
          },
          {
            id: 'setSquare',
            zone: 'left',
            anchorX: pSet?.x ?? 0,
            anchorY: pSet?.y ?? 0,
            visible: Boolean(pSet) && isRulerFixed,
            ...measure(labelSetSquareRef.current, 92),
          },
          {
            id: 'start',
            zone: 'top',
            priority: 1,
            anchorX: pStart?.x ?? 0,
            anchorY: pStart?.y ?? 0,
            preferredOffsetX: -24,
            visible: Boolean(pStart),
            ...measure(labelStartRef.current, isLG ? 94 : 112),
          },
          {
            id: 'eye',
            zone: 'left',
            priority: 2,
            anchorX: pEye?.x ?? 0,
            anchorY: pEye?.y ?? 0,
            visible: Boolean(pEye),
            ...measure(labelEyeRef.current, 142),
          },
          {
            id: 'card',
            zone: 'top',
            priority: 3,
            anchorX: pCard?.x ?? 0,
            anchorY: pCard?.y ?? 0,
            preferredOffsetY: -20,
            visible: Boolean(pCard),
            ...measure(labelCardRef.current, 72),
          },
          {
            id: 'finish',
            zone: 'top',
            priority: 4,
            anchorX: pFinish?.x ?? 0,
            anchorY: pFinish?.y ?? 0,
            preferredOffsetX: 28,
            visible: Boolean(pFinish),
            ...measure(labelFinishRef.current, isLG ? 98 : 74),
          },
          {
            id: 's',
            zone: 'bottom',
            anchorX: pS?.x ?? 0,
            anchorY: pS?.y ?? 0,
            visible: Boolean(pS),
            ...measure(labelSRef.current, 118),
          },
        ],
      });

      for (const [id, [lbl, ln, dt]] of Object.entries(calloutEls)) {
        applyCalloutVisual(resolved[id], lbl, ln, dt);
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      let didResize = false;
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(220, Math.floor(entry.contentRect.height));
        if (w === rt.width && h === rt.height) continue;
        const aspect = w / h;
        rt.width = w;
        rt.height = h;
        rt.aspect = aspect;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);

        const preset = CAMERA_PRESETS.find((p) => p.id === rt.presetId) || CAMERA_PRESETS[1];
        const fitted = computeFittedCamera(preset, aspect, propsRef.current.rampHeightM);
        rt.targetCamPos.copy(fitted.position);
        rt.targetLookAt.copy(fitted.target);
        if (!rt.isLerping) {
          camera.position.copy(fitted.position);
          currentLookAt.copy(fitted.target);
          camera.lookAt(currentLookAt);
        }
        didResize = true;
      }
      if (didResize) {
        renderFrame();
      }
    });
    resizeObserver.observe(container);

    // Render synchronously on mount so the canvas is never blank before the first rAF
    renderFrame();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      renderFrame();
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposeSceneResources(scene);
      gradientMap.dispose();
      rulerTex?.dispose();
      verticalRulerTex?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      runtimeRef.current = null;
    };
  }, [motionRef, webglError]);

  if (webglError) {
    return (
      <div className="w-full h-full min-h-[280px] bg-[#0D0D0D] border border-[#FF6B35]/45 rounded-lg p-6 flex flex-col items-center justify-center text-center gap-4">
        <AlertTriangle
          className="w-8 h-8 text-[#FF6B35]"
          style={{ width: 32, height: 32 }}
          aria-hidden="true"
        />
        <div className="space-y-1.5 max-w-md">
          <h3 className="font-studio-display text-base font-semibold text-[#FFFFFF]">
            WebGL2 Fallback Active
          </h3>
          <p className="text-sm text-[#C8CDD5]">{webglError}</p>
        </div>
        {onFallbackTo2D && (
          <button
            type="button"
            onClick={onFallbackTo2D}
            className="min-h-[44px] px-4 py-2 rounded-md bg-[#00D4AA]/15 border border-[#00D4AA]/45 text-[#00D4AA] text-sm font-medium hover:bg-[#00D4AA]/25 transition-colors"
          >
            Switch to Variant A (2D SVG Bench)
          </button>
        )}
      </div>
    );
  }

  const isLightGates = timingMode === 'light_gates';
  const isAuditMode = Boolean(setupAudit);
  const isRulerFixed = !isAuditMode || Boolean(setupAudit.rulerFixed);
  const isEyeFixed = !isAuditMode || Boolean(setupAudit.eyeFixed);
  const hasInteractiveCallout = !isRulerFixed || (!isEyeFixed && !isLightGates);

  return (
    <div className="relative w-full h-full min-h-[210px] bg-[#07090D] border border-[#1F1F1F] rounded-lg overflow-hidden">
      <div
        ref={mountRef}
        className="absolute inset-0 z-0 w-full h-full"
        role="img"
        aria-label={`Procedural 3D ramp bench showing toy car at height ${rampHeightM.toFixed(2)} m over distance ${trackDistanceM.toFixed(2)} m with 90 degree set square, vertical metre ruler, and AO3 measurement labels`}
      />

      {/* Crisp 1px SVG Leader Lines + Anchor Dots connecting 3D apparatus features to Perimeter Callout Pills */}
      <svg
        className="absolute inset-0 z-10 w-full h-full bg-transparent pointer-events-none"
        aria-hidden="true"
      >
        <line
          ref={lineHRef}
          stroke={isRulerFixed ? '#00D4AA' : '#FF6B35'}
          strokeOpacity="0.65"
          strokeWidth="1"
          strokeDasharray="3 2"
          style={{ opacity: 0 }}
        />
        <circle ref={dotHRef} r="2.4" fill={isRulerFixed ? '#00D4AA' : '#FF6B35'} style={{ opacity: 0 }} />

        <line ref={lineSetSquareRef} stroke="#00D4AA" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="3 2" style={{ opacity: 0 }} />
        <circle ref={dotSetSquareRef} r="2.2" fill="#00D4AA" style={{ opacity: 0 }} />

        <line ref={lineStartRef} stroke="#00D4AA" strokeOpacity="0.7" strokeWidth="1" style={{ opacity: 0 }} />
        <circle ref={dotStartRef} r="2.5" fill="#00D4AA" style={{ opacity: 0 }} />

        <line ref={lineFinishRef} stroke="#FF6B35" strokeOpacity="0.7" strokeWidth="1" style={{ opacity: 0 }} />
        <circle ref={dotFinishRef} r="2.5" fill="#FF6B35" style={{ opacity: 0 }} />

        <line ref={lineSRef} stroke="#00D4AA" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 2" style={{ opacity: 0 }} />
        <circle ref={dotSRef} r="2.3" fill="#00D4AA" style={{ opacity: 0 }} />

        <line
          ref={lineEyeRef}
          stroke={isEyeFixed ? '#A79BFF' : '#FF6B35'}
          strokeOpacity="0.7"
          strokeWidth="1"
          strokeDasharray="3 2"
          style={{ opacity: 0 }}
        />
        <circle ref={dotEyeRef} r="2.3" fill={isEyeFixed ? '#A79BFF' : '#FF6B35'} style={{ opacity: 0 }} />

        <line ref={lineCardRef} stroke="#F5F5F5" strokeOpacity="0.65" strokeWidth="1" style={{ opacity: 0 }} />
        <circle ref={dotCardRef} r="2.3" fill="#F5F5F5" stroke="#00D4AA" strokeWidth="0.9" style={{ opacity: 0 }} />
      </svg>

      {/* Projected 3D->2D Perimeter AO3 Measurement Labels cleanly displaced off the toy car */}
      <div
        className="absolute inset-0 z-10 bg-transparent pointer-events-none overflow-hidden"
        aria-hidden={hasInteractiveCallout ? undefined : true}
      >
        {!isRulerFixed ? (
          <button
            ref={labelHRef}
            type="button"
            onClick={() => setupAudit?.onFixRuler?.()}
            className="pointer-events-auto cursor-pointer absolute top-0 left-0 min-h-[44px] min-w-[44px] px-2.5 rounded-md bg-[#0D0D0D]/95 border border-[#FF6B35] font-studio-mono text-[10px] font-semibold text-[#FF6B35] hover:bg-[#FF6B35]/20 inline-flex items-center justify-center whitespace-nowrap transition-colors"
            style={{ opacity: 0 }}
          >
            Tap to fix: Tilted ruler
          </button>
        ) : (
          <div
            ref={labelHRef}
            aria-hidden="true"
            className="absolute top-0 left-0 px-2 py-0.5 rounded bg-[#0D0D0D]/92 border border-[#00D4AA]/60 font-studio-mono text-[9.5px] text-[#00D4AA] whitespace-nowrap"
            style={{ opacity: 0 }}
          >
            {isAuditMode || showAo3Hints ? `Height h = ${rampHeightM.toFixed(2)} m${isAuditMode ? ' ✓' : ''}` : `h = ${rampHeightM.toFixed(2)} m`}
          </div>
        )}

        <div
          ref={labelSetSquareRef}
          aria-hidden="true"
          className="absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#0D0D0D]/92 border border-[#00D4AA]/45 font-studio-mono text-[9px] text-[#00D4AA] whitespace-nowrap"
          style={{ opacity: 0 }}
        >
          90° Set Square
        </div>

        <div
          ref={labelStartRef}
          aria-hidden="true"
          className="absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#0D0D0D]/92 border border-[#00D4AA] font-studio-mono text-[9px] font-semibold text-[#00D4AA] whitespace-nowrap"
          style={{ opacity: 0 }}
        >
          {isLightGates ? (isAuditMode || showAo3Hints ? 'Gate 1 (Start)' : 'Gate 1') : 'Start (fiducial)'}
        </div>

        <div
          ref={labelFinishRef}
          aria-hidden="true"
          className="absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#0D0D0D]/92 border border-[#FF6B35] font-studio-mono text-[9px] font-semibold text-[#FF6B35] whitespace-nowrap"
          style={{ opacity: 0 }}
        >
          {isLightGates ? (isAuditMode || showAo3Hints ? 'Gate 2 (Finish)' : 'Gate 2') : (isAuditMode || showAo3Hints ? 'Finish mark' : 'Finish')}
        </div>

        <div
          ref={labelSRef}
          aria-hidden="true"
          className="absolute top-0 left-0 px-2 py-0.5 rounded bg-[#050505]/94 border border-[#00D4AA]/55 font-studio-mono text-[9.5px] text-[#F5F5F5] whitespace-nowrap"
          style={{ opacity: 0 }}
        >
          {isAuditMode || showAo3Hints ? `Distance s = ${trackDistanceM.toFixed(2)} m` : `s = ${trackDistanceM.toFixed(2)} m`}
        </div>

        {!isEyeFixed ? (
          <button
            ref={labelEyeRef}
            type="button"
            onClick={() => setupAudit?.onFixEye?.()}
            className="pointer-events-auto cursor-pointer absolute top-0 left-0 min-h-[44px] min-w-[44px] px-2.5 rounded-md bg-[#0D0D0D]/95 border border-[#FF6B35] font-studio-mono text-[10px] font-semibold text-[#FF6B35] hover:bg-[#FF6B35]/20 inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
            style={{ opacity: 0 }}
          >
            <Eye className="text-[#FF6B35] shrink-0" style={{ width: 11, height: 11 }} aria-hidden="true" />
            <span>Tap to fix: Ruler parallax</span>
          </button>
        ) : (
          <div
            ref={labelEyeRef}
            aria-hidden="true"
            className="absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#0D0D0D]/94 border border-[#A79BFF]/55 font-studio-mono text-[9px] text-[#C4B5FD] inline-flex items-center gap-1 whitespace-nowrap"
            style={{ opacity: 0 }}
          >
            <Eye
              className="text-[#A79BFF] shrink-0"
              style={{ width: 11, height: 11 }}
              aria-hidden="true"
            />
            <span>{isAuditMode ? 'Eye-level ruler reading ✓' : 'Read ruler at eye level'}</span>
          </div>
        )}

        <div
          ref={labelCardRef}
          aria-hidden="true"
          className="absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#F5F5F5]/95 border border-[#00D4AA] font-studio-mono text-[9px] font-semibold text-[#050505] whitespace-nowrap"
          style={{ opacity: 0 }}
        >
          {cardLengthM.toFixed(2)} m card
        </div>
      </div>

      {/* Top-Left Camera Presets + Labels Toggle (single-row down to 1024px tablet) */}
      <div className="absolute top-2 left-2 z-20 max-w-[calc(100%-185px)] flex flex-wrap items-center gap-1">
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="3D camera view presets"
        >
          {CAMERA_PRESETS.map((preset) => {
            const active = cameraPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectCamera(preset.id)}
                aria-pressed={active}
                className={[
                  'min-h-[32px] px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap backdrop-blur-sm transition-colors',
                  active
                    ? 'bg-[#00D4AA]/20 text-[#00D4AA] border-[#00D4AA]/55'
                    : 'bg-[#0D0D0D]/85 text-[#D1D5DB] border-white/[0.12] hover:bg-[#141414]',
                ].join(' ')}
              >
                <Eye
                  className="shrink-0"
                  style={{ width: 12, height: 12 }}
                  aria-hidden="true"
                />
                <span>{preset.id === 'eye' ? 'Eye Level' : preset.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowLabels((prev) => !prev)}
          aria-pressed={showLabels}
          aria-label={showLabels ? 'Hide 3D measurement labels' : 'Show 3D measurement labels'}
          className={[
            'min-h-[32px] px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap backdrop-blur-sm transition-colors',
            showLabels
              ? 'bg-[#00D4AA]/18 text-[#00D4AA] border-[#00D4AA]/50'
              : 'bg-[#0D0D0D]/85 text-[#9CA3AF] border-white/[0.12] hover:text-[#F5F5F5] hover:bg-[#141414]',
          ].join(' ')}
        >
          <Tag
            className="shrink-0"
            style={{ width: 12, height: 12 }}
            aria-hidden="true"
          />
          <span>Labels</span>
        </button>

        {!isAuditMode && (
          <button
            type="button"
            onClick={() => setShowAo3Hints((prev) => !prev)}
            aria-pressed={showAo3Hints}
            aria-label={showAo3Hints ? 'Hide AO3 instructional hints' : 'Show AO3 instructional hints'}
            className={[
              'min-h-[32px] px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap backdrop-blur-sm transition-colors',
              showAo3Hints
                ? 'bg-[#A79BFF]/18 text-[#C4B5FD] border-[#A79BFF]/50'
                : 'bg-[#0D0D0D]/85 text-[#9CA3AF] border-white/[0.12] hover:text-[#F5F5F5] hover:bg-[#141414]',
            ].join(' ')}
          >
            <span>AO3 Hints</span>
          </button>
        )}
      </div>

      {/* Live 3D Instrument Readout Box */}
      <div
        className={[
          'absolute top-2 right-2 z-20 bg-[#0D0D0D]/92 border rounded-md px-2.5 py-1.5 pointer-events-none',
          isLightGates ? 'border-[#00D4AA]/45' : 'border-[#1F1F1F]',
        ].join(' ')}
      >
        <div className="font-studio-mono text-[9px] uppercase tracking-wider text-[#9CA3AF]">
          {isLightGates ? 'LIGHT GATE DATA LOGGER' : 'HANDHELD STOPWATCH'}
        </div>
        <div className="font-studio-mono tabular-nums text-xs font-semibold flex items-center gap-2.5">
          <span className="text-[#00D4AA]">
            t = {(currentMotion?.t ?? 0).toFixed(isLightGates ? 3 : 2)} s
          </span>
          <span className="text-[#F5F5F5]">
            v = {(currentMotion?.v ?? 0).toFixed(2)} m/s
          </span>
        </div>
        <div className="font-studio-mono tabular-nums text-[10px] text-[#9CA3AF]">
          s = {(currentMotion?.s ?? 0).toFixed(2)} m · card {cardLengthM.toFixed(2)} m
        </div>
      </div>

      {/* Bottom AO3 Legend Strip matching Variant A */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-2.5 py-1 bg-[#0D0F13]/90 border-t border-[#1F1F1F] flex items-center justify-between gap-2 pointer-events-none font-studio-mono text-[9.5px] text-[#9CA3AF]">
        <span className="truncate">
          {modelVariant === 'sculta'
            ? 'VARIANT C: 3D CAD (SCULTA) · 90° SET SQUARE TO BENCH'
            : 'VARIANT B: 3D CLASSIC RAMP · 90° SET SQUARE TO BENCH'}
        </span>
        <span className="shrink-0">
          SLOPE {angleDeg.toFixed(1)}° · RUNWAY {rampLengthM.toFixed(2)} m
        </span>
      </div>
    </div>
  );
}
