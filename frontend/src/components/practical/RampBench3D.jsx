import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { Eye, AlertTriangle } from 'lucide-react';
import {
  RAMP_LENGTH_M,
  DEFAULT_CARD_LENGTH_M,
  computeRampAngleDeg,
} from '../../lib/rampLabPhysics';

const RAMP_WIDTH = 0.22;
const RAMP_THICKNESS = 0.028;
const PIVOT_X = 0.6;
const BENCH_Y = 0;

const CAMERA_PRESETS = Object.freeze([
  {
    id: 'side',
    label: 'Side: Eye Level',
    position: [0.0, 0.28, 1.78],
    target: [0.0, 0.16, 0],
  },
  {
    id: 'bench',
    label: '3/4 Lab Bench',
    position: [0.36, 0.72, 1.48],
    target: [0.0, 0.16, 0],
  },
]);

function detectWebgl2Error() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  try {
    const testCanvas = document.createElement('canvas');
    const gl2 = testCanvas.getContext('webgl2');
    if (!gl2) {
      return 'WebGL2 is unavailable on this browser or tablet. Switching to Variant A (2D SVG Bench) keeps full functionality.';
    }
    return null;
  } catch {
    return 'WebGL2 context could not be created. Use Variant A (2D SVG Bench) instead.';
  }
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

