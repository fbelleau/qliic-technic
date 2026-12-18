import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  pointInPolygon,
  renderCanvas3DScene,
  type Canvas3DPartInstance,
  type ProjectedHitFace,
} from '../three/canvas3dFallback';
import { createTechnicPartMesh } from '../three/technicGeometry';
import {
  addStudioLights,
  applyStudioEnvironment,
  createContactShadowPlane,
  createDraftingFloor,
  createStudioRenderer,
  getWebGLDiagnostic,
  resetWebGLDiagnostic,
} from '../three/webglEnv';
import type { PlacedPart, TechnicProject } from '../types/technic';

export interface SelectedPartInfo {
  uid: string;
  partId: string;
  color: PlacedPart['color'];
  stepNumber: number;
}

interface TechnicAssemblyViewerProps {
  project: TechnicProject;
  currentStep: number;
  onStepChange: (step: number) => void;
  selectedPartUid: string | null;
  onSelectPart: (info: SelectedPartInfo | null) => void;
  highlightNewParts: boolean;
}

interface AnimatedPartEntry {
  wrapper: THREE.Group;
  innerSpinGroup: THREE.Group;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  isCurrentStep: boolean;
  placed: PlacedPart;
  stepNumber: number;
}

type CameraPresetId = 'step' | 'iso' | 'front' | 'top';

const DEG2RAD = Math.PI / 180;
const _targetPos = new THREE.Vector3();

