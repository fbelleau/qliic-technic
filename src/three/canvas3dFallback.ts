import * as THREE from 'three';
import { TECHNIC_COLORS } from '../data/colors';
import type { TechnicColorId, TechnicProject } from '../types/technic';

/**
 * High-speed pure CPU 3D Software Renderer onto HTML5 2D Canvas.
 * Used seamlessly whenever WebGL is unavailable/disabled in the browser
 * so users still get full 360-degree interactive 3D modeling, exploded view,
 * gear animation, hit-testing, and 3D step/part thumbnails with zero WebGL errors.
 */

interface LocalFace {
  verts: [number, number, number][];
  colorOverride?: string;
  isHole?: boolean;
  doubleSided?: boolean;
}

export interface Canvas3DPartInstance {
  uid: string;
  partId: string;
  color: TechnicColorId;
  stepNumber: number;
  position: THREE.Vector3;
  rotationDeg: [number, number, number];
  spinAxis?: 'x' | 'y' | 'z';
  spinAngle?: number;
  ghost?: boolean;
  highlighted?: boolean;
  selected?: boolean;
}

export interface ProjectedHitFace {
  uid: string;
  partId: string;
  color: TechnicColorId;
  stepNumber: number;
  pts: [number, number][];
  depth: number;
}

const partFacesCache = new Map<string, LocalFace[]>();
const DEG2RAD = Math.PI / 180;

const LIGHT_DIR = new THREE.Vector3(0.52, 0.78, 0.56).normalize();
const RIM_DIR = new THREE.Vector3(-0.6, 0.45, -0.65).normalize();

function pushBox(
  out: LocalFace[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  colorOverride?: string
) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const p = [
    [cx - hx, cy - hy, cz + hz], // 0
    [cx + hx, cy - hy, cz + hz], // 1
    [cx + hx, cy + hy, cz + hz], // 2
    [cx - hx, cy + hy, cz + hz], // 3
    [cx - hx, cy - hy, cz - hz], // 4
    [cx + hx, cy - hy, cz - hz], // 5
    [cx + hx, cy + hy, cz - hz], // 6
    [cx - hx, cy + hy, cz - hz], // 7
  ] as [number, number, number][];

  const quads = [
    [0, 1, 2, 3], // +Z
    [5, 4, 7, 6], // -Z
    [1, 5, 6, 2], // +X
    [4, 0, 3, 7], // -X
    [3, 2, 6, 7], // +Y
    [4, 5, 1, 0], // -Y
  ];
  for (const q of quads) {
    out.push({
      verts: [p[q[0]], p[q[1]], p[q[2]], p[q[3]]],
      colorOverride,
    });
  }
}

function pushCylinderZ(
  out: LocalFace[],
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  length: number,
  segments = 14,
  colorOverride?: string
) {
  const hz = length / 2;
  const frontRing: [number, number, number][] = [];
  const backRing: [number, number, number][] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    frontRing.push([x, y, cz + hz]);
    backRing.push([x, y, cz - hz]);
  }
  // Caps
  out.push({ verts: frontRing, colorOverride });
  out.push({ verts: [...backRing].reverse(), colorOverride });
  // Sides
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    out.push({
      verts: [backRing[i], frontRing[i], frontRing[j], backRing[j]],
      colorOverride,
    });
  }
}

function pushCylinderY(
  out: LocalFace[],
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  height: number,
  segments = 12,
  colorOverride?: string
) {
  const hy = height / 2;
  const topRing: [number, number, number][] = [];
  const botRing: [number, number, number][] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    topRing.push([x, cy + hy, z]);
    botRing.push([x, cy - hy, z]);
  }
  out.push({ verts: [...topRing].reverse(), colorOverride });
  out.push({ verts: botRing, colorOverride });
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    out.push({
      verts: [topRing[i], botRing[i], botRing[j], topRing[j]],
      colorOverride,
    });
  }
}

function pushHoleDiscsZ(
  out: LocalFace[],
  cx: number,
  cy: number,
  halfDepth: number,
  radius = 0.27,
  segments = 8
) {
  const f: [number, number, number][] = [];
  const b: [number, number, number][] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    f.push([x, y, halfDepth + 0.012]);
    b.push([x, y, -(halfDepth + 0.012)]);
  }
  out.push({ verts: f, isHole: true, colorOverride: '#252B33' });
  out.push({ verts: [...b].reverse(), isHole: true, colorOverride: '#252B33' });
}

