import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface WebGLDiagnostic {
  available: boolean;
  isSoftwareGl: boolean;
  rendererInfo: string;
  errorReason: string | null;
}

let lastDiagnostic: WebGLDiagnostic = {
  available: true,
  isSoftwareGl: false,
  rendererInfo: '',
  errorReason: null,
};

export function getWebGLDiagnostic(): WebGLDiagnostic {
  return lastDiagnostic;
}

export function resetWebGLDiagnostic(): void {
  lastDiagnostic = {
    available: true,
    isSoftwareGl: false,
    rendererInfo: '',
    errorReason: null,
  };
}

/**
 * Directly acquires a live WebGL2RenderingContext on a fresh canvas using
 * progressive fallback attribute profiles (without throwaway probe canvases
 * or loseContext() calls that can destabilize sandboxed Chromium GPU sequences),
 * then passes that exact context into THREE.WebGLRenderer.
 */
export function createStudioRenderer(
  options: { alpha?: boolean; preserveDrawingBuffer?: boolean } = {}
): {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  rendererInfo: string;
} | null {
  if (typeof document === 'undefined') {
    lastDiagnostic = {
      available: false,
      isSoftwareGl: true,
      rendererInfo: '',
      errorReason: 'Environnement sans DOM.',
    };
    return null;
  }

  const alpha = options.alpha ?? false;
  const preserveDrawingBuffer = options.preserveDrawingBuffer ?? false;

  // Progressive profiles: avoid powerPreference:'high-performance' which frequently
  // triggers BindToCurrentSequence / dual-GPU switch failures in sandboxed browsers.
  const profiles: (WebGLContextAttributes | undefined)[] = [
    {
      antialias: true,
      alpha,
      depth: true,
      stencil: false,
      preserveDrawingBuffer,
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer,
      failIfMajorPerformanceCaveat: false,
    },
    undefined,
  ];

  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let usedAntialias = false;
  let capturedErrorReason: string | null = null;

  for (let i = 0; i < profiles.length; i++) {
    const attrs = profiles[i];
    const candidate = document.createElement('canvas');
    const onCreationError = (event: Event) => {
      const statusMessage = (event as WebGLContextEvent).statusMessage;
      if (statusMessage) {
        capturedErrorReason = statusMessage;
      }
    };
    candidate.addEventListener('webglcontextcreationerror', onCreationError);

    try {
      const ctx = attrs
        ? (candidate.getContext('webgl2', attrs) as WebGL2RenderingContext | null)
        : (candidate.getContext('webgl2') as WebGL2RenderingContext | null);
      if (ctx && !ctx.isContextLost()) {
        canvas = candidate;
        gl = ctx;
        usedAntialias = Boolean(attrs?.antialias);
        candidate.removeEventListener('webglcontextcreationerror', onCreationError);
        break;
      }
    } catch {
      // Try next profile
    }
    candidate.removeEventListener('webglcontextcreationerror', onCreationError);
  }

  if (!gl || !canvas) {
    lastDiagnostic = {
      available: false,
      isSoftwareGl: true,
      rendererInfo: '',
      errorReason:
        capturedErrorReason ||
        'Le navigateur a refusé la création du contexte WebGL 2 (accélération graphique désactivée ou bloquée).',
    };
    return null;
  }

  // Inspect GPU string solely for rendering cost tuning (shadows / DPR),
  // never rejecting an already valid live WebGL2 context.
  let rendererInfo = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    rendererInfo = String(gl.getParameter(param) || '');
  } catch {
    rendererInfo = '';
  }

  const isSoftwareGl =
    /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererInfo);

  try {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: usedAntialias && !isSoftwareGl,
      alpha,
      preserveDrawingBuffer,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    lastDiagnostic = {
      available: true,
      isSoftwareGl,
      rendererInfo,
      errorReason: null,
    };

    return { renderer, isSoftwareGl, rendererInfo };
  } catch (err) {
    lastDiagnostic = {
      available: false,
      isSoftwareGl: true,
      rendererInfo,
      errorReason:
        capturedErrorReason ||
        (err instanceof Error ? err.message : 'Erreur d’initialisation WebGLRenderer.'),
    };
    return null;
  }
}

export function applyStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();
  return envTex;
}

export function addStudioLights(scene: THREE.Scene, shadowRadius = 16): THREE.Group {
  const rig = new THREE.Group();
  rig.name = 'StudioLightingRig';

  const hemi = new THREE.HemisphereLight(0xf3f7ff, 0xdbe0e8, 0.78);
  hemi.position.set(0, 20, 0);
  rig.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.55);
  keyLight.position.set(14, 22, 16);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 60;
  keyLight.shadow.camera.left = -shadowRadius;
  keyLight.shadow.camera.right = shadowRadius;
  keyLight.shadow.camera.top = shadowRadius;
  keyLight.shadow.camera.bottom = -shadowRadius;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  rig.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.52);
  fillLight.position.set(-16, 10, -8);
  rig.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 0.65);
  rimLight.position.set(-4, 14, -18);
  rig.add(rimLight);

  scene.add(rig);
  return rig;
}

export function createContactShadowPlane(size = 24, opacity = 0.34): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
    grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.22)');
    grad.addColorStop(0.8, 'rgba(15, 23, 42, 0.05)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(size, size);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  mesh.receiveShadow = false;
  return mesh;
}

export function createDraftingFloor(renderer: THREE.WebGLRenderer): THREE.Group {
  const floorGroup = new THREE.Group();

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ECEFF4';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
    ctx.lineWidth = 1;
    const step = size / 8;
    for (let i = 0; i <= 8; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
    ctx.fillRect(0, 0, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(112, 112), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0;
  plane.receiveShadow = true;
  floorGroup.add(plane);

  return floorGroup;
}