/**
 * Variant B: Procedural Toon-Shaded 3D Ramp Bench using vanilla Three.js.
 * Lazy-loaded only when Variant B is selected; caps DPR <= 2, provides 2
 * tablet camera presets, disposes all GPU resources on unmount, and falls
 * back gracefully to Variant A if WebGL2 is unavailable.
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
}) {
  const mountRef = useRef(null);
  const runtimeRef = useRef(null);
  const propsRef = useRef({
    rampHeightM,
    rampLengthM,
    trackDistanceM,
    timingMode,
    cardLengthM,
    currentMotion,
  });

  const [cameraPreset, setCameraPreset] = useState('bench');
  const [webglError, setWebglError] = useState(detectWebgl2Error);

  useEffect(() => {
    propsRef.current = {
      rampHeightM,
      rampLengthM,
      trackDistanceM,
      timingMode,
      cardLengthM,
      currentMotion,
    };
  }, [rampHeightM, rampLengthM, trackDistanceM, timingMode, cardLengthM, currentMotion]);

  const handleSelectCamera = useCallback((presetId) => {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId) || CAMERA_PRESETS[1];
    setCameraPreset(preset.id);
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.targetCamPos.set(...preset.position);
    rt.targetLookAt.set(...preset.target);
    rt.isLerping = true;
  }, []);

  useEffect(() => {
    if (webglError) return undefined;
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      const canvas = document.createElement('canvas');
      const gl2 = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
      if (!gl2) {
        queueMicrotask(() => {
          setWebglError('WebGL2 context could not be initialized on this device.');
        });
        return undefined;
      }
      renderer = new THREE.WebGLRenderer({ canvas, context: gl2, antialias: true });
    } catch {
      queueMicrotask(() => {
        setWebglError('WebGL2 renderer failed to start on this device.');
      });
      return undefined;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || 680, container.clientHeight || 360);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren(renderer.domElement);

    const onContextLost = (e) => {
      e.preventDefault();
      setWebglError('WebGL2 graphics context was interrupted. Switch back to Variant A (2D SVG).');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090d);

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 680) / Math.max(1, container.clientHeight || 360),
      0.05,
      16
    );
    camera.position.set(...CAMERA_PRESETS[1].position);
    const currentLookAt = new THREE.Vector3(...CAMERA_PRESETS[1].target);
    camera.lookAt(currentLookAt);

    // Clean diagram lighting for MeshToonMaterial
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.72);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(1.4, 2.4, 1.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x00d4aa, 0.45);
    rimLight.position.set(-1.6, 1.2, -1.4);
    scene.add(rimLight);

    const gradientMap = createToonGradientMap();

    // Static bench group
    const staticBenchGroup = new THREE.Group();
    const benchMat = new THREE.MeshToonMaterial({ color: 0x151921, gradientMap });
    const benchMesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.8), benchMat);
    benchMesh.position.set(0, BENCH_Y - 0.025, 0);
    addOutlineEdges(benchMesh, 0x2c3442, 0.7);
    staticBenchGroup.add(benchMesh);

    // Calibrated bench reference grid lines
    const gridHelper = new THREE.GridHelper(1.8, 18, 0x00d4aa, 0x1f2430);
    gridHelper.position.set(0, BENCH_Y + 0.001, 0);
    gridHelper.scale.set(1, 1, 0.42);
    staticBenchGroup.add(gridHelper);
    scene.add(staticBenchGroup);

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
    rampPivot.position.set(PIVOT_X, BENCH_Y, 0);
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

    // Fiducial Start & Finish strips
    const startStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.003, RAMP_WIDTH + 0.04),
      new THREE.MeshBasicMaterial({ color: 0x00d4aa })
    );
    startStrip.position.set(0.04, 0.002, 0.015);
    rampLocal.add(startStrip);

    const finishStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.003, RAMP_WIDTH + 0.04),
      new THREE.MeshBasicMaterial({ color: 0xff6b35 })
    );
    finishStrip.position.set(0.84, 0.002, 0.015);
    rampLocal.add(finishStrip);

    // Dual Light Gates (toggled visible in light_gates mode)
    const buildGate = (hex) => {
      const grp = new THREE.Group();
      const postMat = new THREE.MeshToonMaterial({ color: 0x1e242e, gradientMap });
      const h = 0.12;
      const zOff = RAMP_WIDTH / 2 + 0.016;
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.018, h, 0.018), postMat);
        post.position.set(0, h / 2, s * zOff);
        addOutlineEdges(post, 0x050505, 0.65);
        grp.add(post);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, zOff * 2 + 0.018), postMat);
      bridge.position.set(0, h + 0.007, 0);
      addOutlineEdges(bridge, 0x050505, 0.65);
      grp.add(bridge);

      const beamMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85 });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, zOff * 2 - 0.01, 8), beamMat);
      beam.rotation.x = Math.PI / 2;
      beam.position.set(0, 0.064, 0);
      grp.add(beam);
      return { grp, beamMat, baseColor: new THREE.Color(hex) };
    };

    const gate1 = buildGate(0x00d4aa);
    const gate2 = buildGate(0xff6b35);
    rampLocal.add(gate1.grp);
    rampLocal.add(gate2.grp);

    // Toon-shaded Toy Car with rotating wheels & optional interrupt card strip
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
    addOutlineEdges(cardMesh, 0x00d4aa, 0.8);
    cardGroup.add(cardMesh);
    cardGroup.position.set(0, wheelR + 0.036, 0);
    carGroup.add(cardGroup);
    rampLocal.add(carGroup);

    const rt = {
      targetCamPos: new THREE.Vector3(...CAMERA_PRESETS[1].position),
      targetLookAt: new THREE.Vector3(...CAMERA_PRESETS[1].target),
      isLerping: false,
    };
    runtimeRef.current = rt;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(220, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const brokenColor = new THREE.Color(0xfbbf24);
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const p = propsRef.current;
      const live = motionRef ? motionRef.current : p.currentMotion;
      const travelM = live?.s ?? 0;

      const angleDeg = computeRampAngleDeg(p.rampHeightM, p.rampLengthM);
      const angleRad = (angleDeg * Math.PI) / 180;
      rampPivot.rotation.z = -angleRad;

      // Stack wooden elevation blocks cleanly under raised ramp end
      const supportDist = RAMP_LENGTH_M - 0.1;
      const supportWorldX = PIVOT_X - supportDist * Math.cos(angleRad);
      const visibleBlocks = Math.min(blockPool.length, Math.max(1, Math.round(p.rampHeightM / 0.05)));
      const supportTotalH = Math.max(0.04, supportDist * Math.sin(angleRad) - RAMP_THICKNESS);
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

      const startM = 0.04;
      const finishM = Math.min(RAMP_LENGTH_M - 0.04, startM + p.trackDistanceM);
      startStrip.position.x = startM;
      finishStrip.position.x = finishM;

      const isLG = p.timingMode === 'light_gates';
      gate1.grp.visible = isLG;
      gate2.grp.visible = isLG;

      const carFrontM = Math.min(RAMP_LENGTH_M - 0.03, startM + travelM);
      carGroup.position.set(carFrontM, 0, 0);
      cardGroup.visible = isLG;
      cardGroup.scale.x = p.cardLengthM;

      const wheelRot = travelM / wheelR;
      for (const wh of wheels) {
        wh.rotation.z = -wheelRot;
      }

      if (isLG) {
        gate1.grp.position.x = startM;
        gate2.grp.position.x = finishM;
        const g1Broken = carFrontM >= startM && carFrontM - p.cardLengthM <= startM;
        const g2Broken = carFrontM >= finishM && carFrontM - p.cardLengthM <= finishM;
        gate1.beamMat.color.copy(g1Broken ? brokenColor : gate1.baseColor);
        gate2.beamMat.color.copy(g2Broken ? brokenColor : gate2.baseColor);
      }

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

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposeSceneResources(scene);
      gradientMap.dispose();
      rulerTex?.dispose();
      renderer.dispose();
      runtimeRef.current = null;
    };
  }, [motionRef, webglError]);

  if (webglError) {
    return (
      <div className="w-full min-h-[340px] bg-[#0D0D0D] border border-[#FF6B35]/45 rounded-lg p-6 flex flex-col items-center justify-center text-center gap-4">
        <AlertTriangle className="w-8 h-8 text-[#FF6B35]" aria-hidden="true" />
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

  return (
    <div className="relative w-full bg-[#07090D] border border-[#1F1F1F] rounded-lg overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-[340px] sm:h-[385px]"
        role="img"
        aria-label={`Procedural 3D ramp bench showing toy car at height ${rampHeightM.toFixed(2)} m over distance ${trackDistanceM.toFixed(2)} m`}
      />

      {/* 2 Clean Tablet Camera Preset Buttons */}
      <div
        className="absolute top-3 left-3 flex flex-wrap items-center gap-2"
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
                'min-h-[44px] px-3 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors',
                active
                  ? 'bg-[#00D4AA]/20 text-[#00D4AA] border-[#00D4AA]/55'
                  : 'bg-[#0D0D0D]/85 text-[#D1D5DB] border-white/[0.12] hover:bg-[#141414]',
              ].join(' ')}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Live 3D Readout Pill */}
      <div className="absolute top-3 right-3 bg-[#0D0D0D]/90 border border-[#1F1F1F] rounded-md px-3 py-2 pointer-events-none">
        <div className="font-studio-mono text-[9.5px] uppercase tracking-wider text-[#9CA3AF]">
          VARIANT B: 3D TOON RAMP
        </div>
        <div className="font-studio-mono tabular-nums text-xs font-semibold text-[#00D4AA]">
          t = {(currentMotion?.t ?? 0).toFixed(timingMode === 'light_gates' ? 3 : 2)} s · v ={' '}
          {(currentMotion?.v ?? 0).toFixed(2)} m/s
        </div>
        <div className="font-studio-mono tabular-nums text-[10.5px] text-[#9CA3AF]">
          h = {rampHeightM.toFixed(2)} m · s = {trackDistanceM.toFixed(2)} m
        </div>
      </div>
    </div>
  );
}