function pushExtrudedPolygonZ(
  out: LocalFace[],
  poly: [number, number][],
  depth: number,
  colorOverride?: string
) {
  const hz = depth / 2;
  const front = poly.map(([x, y]) => [x, y, hz] as [number, number, number]);
  const back = poly.map(([x, y]) => [x, y, -hz] as [number, number, number]);
  out.push({ verts: front, colorOverride });
  out.push({ verts: [...back].reverse(), colorOverride });
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    out.push({
      verts: [back[i], front[i], front[j], back[j]],
      colorOverride,
    });
  }
}

function buildGearFaces(teeth: number): LocalFace[] {
  const faces: LocalFace[] = [];
  const pitchR = teeth / 16;
  const outerR = pitchR + 0.12;
  const rootR = Math.max(0.35, pitchR - 0.13);
  const depth = teeth === 8 ? 0.84 : 0.46;

  // Main disc body
  pushCylinderZ(faces, 0, 0, 0, rootR, depth, Math.min(20, teeth * 2));

  // Individual protruding teeth blocks for unmistakable Technic gear silhouette
  const toothCount = teeth;
  const toothW = Math.max(0.14, (Math.PI * 2 * pitchR) / (toothCount * 2.2));
  const toothH = outerR - rootR + 0.04;
  for (let i = 0; i < toothCount; i++) {
    const a = (i / toothCount) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const rMid = rootR + toothH * 0.42;
    const rOut = rootR + toothH;
    const tx = -sin * (toothW * 0.5);
    const ty = cos * (toothW * 0.5);
    const tx2 = -sin * (toothW * 0.34);
    const ty2 = cos * (toothW * 0.34);
    const poly: [number, number][] = [
      [cos * (rootR - 0.03) - tx, sin * (rootR - 0.03) - ty],
      [cos * rOut - tx2, sin * rOut - ty2],
      [cos * rOut + tx2, sin * rOut + ty2],
      [cos * (rootR - 0.03) + tx, sin * (rootR - 0.03) + ty],
    ];
    void rMid;
    pushExtrudedPolygonZ(faces, poly, depth);
  }

  // Central hub & cross bore disc
  if (teeth >= 16) {
    pushCylinderZ(faces, 0, 0, 0, 0.46, depth + 0.18, 10);
  }
  pushHoleDiscsZ(faces, 0, 0, depth / 2 + (teeth >= 16 ? 0.09 : 0), 0.19, 6);

  if (teeth === 24) {
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      pushHoleDiscsZ(faces, Math.cos(a) * 0.85, Math.sin(a) * 0.85, depth / 2, 0.24, 8);
    }
  } else if (teeth === 40) {
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      pushHoleDiscsZ(faces, Math.cos(a) * 1.62, Math.sin(a) * 1.62, depth / 2, 0.28, 8);
    }
  }
  return faces;
}

