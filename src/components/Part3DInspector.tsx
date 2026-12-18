import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ArrowRight, X } from 'lucide-react';
import { TECHNIC_COLORS } from '../data/colors';
import { getProjectsUsingPart } from '../data/projects';
import {
  computePartBoundsApprox,
  renderCanvas3DScene,
} from '../three/canvas3dFallback';
import { createTechnicPartMesh } from '../three/technicGeometry';
import {
  addStudioLights,
  applyStudioEnvironment,
  createContactShadowPlane,
  createStudioRenderer,
} from '../three/webglEnv';
import type { TechnicColorId, TechnicPartDefinition } from '../types/technic';

interface Part3DInspectorProps {
  part: TechnicPartDefinition;
  initialColor?: TechnicColorId;
  onClose: () => void;
  onOpenProject: (projectId: string) => void;
}

export const Part3DInspector: React.FC<Part3DInspectorProps> = ({
  part,
  initialColor,
  onClose,
  onOpenProject,
}) => {
  const [activeColor, setActiveColor] = useState<TechnicColorId>(
    initialColor ?? part.defaultColor
  );
  const [showEdges, setShowEdges] = useState(true);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const visualStateRef = useRef({
    partId: part.id,
    activeColor,
    showEdges,
  });
  visualStateRef.current.partId = part.id;
  visualStateRef.current.activeColor = activeColor;
  visualStateRef.current.showEdges = showEdges;

  const sceneRef = useRef<{
    mode: 'webgl' | 'canvas2d';
    partRoot: THREE.Group | null;
    camera: THREE.PerspectiveCamera | null;
    controls: OrbitControls | null;
    requestRender: () => void;
    resetViewForPart: () => void;
  }>({
    mode: 'webgl',
    partRoot: null,
    camera: null,
    controls: null,
    requestRender: () => {},
    resetViewForPart: () => {},
  });

  const usedIn = getProjectsUsingPart(part.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const createdWebGL = createStudioRenderer({ alpha: false });

    // PATH A: Native Three.js WebGL Studio Viewport
    if (createdWebGL) {
      const { renderer, isSoftwareGl } = createdWebGL;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 380;
      renderer.setSize(w, h);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EEF0F4');
      const envTex = applyStudioEnvironment(renderer, scene);
      addStudioLights(scene, 10);

      const shadow = createContactShadowPlane(10, 0.25);
      shadow.position.y = -2.2;
      scene.add(shadow);

      const partRoot = new THREE.Group();
      scene.add(partRoot);

      const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 100);
      camera.position.set(5, 4, 6);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 2.2;
      controls.maxDistance = 18;
      controls.update();

      let disposed = false;
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;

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
          const dampingActive = controls.update();
          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (!disposed && (renderDirty || (controls.enableDamping && dampingActive))) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('change', requestRender);

      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width < 10 || rect.height < 10) return;
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
        renderer.setSize(rect.width, rect.height);
        requestRender();
      });
      ro.observe(container);

      sceneRef.current = {
        mode: 'webgl',
        partRoot,
        camera,
        controls,
        requestRender,
        resetViewForPart: () => {},
      };
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        controls.removeEventListener('change', requestRender);
        controls.dispose();
        envTex.dispose();
        renderer.dispose();
      };
    }

    // PATH B: Interactive Canvas 3D Fallback
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const camPos = new THREE.Vector3(5, 4, 6);
    const camTarget = new THREE.Vector3(0, 0, 0);
    const spherical = new THREE.Spherical();
    const offsetVec = new THREE.Vector3();

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let disposed = false;
    let scheduled = false;
    let frameId = 0;

    function syncSize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = container?.clientWidth || 520;
      const h = container?.clientHeight || 380;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    let dims = syncSize();

    function resetViewForPart() {
      const { center, maxDim } = computePartBoundsApprox(visualStateRef.current.partId);
      const dist = maxDim * 2.15;
      camTarget.copy(center);
      camPos.set(
        center.x + dist * 0.72,
        center.y + dist * 0.56,
        center.z + dist * 0.85
      );
    }

    function requestRender() {
      if (disposed || scheduled) return;
      scheduled = true;
      frameId = requestAnimationFrame(() => {
        scheduled = false;
        if (disposed) return;
        const st = visualStateRef.current;
        renderCanvas3DScene(
          ctx!,
          [
            {
              uid: 'inspected',
              partId: st.partId,
              color: st.activeColor,
              stepNumber: 1,
              position: new THREE.Vector3(0, 0, 0),
              rotationDeg: [0, 0, 0],
            },
          ],
          {
            width: dims.w,
            height: dims.h,
            cameraPos: camPos,
            cameraTarget: camTarget,
            background: '#EEF0F4',
            showFloor: false,
            showEdges: st.showEdges,
          }
        );
      });
    }

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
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
      spherical.theta -= dx * 0.01;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi - dy * 0.01, 0.12, Math.PI - 0.12);
      offsetVec.setFromSpherical(spherical);
      camPos.copy(camTarget).add(offsetVec);
      requestRender();
    };
    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      offsetVec.subVectors(camPos, camTarget);
      const nextLen = THREE.MathUtils.clamp(
        offsetVec.length() * (e.deltaY > 0 ? 1.1 : 0.91),
        2.2,
        18
      );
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

    resetViewForPart();

    sceneRef.current = {
      mode: 'canvas2d',
      partRoot: null,
      camera: null,
      controls: null,
      requestRender,
      resetViewForPart,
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
  }, []);

  // Update inspected part mesh/render when part, color, or edge toggle changes
  useEffect(() => {
    const { mode, partRoot, camera, controls, requestRender, resetViewForPart } =
      sceneRef.current;

    if (mode === 'canvas2d') {
      resetViewForPart();
      requestRender();
      return;
    }

    if (!partRoot || !camera || !controls) return;

    while (partRoot.children.length > 0) {
      const child = partRoot.children[0];
      partRoot.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.LineSegments).userData?.isHelperEdge) {
          const line = obj as THREE.LineSegments;
          line.geometry.dispose();
          if (Array.isArray(line.material)) line.material.forEach((m) => m.dispose());
          else line.material.dispose();
        }
      });
    }

    const mesh = createTechnicPartMesh(part.id, activeColor, { showEdges });
    partRoot.add(mesh);

    const box = new THREE.Box3().setFromObject(mesh);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 1.8);
    const dist = maxDim * 2.15;

    camera.position.set(
      center.x + dist * 0.72,
      center.y + dist * 0.56,
      center.z + dist * 0.85
    );
    controls.target.copy(center);
    controls.update();
    requestRender();
  }, [part.id, activeColor, showEdges]);

  const colorInfo = TECHNIC_COLORS[activeColor];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Interactive 3D Part Stage */}
        <div className="md:col-span-7 relative bg-[#EEF0F4] min-h-[320px] md:min-h-[460px] flex flex-col">
          <div ref={mountRef} className="flex-1 w-full h-full cursor-grab active:cursor-grabbing" />
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-white/95 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-xs text-slate-600">
              Glissez pour pivoter à 360° · Molette pour zoomer
            </span>
            <button
              type="button"
              onClick={() => setShowEdges((v) => !v)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                showEdges
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Arêtes CAO
            </button>
          </div>
        </div>

        {/* Right: Technical Specification Sheet */}
        <div className="md:col-span-5 p-6 flex flex-col justify-between gap-6 border-t md:border-t-0 md:border-l border-slate-200">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  Réf. Technic {part.code} · {part.dimensions}
                </p>
                <h2
                  id="inspector-title"
                  className="mt-1 text-xl font-semibold text-slate-900"
                >
                  {part.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 -mr-2 -mt-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                aria-label="Fermer l'inspecteur 3D"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              {part.description}
            </p>

            {/* Technical Specs Grid */}
            <dl className="mt-5 grid grid-cols-2 gap-y-3 gap-x-4 pt-4 border-t border-slate-100 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Rôle mécanique</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{part.mechanicalRole}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Masse unitaire</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                  {part.weightGrams.toFixed(1)} g
                </dd>
              </div>
            </dl>

            {/* Color Finish Switcher */}
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Teinte ABS</span>
                <span className="text-slate-500">{colorInfo.name}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {part.availableColors.map((cid) => {
                  const def = TECHNIC_COLORS[cid];
                  const selected = cid === activeColor;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setActiveColor(cid)}
                      title={def.name}
                      aria-label={`Couleur ${def.name}`}
                      className={`w-7 h-7 rounded-md border transition-transform ${
                        selected
                          ? 'ring-2 ring-offset-2 ring-[#E85D04] scale-105 border-slate-900/30'
                          : 'border-slate-300 hover:scale-105'
                      }`}
                      style={{ backgroundColor: def.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Used in projects */}
            {usedIn.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-700 mb-2">
                  Utilisée dans {usedIn.length} projet{usedIn.length > 1 ? 's' : ''}
                </p>
                <div className="space-y-1.5">
                  {usedIn.map(({ project, count }) => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => {
                        onOpenProject(project.id);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs bg-slate-50 hover:bg-slate-100 text-slate-800 transition-colors"
                    >
                      <span className="font-medium truncate">{project.title}</span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-slate-500 shrink-0 ml-2 tabular-nums">
                        ×{count}
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Fermer l’inspecteur
          </button>
        </div>
      </div>
    </div>
  );
};