export const TechnicAssemblyViewer: React.FC<TechnicAssemblyViewerProps> = ({
  project,
  currentStep,
  onStepChange,
  selectedPartUid,
  onSelectPart,
  highlightNewParts,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [ghostPrevious, setGhostPrevious] = useState(false);
  const [animateMechanism, setAnimateMechanism] = useState(false);
  const [showEdges, setShowEdges] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('step');
  const [webglRetryTick, setWebglRetryTick] = useState(0);
  const [webglBlockedReason, setWebglBlockedReason] = useState<string | null>(null);
  const [showWebglHelp, setShowWebglHelp] = useState(false);

  // Shared animation & camera state ref (used by both WebGL and Canvas 3D fallback)
  const stateRef = useRef({
    explodeTarget: 0,
    explodeCurrent: 0,
    dropProgress: 0,
    animateMechanism: false,
    spinAngle: 0,
    camTransitionActive: false,
    camGoalPos: new THREE.Vector3(13, 9.5, 13.5),
    camGoalTarget: new THREE.Vector3(0, 2.5, 0),
    // Current props mirrored for Canvas 3D fallback rendering
    project,
    currentStep,
    ghostPrevious: false,
    highlightNewParts: true,
    selectedPartUid: null as string | null,
    showEdges: false,
  });

  stateRef.current.project = project;
  stateRef.current.currentStep = currentStep;
  stateRef.current.ghostPrevious = ghostPrevious;
  stateRef.current.highlightNewParts = highlightNewParts;
  stateRef.current.selectedPartUid = selectedPartUid;
  stateRef.current.showEdges = showEdges;

  const sceneRefs = useRef<{
    mode: 'webgl' | 'canvas2d';
    assemblyRoot: THREE.Group | null;
    entries: AnimatedPartEntry[];
    requestRender: () => void;
    capturePng: () => void;
  }>({
    mode: 'webgl',
    assemblyRoot: null,
    entries: [],
    requestRender: () => {},
    capturePng: () => {},
  });

  const onSelectPartRef = useRef(onSelectPart);
  onSelectPartRef.current = onSelectPart;

  useEffect(() => {
    stateRef.current.explodeTarget = explodeFactor;
    sceneRefs.current.requestRender();
  }, [explodeFactor]);

  useEffect(() => {
    stateRef.current.animateMechanism = animateMechanism;
    sceneRefs.current.requestRender();
  }, [animateMechanism]);

  const moveCameraToPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    const stepData =
      project.steps.find((s) => s.stepNumber === currentStep) ?? project.steps[0];
    const [tx, ty, tz] = stepData.cameraTarget;

    if (preset === 'step') {
      stateRef.current.camGoalPos.set(
        stepData.cameraPosition[0],
        stepData.cameraPosition[1],
        stepData.cameraPosition[2]
      );
      stateRef.current.camGoalTarget.set(tx, ty, tz);
    } else if (preset === 'iso') {
      stateRef.current.camGoalPos.set(
        project.defaultCamera.position[0],
        project.defaultCamera.position[1],
        project.defaultCamera.position[2]
      );
      stateRef.current.camGoalTarget.set(
        project.defaultCamera.target[0],
        project.defaultCamera.target[1],
        project.defaultCamera.target[2]
      );
    } else if (preset === 'front') {
      stateRef.current.camGoalPos.set(tx, ty + 1.2, tz + 15.5);
      stateRef.current.camGoalTarget.set(tx, ty, tz);
    } else if (preset === 'top') {
      stateRef.current.camGoalPos.set(tx + 0.1, ty + 17.5, tz + 2.4);
      stateRef.current.camGoalTarget.set(tx, ty, tz);
    }

    stateRef.current.camTransitionActive = true;
    sceneRefs.current.requestRender();
  };

  // Mount either Three.js WebGLRenderer OR pure interactive Canvas 3D fallback once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const createdWebGL = createStudioRenderer({
      alpha: false,
      preserveDrawingBuffer: false,
    });

    // =========================================================================
    // PATH A: Native Three.js WebGL Studio Renderer
    // =========================================================================
    if (createdWebGL) {
      setWebglBlockedReason(null);
      setShowWebglHelp(false);

      const { renderer, isSoftwareGl } = createdWebGL;
      const width = container.clientWidth || 800;
      const height = container.clientHeight || 540;
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EAECEF');
      scene.fog = new THREE.Fog('#EAECEF', 34, 82);

      const envTex = applyStudioEnvironment(renderer, scene);
      addStudioLights(scene, 18);
      scene.add(createDraftingFloor(renderer));
      scene.add(createContactShadowPlane(22, 0.34));

      const assemblyRoot = new THREE.Group();
      assemblyRoot.name = 'TechnicAssemblyRoot';
      scene.add(assemblyRoot);

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 200);
      camera.position.set(13, 9.5, 13.5);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 4.5;
      controls.maxDistance = 38;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
      controls.target.set(0, 2.5, 0);
      controls.update();

      const onControlStart = () => {
        stateRef.current.camTransitionActive = false;
      };
      controls.addEventListener('start', onControlStart);

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(assemblyRoot.children, true);
        const validHit = hits.find(
          (h) => h.object.type === 'Mesh' && !h.object.userData?.isHelperEdge
        );
        if (validHit) {
          let obj: THREE.Object3D | null = validHit.object;
          while (obj && !obj.userData?.placedPartInfo) {
            obj = obj.parent;
          }
          if (obj?.userData?.placedPartInfo) {
            onSelectPartRef.current(obj.userData.placedPartInfo as SelectedPartInfo);
            return;
          }
        }
        onSelectPartRef.current(null);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      let frameId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function stepSimulation(dt: number): boolean {
        const st = stateRef.current;
        let needsMore = false;

        if (Math.abs(st.explodeCurrent - st.explodeTarget) > 0.002) {
          st.explodeCurrent = THREE.MathUtils.damp(
            st.explodeCurrent,
            st.explodeTarget,
            8.5,
            dt
          );
          needsMore = true;
        } else {
          st.explodeCurrent = st.explodeTarget;
        }

        if (st.dropProgress < 0.998) {
          st.dropProgress = THREE.MathUtils.damp(st.dropProgress, 1, 7.2, dt);
          needsMore = true;
        } else {
          st.dropProgress = 1;
        }

        if (st.camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, st.camGoalPos.x, 6.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, st.camGoalPos.y, 6.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, st.camGoalPos.z, 6.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, st.camGoalTarget.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, st.camGoalTarget.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, st.camGoalTarget.z, 6.5, dt);

          if (
            camera.position.distanceTo(st.camGoalPos) < 0.04 &&
            controls.target.distanceTo(st.camGoalTarget) < 0.04
          ) {
            camera.position.copy(st.camGoalPos);
            controls.target.copy(st.camGoalTarget);
            st.camTransitionActive = false;
          } else {
            needsMore = true;
          }
        }

        if (st.animateMechanism) {
          st.spinAngle += dt;
          needsMore = true;
        }

        const dropLift = (1 - st.dropProgress) * 3.4;
        const entries = sceneRefs.current.entries;
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          _targetPos.copy(entry.basePos);
          if (st.explodeCurrent > 0.001) {
            _targetPos.addScaledVector(entry.explodeOffset, st.explodeCurrent);
          }
          if (entry.isCurrentStep && dropLift > 0.002) {
            _targetPos.y += dropLift;
          }
          entry.wrapper.position.copy(_targetPos);

          if (entry.placed.spin && st.animateMechanism) {
            const spinVal = st.spinAngle * entry.placed.spin.speed;
            if (entry.placed.spin.axis === 'x') entry.innerSpinGroup.rotation.x = spinVal;
            else if (entry.placed.spin.axis === 'y') entry.innerSpinGroup.rotation.y = spinVal;
            else entry.innerSpinGroup.rotation.z = spinVal;
          }
        }
        return needsMore;
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min((now - lastTime) / 1000, 0.08);
          lastTime = now;

          const keepGoing = stepSimulation(dt);
          const dampingActive = controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (disposed) return;
            if (renderDirty || keepGoing || (controls.enableDamping && dampingActive)) {
              requestRender();
            }
          };

          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('change', requestRender);

      const capturePng = () => {
        renderer.render(scene, camera);
        try {
          const url = renderer.domElement.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = url;
          link.download = `atelier-technic-etape.png`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } catch {
          // Ignore export errors
        }
      };

      sceneRefs.current = {
        mode: 'webgl',
        assemblyRoot,
        entries: [],
        requestRender,
        capturePng,
      };

      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width < 10 || rect.height < 10) return;
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
        renderer.setSize(rect.width, rect.height);
        requestRender();
      });
      ro.observe(container);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglBlockedReason('Le contexte WebGL a été interrompu par le navigateur.');
      };
      const onContextRestored = () => {
        setWebglBlockedReason(null);
        setShowWebglHelp(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', requestRender);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        envTex.dispose();
        renderer.dispose();
        sceneRefs.current.assemblyRoot = null;
      };
    }

    // =========================================================================
    // PATH B: Pure Interactive 3D Canvas Software Renderer (Zero WebGL Required)
    // =========================================================================
    setWebglBlockedReason(
      getWebGLDiagnostic().errorReason ||
        'Le navigateur a bloqué la création du contexte WebGL 2.'
    );
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const camPos = new THREE.Vector3(13, 9.5, 13.5);
    const camTarget = new THREE.Vector3(0, 2.5, 0);
    const spherical = new THREE.Spherical();
    const offsetVec = new THREE.Vector3();

    let lastHitFaces: ProjectedHitFace[] = [];
    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let prevX = 0;
    let prevY = 0;

    let frameId = 0;
    let disposed = false;
    let scheduled = false;
    let lastTime = performance.now();

    function syncSize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = container?.clientWidth || 800;
      const h = container?.clientHeight || 540;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    let dims = syncSize();

    function drawFrame(dt: number): boolean {
      const st = stateRef.current;
      let keepGoing = false;

      if (Math.abs(st.explodeCurrent - st.explodeTarget) > 0.002) {
        st.explodeCurrent = THREE.MathUtils.damp(st.explodeCurrent, st.explodeTarget, 8.5, dt);
        keepGoing = true;
      } else {
        st.explodeCurrent = st.explodeTarget;
      }

      if (st.dropProgress < 0.998) {
        st.dropProgress = THREE.MathUtils.damp(st.dropProgress, 1, 7.2, dt);
        keepGoing = true;
      } else {
        st.dropProgress = 1;
      }

      if (st.camTransitionActive) {
        camPos.x = THREE.MathUtils.damp(camPos.x, st.camGoalPos.x, 6.5, dt);
        camPos.y = THREE.MathUtils.damp(camPos.y, st.camGoalPos.y, 6.5, dt);
        camPos.z = THREE.MathUtils.damp(camPos.z, st.camGoalPos.z, 6.5, dt);
        camTarget.x = THREE.MathUtils.damp(camTarget.x, st.camGoalTarget.x, 6.5, dt);
        camTarget.y = THREE.MathUtils.damp(camTarget.y, st.camGoalTarget.y, 6.5, dt);
        camTarget.z = THREE.MathUtils.damp(camTarget.z, st.camGoalTarget.z, 6.5, dt);

        if (
          camPos.distanceTo(st.camGoalPos) < 0.04 &&
          camTarget.distanceTo(st.camGoalTarget) < 0.04
        ) {
          camPos.copy(st.camGoalPos);
          camTarget.copy(st.camGoalTarget);
          st.camTransitionActive = false;
        } else {
          keepGoing = true;
        }
      }

      if (st.animateMechanism) {
        st.spinAngle += dt;
        keepGoing = true;
      }

      const dropLift = (1 - st.dropProgress) * 3.4;
      const instances: Canvas3DPartInstance[] = [];
      for (const step of st.project.steps) {
        if (step.stepNumber > st.currentStep) break;
        const isCurrent = step.stepNumber === st.currentStep;
        const isGhost = st.ghostPrevious && !isCurrent;

        for (const placed of step.parts) {
          const pos = new THREE.Vector3(
            placed.position[0],
            placed.position[1],
            placed.position[2]
          );
          if (st.explodeCurrent > 0.001) {
            pos.x += (placed.explodeOffset?.[0] ?? 0) * st.explodeCurrent;
            pos.y += (placed.explodeOffset?.[1] ?? 1.2) * st.explodeCurrent;
            pos.z += (placed.explodeOffset?.[2] ?? 0) * st.explodeCurrent;
          }
          if (isCurrent && dropLift > 0.002) {
            pos.y += dropLift;
          }

          instances.push({
            uid: placed.uid,
            partId: placed.partId,
            color: placed.color,
            stepNumber: step.stepNumber,
            position: pos,
            rotationDeg: placed.rotation,
            spinAxis: placed.spin?.axis,
            spinAngle:
              placed.spin && st.animateMechanism
                ? st.spinAngle * placed.spin.speed
                : 0,
            ghost: isGhost,
            highlighted: st.highlightNewParts && isCurrent && st.selectedPartUid !== placed.uid,
            selected: st.selectedPartUid === placed.uid,
          });
        }
      }

      lastHitFaces = renderCanvas3DScene(ctx!, instances, {
        width: dims.w,
        height: dims.h,
        cameraPos: camPos,
        cameraTarget: camTarget,
        background: '#EAECEF',
        showFloor: true,
        showEdges: st.showEdges,
      });

      return keepGoing;
    }

    function requestRender() {
      if (disposed || scheduled) return;
      scheduled = true;
      frameId = requestAnimationFrame(() => {
        scheduled = false;
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.08);
        lastTime = now;
        const keepGoing = drawFrame(dt);
        if (keepGoing) requestRender();
      });
    }

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      downX = e.clientX;
      downY = e.clientY;
      prevX = e.clientX;
      prevY = e.clientY;
      stateRef.current.camTransitionActive = false;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;

      offsetVec.subVectors(camPos, camTarget);
      spherical.setFromVector3(offsetVec);
      spherical.theta -= dx * 0.0075;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi - dy * 0.0075, 0.14, Math.PI / 2 - 0.04);
      offsetVec.setFromSpherical(spherical);
      camPos.copy(camTarget).add(offsetVec);
      requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture already released
      }

      if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 6) {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        // Iterate front-to-back (end of sorted hitFaces is closest to camera)
        for (let i = lastHitFaces.length - 1; i >= 0; i--) {
          const hf = lastHitFaces[i];
          if (pointInPolygon(mx, my, hf.pts)) {
            onSelectPartRef.current({
              uid: hf.uid,
              partId: hf.partId,
              color: hf.color,
              stepNumber: hf.stepNumber,
            });
            return;
          }
        }
        onSelectPartRef.current(null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stateRef.current.camTransitionActive = false;
      offsetVec.subVectors(camPos, camTarget);
      const scale = e.deltaY > 0 ? 1.09 : 0.92;
      const nextLen = THREE.MathUtils.clamp(offsetVec.length() * scale, 5.5, 36);
      offsetVec.setLength(nextLen);
      camPos.copy(camTarget).add(offsetVec);
      requestRender();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      dims = syncSize();
      requestRender();
    });
    ro.observe(container);

    const capturePng = () => {
      drawFrame(0);
      try {
        const url = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `atelier-technic-etape.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch {
        // Ignore export errors
      }
    };

    sceneRefs.current = {
      mode: 'canvas2d',
      assemblyRoot: null,
      entries: [],
      requestRender,
      capturePng,
    };

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [webglRetryTick]);

  // Rebuild meshes (WebGL) or trigger re-render (Canvas 3D) when assembly visual options change
  useEffect(() => {
    const { mode, assemblyRoot, requestRender } = sceneRefs.current;
    if (mode === 'canvas2d') {
      requestRender();
      return;
    }
    if (!assemblyRoot) return;

    while (assemblyRoot.children.length > 0) {
      const child = assemblyRoot.children[0];
      assemblyRoot.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.LineSegments).userData?.isHelperEdge) {
          const line = obj as THREE.LineSegments;
          line.geometry.dispose();
          if (Array.isArray(line.material)) line.material.forEach((m) => m.dispose());
          else line.material.dispose();
        }
      });
    }

    const entries: AnimatedPartEntry[] = [];
    for (const step of project.steps) {
      if (step.stepNumber > currentStep) break;
      const isCurrentStep = step.stepNumber === currentStep;
      const isGhost = ghostPrevious && !isCurrentStep;

      for (const placed of step.parts) {
        const isSelected = selectedPartUid === placed.uid;
        const wrapper = new THREE.Group();
        wrapper.position.set(placed.position[0], placed.position[1], placed.position[2]);
        wrapper.rotation.set(
          placed.rotation[0] * DEG2RAD,
          placed.rotation[1] * DEG2RAD,
          placed.rotation[2] * DEG2RAD
        );

        const innerSpinGroup = new THREE.Group();
        const partMesh = createTechnicPartMesh(placed.partId, placed.color, {
          ghost: isGhost,
          highlighted: highlightNewParts && isCurrentStep && !isSelected,
          selected: isSelected,
          showEdges,
        });
        innerSpinGroup.add(partMesh);
        wrapper.add(innerSpinGroup);

        wrapper.userData.placedPartInfo = {
          uid: placed.uid,
          partId: placed.partId,
          color: placed.color,
          stepNumber: step.stepNumber,
        } satisfies SelectedPartInfo;

        assemblyRoot.add(wrapper);

        entries.push({
          wrapper,
          innerSpinGroup,
          basePos: new THREE.Vector3(
            placed.position[0],
            placed.position[1],
            placed.position[2]
          ),
          explodeOffset: new THREE.Vector3(
            placed.explodeOffset?.[0] ?? 0,
            placed.explodeOffset?.[1] ?? 1.2,
            placed.explodeOffset?.[2] ?? 0
          ),
          isCurrentStep,
          placed,
          stepNumber: step.stepNumber,
        });
      }
    }

    sceneRefs.current.entries = entries;
    requestRender();
  }, [
    project,
    currentStep,
    ghostPrevious,
    highlightNewParts,
    selectedPartUid,
    showEdges,
    webglRetryTick,
  ]);

  // Animate drop-in and camera glide when project or currentStep changes
  useEffect(() => {
    stateRef.current.dropProgress = 0;
    const stepData =
      project.steps.find((s) => s.stepNumber === currentStep) ?? project.steps[0];
    setCameraPreset('step');
    stateRef.current.camGoalPos.set(
      stepData.cameraPosition[0],
      stepData.cameraPosition[1],
      stepData.cameraPosition[2]
    );
    stateRef.current.camGoalTarget.set(
      stepData.cameraTarget[0],
      stepData.cameraTarget[1],
      stepData.cameraTarget[2]
    );
    stateRef.current.camTransitionActive = true;
    sceneRefs.current.requestRender();
  }, [project.id, currentStep, webglRetryTick]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'ArrowRight' && currentStep < project.steps.length) {
        onStepChange(currentStep + 1);
      } else if (e.key === 'ArrowLeft' && currentStep > 1) {
        onStepChange(currentStep - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentStep, project.steps.length, onStepChange]);

  const totalSteps = project.steps.length;

  return (
    <div className="relative w-full h-full min-h-[460px] bg-[#EAECEF] overflow-hidden select-none">
      {/* Dedicated isolated 3D canvas mount container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Minimal top-left step indicator */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-3 bg-white/95 border border-slate-200/90 px-3.5 py-2 rounded-lg shadow-xs">
        <span className="font-mono text-xs font-semibold text-[#E85D04] tabular-nums">
          Étape {currentStep} / {totalSteps}
        </span>
        <span className="text-slate-300" aria-hidden="true">
          ·
        </span>
        <span className="text-xs font-medium text-slate-700 truncate max-w-[260px]">
          {project.steps[currentStep - 1]?.title}
        </span>
      </div>

      {/* Discreet WebGL recovery control — shown ONLY if the browser blocks WebGL 2 */}
      {webglBlockedReason && (
        <div className="absolute top-4 right-4 z-20 flex flex-col items-end">
          <button
            type="button"
            onClick={() => setShowWebglHelp((v) => !v)}
            className="inline-flex items-center gap-1.5 bg-white/95 border border-amber-300 text-amber-900 hover:bg-amber-50 px-3 py-1.5 rounded-lg text-xs font-medium shadow-xs transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            Activer WebGL
          </button>

          {showWebglHelp && (
            <div className="mt-2 w-[310px] bg-white border border-slate-200 rounded-xl shadow-md p-3.5 text-left">
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  WebGL 2 bloqué par le navigateur
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWebglHelp(false)}
                  className="text-slate-400 hover:text-slate-700 transition-colors"
                  aria-label="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-2.5">
                L’aperçu 3D tourne actuellement en mode logiciel car votre navigateur a refusé la création du contexte WebGL 2.
              </p>
              <div className="bg-slate-50 border border-slate-200/80 rounded-md px-2.5 py-1.5 mb-2.5 font-mono text-[10px] text-slate-600 break-words">
                {webglBlockedReason}
              </div>
              <ol className="text-[11px] text-slate-700 space-y-1 mb-3 list-decimal list-inside">
                <li>
                  Ouvrez <span className="font-mono text-slate-900">chrome://settings/system</span>
                </li>
                <li>
                  Activez « Utiliser l’accélération graphique si disponible » puis relancez le navigateur.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => {
                  resetWebGLDiagnostic();
                  setWebglRetryTick((t) => t + 1);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Réessayer WebGL
              </button>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(920px,calc(100%-24px))] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/95 border border-slate-200 text-xs font-medium text-slate-700 hover:text-slate-950 hover:border-slate-300 transition-colors shadow-xs whitespace-nowrap"
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Afficher les contrôles 3D
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Masquer les contrôles
            </>
          )}
        </button>

        <div
          className={`pointer-events-auto w-full bg-white/95 border border-slate-200/95 rounded-xl shadow-sm transition-transform duration-200 ease-out ${
            dockCollapsed
              ? 'translate-y-[140%] opacity-0 pointer-events-none h-0 overflow-hidden border-0'
              : 'translate-y-0 opacity-100 p-2.5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Step prev/next */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onStepChange(Math.max(1, currentStep - 1))}
                disabled={currentStep <= 1}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                title="Étape précédente (Flèche gauche)"
                aria-label="Étape précédente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                {currentStep} / {totalSteps}
              </span>
              <button
                type="button"
                onClick={() => onStepChange(Math.min(totalSteps, currentStep + 1))}
                disabled={currentStep >= totalSteps}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#E85D04] text-white hover:bg-[#cf5103] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                title="Étape suivante (Flèche droite)"
                aria-label="Étape suivante"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Exploded View Slider */}
            <div className="flex items-center gap-2 px-2 border-l border-slate-200">
              <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <label
                htmlFor="explode-slider"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Éclaté
              </label>
              <input
                id="explode-slider"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={explodeFactor}
                onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
                className="technic-slider w-20 sm:w-24"
              />
              <span className="font-mono text-[11px] text-slate-500 w-8 text-right tabular-nums">
                {Math.round(explodeFactor * 100)}%
              </span>
            </div>

            {/* Mechanism Animation & Visual Toggles */}
            <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2">
              <button
                type="button"
                onClick={() => setAnimateMechanism((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  animateMechanism
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                title="Animer les engrenages et roues"
              >
                {animateMechanism ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                Animer
              </button>

              <button
                type="button"
                onClick={() => setGhostPrevious((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  ghostPrevious
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                title="Rendre les étapes précédentes translucides"
              >
                <Eye className="w-3.5 h-3.5" />
                Fantôme
              </button>

              <button
                type="button"
                onClick={() => setShowEdges((v) => !v)}
                className={`hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showEdges
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                title="Afficher les arêtes techniques"
              >
                Arêtes
              </button>
            </div>

            {/* Camera Presets + Snapshot */}
            <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
              {(
                [
                  { id: 'step', label: 'Étape' },
                  { id: 'iso', label: 'Iso' },
                  { id: 'front', label: 'Face' },
                  { id: 'top', label: 'Dessus' },
                ] as { id: CameraPresetId; label: string }[]
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => moveCameraToPreset(preset.id)}
                  className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cameraPreset === preset.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setExplodeFactor(0);
                  moveCameraToPreset('step');
                }}
                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Réinitialiser la vue"
                aria-label="Réinitialiser la vue"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => sceneRefs.current.capturePng()}
                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Télécharger l'image 3D (PNG)"
                aria-label="Télécharger l'image 3D"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