function getLocalFacesForPart(partId: string): LocalFace[] {
  const cached = partFacesCache.get(partId);
  if (cached) return cached;

  const faces: LocalFace[] = [];

  if (partId === 'beam-3' || partId === 'beam-5' || partId === 'beam-7' || partId === 'beam-11') {
    const n = Number(partId.split('-')[1]);
    const halfSpan = (n - 1) / 2;
    pushBox(faces, 0, 0, 0, n - 0.12, 0.92, 0.88);
    for (let i = 0; i < n; i++) {
      pushHoleDiscsZ(faces, -halfSpan + i, 0, 0.44, 0.27, 8);
    }
  } else if (partId === 'beam-l-3x5') {
    // Translated by (-2, -1) to match technicGeometry.ts
    pushBox(faces, 0, -1, 0, 4.9, 0.92, 0.88);
    pushBox(faces, -2, 0, 0, 0.92, 2.9, 0.88);
    for (let x = -2; x <= 2; x++) pushHoleDiscsZ(faces, x, -1, 0.44, 0.27, 8);
    pushHoleDiscsZ(faces, -2, 0, 0.44, 0.27, 8);
    pushHoleDiscsZ(faces, -2, 1, 0.44, 0.27, 8);
  } else if (partId === 'frame-5x7') {
    pushBox(faces, 0, 2, 0, 6.9, 0.92, 0.88);
    pushBox(faces, 0, -2, 0, 6.9, 0.92, 0.88);
    pushBox(faces, -3, 0, 0, 0.92, 3.1, 0.88);
    pushBox(faces, 3, 0, 0, 0.92, 3.1, 0.88);
    for (let x = -3; x <= 3; x++) {
      pushHoleDiscsZ(faces, x, 2, 0.44, 0.26, 6);
      pushHoleDiscsZ(faces, x, -2, 0.44, 0.26, 6);
    }
    for (let y = -1; y <= 1; y++) {
      pushHoleDiscsZ(faces, -3, y, 0.44, 0.26, 6);
      pushHoleDiscsZ(faces, 3, y, 0.44, 0.26, 6);
    }
  } else if (partId === 'gear-8' || partId === 'gear-16' || partId === 'gear-24' || partId === 'gear-40') {
    const teeth = Number(partId.split('-')[1]);
    faces.push(...buildGearFaces(teeth));
  } else if (partId === 'axle-3' || partId === 'axle-5' || partId === 'axle-8') {
    const len = Number(partId.split('-')[1]) - 0.08;
    pushBox(faces, 0, 0, 0, 0.44, 0.16, len);
    pushBox(faces, 0, 0, 0, 0.16, 0.44, len);
  } else if (partId === 'bush-1') {
    pushCylinderZ(faces, 0, 0, 0, 0.44, 0.86, 12);
    pushHoleDiscsZ(faces, 0, 0, 0.43, 0.18, 6);
  } else if (partId === 'pin-2' || partId === 'pin-3') {
    const len = partId === 'pin-3' ? 2.9 : 1.92;
    pushCylinderZ(faces, 0, 0, 0, 0.28, len, 10);
    pushCylinderZ(faces, 0, 0, partId === 'pin-3' ? -0.45 : 0, 0.36, 0.18, 10);
  } else if (partId === 'connector-90') {
    pushBox(faces, 0, 0, 0, 0.88, 0.88, 0.88);
    pushCylinderZ(faces, 0, 0, 0.48, 0.44, 0.92, 10);
    pushBox(faces, 0.48, 0, 0, 0.92, 0.84, 0.84);
  } else if (partId === 'wheel-43') {
    // Dark rubber tire outer barrel
    pushCylinderZ(faces, 0, 0, 0, 1.72, 1.38, 16, '#1D2025');
    // 12 radial tread lugs
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 1.76;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const poly: [number, number][] = [
        [cos * 1.66 - sin * 0.16, sin * 1.66 + cos * 0.16],
        [cos * r - sin * 0.14, sin * r + cos * 0.14],
        [cos * r + sin * 0.14, sin * r - cos * 0.14],
        [cos * 1.66 + sin * 0.16, sin * 1.66 - cos * 0.16],
      ];
      pushExtrudedPolygonZ(faces, poly, 0.56, '#15181C');
    }
    // Colored dish rim + hub
    pushCylinderZ(faces, 0, 0, 0, 1.04, 1.44, 14);
    pushCylinderZ(faces, 0, 0, 0, 0.36, 1.52, 10, '#64748B');
  } else if (partId === 'pulley-winch') {
    pushCylinderZ(faces, 0, 0, -0.38, 1.18, 0.16, 16);
    pushCylinderZ(faces, 0, 0, 0, 0.72, 0.64, 14);
    pushCylinderZ(faces, 0, 0, 0.38, 1.18, 0.16, 16);
    pushHoleDiscsZ(faces, 0, 0, 0.46, 0.22, 6);
  } else if (partId === 'panel-5x3') {
    const poly: [number, number][] = [
      [-2.45, -0.45],
      [2.45, -0.45],
      [2.5, 0.25],
      [1.6, 1.85],
      [-1.85, 1.35],
      [-2.45, 0.65],
    ];
    pushExtrudedPolygonZ(faces, poly, 0.38);
    pushHoleDiscsZ(faces, -2, 0, 0.19, 0.26, 6);
    pushHoleDiscsZ(faces, 0, 0, 0.19, 0.26, 6);
    pushHoleDiscsZ(faces, 2, 0, 0.19, 0.26, 6);
  } else if (partId === 'shock-spring') {
    pushCylinderY(faces, 0, -0.8, 0, 0.32, 1.4, 10, '#4B5563');
    pushCylinderY(faces, 0, 0.1, 0, 0.14, 2.7, 8, '#E2E8F0');
    pushCylinderY(faces, 0, 1.05, 0, 0.42, 0.45, 10);
    // Helical coil rings visual representation
    for (let k = -3; k <= 3; k++) {
      pushCylinderY(faces, 0, k * 0.28 + 0.05, 0, 0.46, 0.1, 10, '#475569');
    }
    pushBox(faces, 0, -1.7, 0, 0.75, 0.75, 0.46, '#4B5563');
    pushBox(faces, 0, 1.7, 0, 0.75, 0.75, 0.46);
  } else if (partId === 'claw-technic') {
    const poly: [number, number][] = [
      [-0.4, -0.4],
      [1.8, -0.42],
      [3.3, 0.45],
      [3.08, 0.68],
      [1.65, 0.14],
      [-0.4, 0.4],
    ];
    pushExtrudedPolygonZ(faces, poly, 0.48);
    pushHoleDiscsZ(faces, 0, 0, 0.24, 0.25, 6);
  } else {
    pushBox(faces, 0, 0, 0, 2.9, 0.9, 0.88);
  }

  partFacesCache.set(partId, faces);
  return faces;
}

function shadeHex(hex: string, factor: number, highlightTint = 0): string {
  const c = new THREE.Color(hex);
  const r = Math.min(255, Math.max(0, Math.round((c.r * factor + highlightTint * 0.35) * 255)));
  const g = Math.min(255, Math.max(0, Math.round((c.g * factor + highlightTint * 0.14) * 255)));
  const b = Math.min(255, Math.max(0, Math.round((c.b * factor + highlightTint * 0.02) * 255)));
  return `rgb(${r},${g},${b})`;
}

export interface Canvas3DRenderOptions {
  width: number;
  height: number;
  cameraPos: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  fovDeg?: number;
  background?: string;
  showFloor?: boolean;
  showEdges?: boolean;
}

const _cam = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
const _matWorld = new THREE.Matrix4();
const _matSpin = new THREE.Matrix4();
const _matRot = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scaleOne = new THREE.Vector3(1, 1, 1);
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _viewDir = new THREE.Vector3();
const _proj = new THREE.Vector3();

function projectPoint(
  worldPt: THREE.Vector3,
  cam: THREE.PerspectiveCamera,
  halfW: number,
  halfH: number
): [number, number, number] | null {
  _proj.copy(worldPt).project(cam);
  if (_proj.z < -1.0 || _proj.z > 1.0) return null;
  return [
    (_proj.x + 1) * halfW,
    (1 - _proj.y) * halfH,
    _proj.z,
  ];
}

export function renderCanvas3DScene(
  ctx: CanvasRenderingContext2D,
  parts: Canvas3DPartInstance[],
  opts: Canvas3DRenderOptions
): ProjectedHitFace[] {
  const { width, height, cameraPos, cameraTarget } = opts;
  const halfW = width / 2;
  const halfH = height / 2;

  ctx.save();
  ctx.fillStyle = opts.background ?? '#EAECEF';
  ctx.fillRect(0, 0, width, height);

  _cam.fov = opts.fovDeg ?? 38;
  _cam.aspect = width / Math.max(1, height);
  _cam.position.copy(cameraPos);
  _cam.lookAt(cameraTarget);
  _cam.updateMatrixWorld(true);
  _cam.updateProjectionMatrix();

  // Draw drafting mat floor grid in 3D perspective
  if (opts.showFloor) {
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.18)';
    ctx.lineWidth = 1;
    const gridExtent = 14;
    for (let i = -gridExtent; i <= gridExtent; i += 2) {
      const pA = projectPoint(new THREE.Vector3(i, 0, -gridExtent), _cam, halfW, halfH);
      const pB = projectPoint(new THREE.Vector3(i, 0, gridExtent), _cam, halfW, halfH);
      if (pA && pB) {
        ctx.beginPath();
        ctx.moveTo(pA[0], pA[1]);
        ctx.lineTo(pB[0], pB[1]);
        ctx.stroke();
      }
      const pC = projectPoint(new THREE.Vector3(-gridExtent, 0, i), _cam, halfW, halfH);
      const pD = projectPoint(new THREE.Vector3(gridExtent, 0, i), _cam, halfW, halfH);
      if (pC && pD) {
        ctx.beginPath();
        ctx.moveTo(pC[0], pC[1]);
        ctx.lineTo(pD[0], pD[1]);
        ctx.stroke();
      }
    }

    // Soft studio contact shadow ellipse at origin
    const centerP = projectPoint(new THREE.Vector3(cameraTarget.x, 0.02, cameraTarget.z), _cam, halfW, halfH);
    if (centerP) {
      const rad = Math.max(40, Math.min(width * 0.28, 170));
      const grad = ctx.createRadialGradient(
        centerP[0],
        centerP[1],
        rad * 0.1,
        centerP[0],
        centerP[1],
        rad
      );
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.18)');
      grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.06)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(centerP[0], centerP[1], rad, rad * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  interface DrawPoly {
    pts: [number, number][];
    depth: number;
    fill: string;
    stroke: string;
    strokeWidth: number;
    alpha: number;
    part: Canvas3DPartInstance;
    isHole: boolean;
  }

  const drawList: DrawPoly[] = [];

  for (let pIdx = 0; pIdx < parts.length; pIdx++) {
    const part = parts[pIdx];
    const localFaces = getLocalFacesForPart(part.partId);
    const baseHex = TECHNIC_COLORS[part.color]?.hex ?? '#9CA3AF';

    _euler.set(
      part.rotationDeg[0] * DEG2RAD,
      part.rotationDeg[1] * DEG2RAD,
      part.rotationDeg[2] * DEG2RAD,
      'XYZ'
    );
    _quat.setFromEuler(_euler);
    _matWorld.compose(part.position, _quat, _scaleOne);

    if (part.spinAxis && part.spinAngle) {
      if (part.spinAxis === 'x') _matSpin.makeRotationX(part.spinAngle);
      else if (part.spinAxis === 'y') _matSpin.makeRotationY(part.spinAngle);
      else _matSpin.makeRotationZ(part.spinAngle);
      _matWorld.multiply(_matSpin);
    }

    _matRot.extractRotation(_matWorld);

    for (let fIdx = 0; fIdx < localFaces.length; fIdx++) {
      const face = localFaces[fIdx];
      const worldVerts: THREE.Vector3[] = new Array(face.verts.length);
      for (let v = 0; v < face.verts.length; v++) {
        const lv = face.verts[v];
        worldVerts[v] = new THREE.Vector3(lv[0], lv[1], lv[2]).applyMatrix4(_matWorld);
      }

      // Compute face normal & backface culling
      _v0.copy(worldVerts[0]);
      _v1.copy(worldVerts[1]);
      _v2.copy(worldVerts[2]);
      _e1.subVectors(_v1, _v0);
      _e2.subVectors(_v2, _v0);
      _normal.crossVectors(_e1, _e2);
      const normLen = _normal.length();
      if (normLen < 1e-6) continue;
      _normal.divideScalar(normLen);

      _viewDir.subVectors(cameraPos, _v0);
      if (!face.doubleSided && _normal.dot(_viewDir) < -0.02) {
        continue;
      }

      // Project vertices
      const pts: [number, number][] = [];
      let depthSum = 0;
      let clipped = false;
      for (let v = 0; v < worldVerts.length; v++) {
        const pr = projectPoint(worldVerts[v], _cam, halfW, halfH);
        if (!pr) {
          clipped = true;
          break;
        }
        pts.push([pr[0], pr[1]]);
        depthSum += pr[2];
      }
      if (clipped) continue;

      const avgDepth = depthSum / worldVerts.length - (face.isHole ? 0.0008 : 0);

      // Studio lighting calculation
      const key = Math.max(0, _normal.dot(LIGHT_DIR));
      const rim = Math.max(0, _normal.dot(RIM_DIR));
      const hemi = 0.5 + 0.5 * _normal.y;
      const shade = 0.44 + key * 0.52 + rim * 0.14 + hemi * 0.1;

      const hex = face.colorOverride ?? baseHex;
      const tint = part.selected ? 0.48 : part.highlighted ? 0.16 : 0;
      const fill = face.isHole ? '#1F242C' : shadeHex(hex, shade, tint);

      const stroke = part.selected
        ? '#E85D04'
        : part.highlighted
          ? 'rgba(232, 93, 4, 0.55)'
          : opts.showEdges
            ? 'rgba(30, 41, 59, 0.38)'
            : 'rgba(15, 23, 42, 0.12)';
      const strokeWidth = part.selected ? 1.5 : opts.showEdges || part.highlighted ? 1.0 : 0.6;

      drawList.push({
        pts,
        depth: avgDepth,
        fill,
        stroke,
        strokeWidth,
        alpha: part.ghost ? 0.24 : 1,
        part,
        isHole: Boolean(face.isHole),
      });
    }
  }

  // Painter's algorithm: farthest first (larger NDC z first)
  drawList.sort((a, b) => b.depth - a.depth);

  const hitFaces: ProjectedHitFace[] = [];

  for (let i = 0; i < drawList.length; i++) {
    const poly = drawList[i];
    ctx.globalAlpha = poly.alpha;
    ctx.beginPath();
    ctx.moveTo(poly.pts[0][0], poly.pts[0][1]);
    for (let k = 1; k < poly.pts.length; k++) {
      ctx.lineTo(poly.pts[k][0], poly.pts[k][1]);
    }
    ctx.closePath();
    ctx.fillStyle = poly.fill;
    ctx.fill();

    if (!poly.isHole) {
      ctx.strokeStyle = poly.stroke;
      ctx.lineWidth = poly.strokeWidth;
      ctx.stroke();

      hitFaces.push({
        uid: poly.part.uid,
        partId: poly.part.partId,
        color: poly.part.color,
        stepNumber: poly.part.stepNumber,
        pts: poly.pts,
        depth: poly.depth,
      });
    }
  }

  ctx.restore();
  return hitFaces;
}

export function pointInPolygon(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePartBoundsApprox(partId: string): {
  center: THREE.Vector3;
  maxDim: number;
} {
  const faces = getLocalFacesForPart(partId);
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const f of faces) {
    for (const [x, y, z] of f.verts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }
  if (!Number.isFinite(minX)) {
    return { center: new THREE.Vector3(), maxDim: 2 };
  }
  return {
    center: new THREE.Vector3(
      (minX + maxX) / 2,
      (minY + maxY) / 2,
      (minZ + maxZ) / 2
    ),
    maxDim: Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1.5),
  };
}

export function renderFallbackPartThumbnail(
  partId: string,
  color: TechnicColorId
): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const { center, maxDim } = computePartBoundsApprox(partId);
    const dist = maxDim * 2.05;
    const camPos = new THREE.Vector3(
      center.x + dist * 0.72,
      center.y + dist * 0.56,
      center.z + dist * 0.88
    );

    renderCanvas3DScene(
      ctx,
      [
        {
          uid: 'preview',
          partId,
          color,
          stepNumber: 1,
          position: new THREE.Vector3(0, 0, 0),
          rotationDeg: [0, 0, 0],
        },
      ],
      {
        width: 320,
        height: 240,
        cameraPos: camPos,
        cameraTarget: center,
        background: '#F3F4F7',
        showFloor: false,
        showEdges: true,
      }
    );
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function renderFallbackStepThumbnail(
  project: TechnicProject,
  stepNumber: number,
  highlightCurrent = true
): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const targetStep =
      project.steps.find((s) => s.stepNumber === stepNumber) ?? project.steps[0];

    const instances: Canvas3DPartInstance[] = [];
    for (const step of project.steps) {
      if (step.stepNumber > stepNumber) break;
      const isCurrent = highlightCurrent && step.stepNumber === stepNumber;
      for (const placed of step.parts) {
        instances.push({
          uid: placed.uid,
          partId: placed.partId,
          color: placed.color,
          stepNumber: step.stepNumber,
          position: new THREE.Vector3(
            placed.position[0],
            placed.position[1],
            placed.position[2]
          ),
          rotationDeg: placed.rotation,
          highlighted: isCurrent,
        });
      }
    }

    const camPosArr = highlightCurrent
      ? targetStep.cameraPosition
      : project.defaultCamera.position;
    const camTargetArr = highlightCurrent
      ? targetStep.cameraTarget
      : project.defaultCamera.target;

    renderCanvas3DScene(ctx, instances, {
      width: 320,
      height: 240,
      cameraPos: new THREE.Vector3(camPosArr[0], camPosArr[1], camPosArr[2]),
      cameraTarget: new THREE.Vector3(
        camTargetArr[0],
        camTargetArr[1],
        camTargetArr[2]
      ),
      background: '#ECEFF4',
      showFloor: true,
      showEdges: false,
    });
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
