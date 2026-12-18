import * as THREE from 'three';
import { TECHNIC_COLORS } from '../data/colors';
import type { TechnicColorId } from '../types/technic';

export interface PartMeshOptions {
  ghost?: boolean;
  highlighted?: boolean;
  selected?: boolean;
  showEdges?: boolean;
}

const HOLE_RADIUS = 0.295;
const BEAM_HALF_W = 0.465;
const BEAM_DEPTH = 0.84;
const BEVEL_SIZE = 0.028;
const BEVEL_THICKNESS = 0.032;

const geometryCache = new Map<string, THREE.BufferGeometry>();
const materialCache = new Map<string, THREE.Material>();

function addCircularHole(shape: THREE.Shape, cx: number, cy: number, radius = HOLE_RADIUS) {
  const hole = new THREE.Path();
  hole.absarc(cx, cy, radius, 0, Math.PI * 2, true);
  shape.holes.push(hole);
}

function addCrossAxleHole(shape: THREE.Shape, cx = 0, cy = 0, armHalf = 0.22, thickHalf = 0.082) {
  const h = new THREE.Path();
  // Clockwise path for hole
  h.moveTo(cx - thickHalf, cy + armHalf);
  h.lineTo(cx + thickHalf, cy + armHalf);
  h.lineTo(cx + thickHalf, cy + thickHalf);
  h.lineTo(cx + armHalf, cy + thickHalf);
  h.lineTo(cx + armHalf, cy - thickHalf);
  h.lineTo(cx + thickHalf, cy - thickHalf);
  h.lineTo(cx + thickHalf, cy - armHalf);
  h.lineTo(cx - thickHalf, cy - armHalf);
  h.lineTo(cx - thickHalf, cy - thickHalf);
  h.lineTo(cx - armHalf, cy - thickHalf);
  h.lineTo(cx - armHalf, cy + thickHalf);
  h.lineTo(cx - thickHalf, cy + thickHalf);
  h.closePath();
  shape.holes.push(h);
}

function getCachedGeometry(key: string, builder: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = geometryCache.get(key);
  if (!geo) {
    geo = builder();
    geo.computeVertexNormals();
    geometryCache.set(key, geo);
  }
  return geo;
}

function buildStraightBeamGeometry(lengthStuds: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfSpan = (lengthStuds - 1) / 2;

  if (lengthStuds <= 1) {
    shape.absarc(0, 0, BEAM_HALF_W, 0, Math.PI * 2, false);
  } else {
    shape.absarc(halfSpan, 0, BEAM_HALF_W, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-halfSpan, BEAM_HALF_W);
    shape.absarc(-halfSpan, 0, BEAM_HALF_W, Math.PI / 2, (Math.PI * 3) / 2, false);
    shape.closePath();
  }

  for (let i = 0; i < lengthStuds; i++) {
    const cx = -halfSpan + i;
    addCircularHole(shape, cx, 0, HOLE_RADIUS);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: BEAM_DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL_THICKNESS,
    bevelSize: BEVEL_SIZE,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.translate(0, 0, -BEAM_DEPTH / 2);
  return geo;
}

function buildLBeam3x5Geometry(): THREE.BufferGeometry {
  // Horizontal leg: (0,0) to (4,0), Vertical leg: (0,0) to (0,2)
  const r = BEAM_HALF_W;
  const shape = new THREE.Shape();

  // Start at bottom-left arc around (0,0)
  shape.absarc(0, 0, r, Math.PI, (Math.PI * 3) / 2, false);
  // Bottom edge to (4,0)
  shape.lineTo(4, -r);
  // Right end cap around (4,0)
  shape.absarc(4, 0, r, -Math.PI / 2, Math.PI / 2, false);
  // Top of horizontal leg back to inner corner (r, r)
  shape.lineTo(r + 0.14, r);
  shape.quadraticCurveTo(r, r, r, r + 0.14);
  // Right edge of vertical leg up to (0,2)
  shape.lineTo(r, 2);
  // Top end cap around (0,2)
  shape.absarc(0, 2, r, 0, Math.PI, false);
  // Left edge down to (0,0)
  shape.closePath();

  // Holes along horizontal leg
  for (let x = 0; x <= 4; x++) {
    addCircularHole(shape, x, 0, HOLE_RADIUS);
  }
  // Holes along vertical leg
  addCircularHole(shape, 0, 1, HOLE_RADIUS);
  addCircularHole(shape, 0, 2, HOLE_RADIUS);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: BEAM_DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL_THICKNESS,
    bevelSize: BEVEL_SIZE,
    bevelSegments: 2,
    curveSegments: 16,
  });
  // Center roughly around (1.5, 0.5) so rotations feel natural while staying on exact grid
  geo.translate(-2, -1, -BEAM_DEPTH / 2);
  return geo;
}

function buildFrame5x7Geometry(): THREE.BufferGeometry {
  // Outer rectangle spanning X: [-3.46, 3.46], Y: [-2.46, 2.46]
  const ox = 3.46;
  const oy = 2.46;
  const cr = 0.42;
  const shape = new THREE.Shape();

  shape.moveTo(-ox + cr, -oy);
  shape.lineTo(ox - cr, -oy);
  shape.quadraticCurveTo(ox, -oy, ox, -oy + cr);
  shape.lineTo(ox, oy - cr);
  shape.quadraticCurveTo(ox, oy, ox - cr, oy);
  shape.lineTo(-ox + cr, oy);
  shape.quadraticCurveTo(-ox, oy, -ox, oy - cr);
  shape.lineTo(-ox, -oy + cr);
  shape.quadraticCurveTo(-ox, -oy, -ox + cr, -oy);
  shape.closePath();

  // Large central rectangular cutout (3x5 interior open space)
  const ix = 2.48;
  const iy = 1.48;
  const ir = 0.2;
  const centerHole = new THREE.Path();
  centerHole.moveTo(-ix + ir, -iy);
  centerHole.lineTo(-ix, -iy + ir);
  centerHole.lineTo(-ix, iy - ir);
  centerHole.lineTo(-ix + ir, iy);
  centerHole.lineTo(ix - ir, iy);
  centerHole.lineTo(ix, iy - ir);
  centerHole.lineTo(ix, -iy + ir);
  centerHole.lineTo(ix - ir, -iy);
  centerHole.closePath();
  shape.holes.push(centerHole);

  // Perimeter Technic holes
  for (let x = -3; x <= 3; x++) {
    addCircularHole(shape, x, -2, HOLE_RADIUS);
    addCircularHole(shape, x, 2, HOLE_RADIUS);
  }
  for (let y = -1; y <= 1; y++) {
    addCircularHole(shape, -3, y, HOLE_RADIUS);
    addCircularHole(shape, 3, y, HOLE_RADIUS);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: BEAM_DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL_THICKNESS,
    bevelSize: BEVEL_SIZE,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -BEAM_DEPTH / 2);
  return geo;
}

function buildGearGeometry(teeth: number): THREE.BufferGeometry {
  const pitchR = teeth / 16;
  const addendum = teeth === 8 ? 0.12 : 0.125;
  const dedendum = teeth === 8 ? 0.115 : 0.135;
  const outerR = pitchR + addendum;
  const rootR = Math.max(0.35, pitchR - dedendum);

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const base = i * step;
    const a0 = base;
    const a1 = base + step * 0.22;
    const a2 = base + step * 0.34;
    const a3 = base + step * 0.62;
    const a4 = base + step * 0.74;

    const p0x = Math.cos(a0) * rootR;
    const p0y = Math.sin(a0) * rootR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);

    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  // Central cross axle hole
  addCrossAxleHole(shape, 0, 0, 0.215, 0.08);

  // Authentic Technic lightening & pin holes for larger gears
  if (teeth === 24) {
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      addCircularHole(shape, Math.cos(ang) * 0.85, Math.sin(ang) * 0.85, 0.26);
    }
  } else if (teeth === 40) {
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3;
      addCircularHole(shape, Math.cos(ang) * 1.62, Math.sin(ang) * 1.62, 0.31);
    }
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3 + Math.PI / 6;
      addCircularHole(shape, Math.cos(ang) * 0.92, Math.sin(ang) * 0.92, 0.24);
    }
  }

  const depth = teeth === 8 ? 0.84 : 0.44;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function buildCrossAxleGeometry(lengthStuds: number): THREE.BufferGeometry {
  const arm = 0.22;
  const thick = 0.078;
  const shape = new THREE.Shape();
  shape.moveTo(-thick, arm);
  shape.lineTo(-thick, thick);
  shape.lineTo(-arm, thick);
  shape.lineTo(-arm, -thick);
  shape.lineTo(-thick, -thick);
  shape.lineTo(-thick, -arm);
  shape.lineTo(thick, -arm);
  shape.lineTo(thick, -thick);
  shape.lineTo(arm, -thick);
  shape.lineTo(arm, thick);
  shape.lineTo(thick, thick);
  shape.lineTo(thick, arm);
  shape.closePath();

  const len = lengthStuds - 0.06;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -len / 2);
  return geo;
}

function buildBushGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.44, 0, Math.PI * 2, false);
  addCrossAxleHole(shape, 0, 0, 0.225, 0.084);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.84,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -0.42);
  return geo;
}

function buildPanel5x3Geometry(): THREE.BufferGeometry {
  // Sleek tapered Technic fairing wing spanning 5L along X, 2.3L high along Y
  const shape = new THREE.Shape();
  shape.moveTo(-2.45, -0.45);
  shape.lineTo(2.45, -0.45);
  shape.quadraticCurveTo(2.65, -0.45, 2.55, 0.15);
  shape.lineTo(1.75, 1.55);
  shape.quadraticCurveTo(1.5, 1.9, 0.95, 1.9);
  shape.lineTo(-1.85, 1.35);
  shape.quadraticCurveTo(-2.45, 1.15, -2.45, 0.55);
  shape.closePath();

  addCircularHole(shape, -2, 0, HOLE_RADIUS);
  addCircularHole(shape, 0, 0, HOLE_RADIUS);
  addCircularHole(shape, 2, 0, HOLE_RADIUS);
  addCircularHole(shape, 1, 1.15, HOLE_RADIUS * 0.92);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.18);
  return geo;
}

function buildClawGeometry(): THREE.BufferGeometry {
  // Curved mechanical robotic claw with mounting hole at (0,0)
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.44, Math.PI * 0.5, Math.PI * 1.65, false);
  shape.lineTo(1.8, -0.42);
  shape.quadraticCurveTo(2.8, -0.35, 3.35, 0.45);
  shape.lineTo(3.12, 0.68);
  shape.quadraticCurveTo(2.45, 0.12, 1.65, 0.14);
  shape.lineTo(0.45, 0.42);
  shape.closePath();

  addCircularHole(shape, 0, 0, HOLE_RADIUS);
  addCircularHole(shape, 1.0, -0.08, HOLE_RADIUS * 0.85);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.24);
  return geo;
}

function buildPulleyGeometry(): THREE.BufferGeometry {
  // Lathe profile for Technic winch/pulley drum (axis along Y, rotated to Z)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.24, -0.46),
    new THREE.Vector2(1.18, -0.46),
    new THREE.Vector2(1.18, -0.34),
    new THREE.Vector2(0.72, -0.24),
    new THREE.Vector2(0.72, 0.24),
    new THREE.Vector2(1.18, 0.34),
    new THREE.Vector2(1.18, 0.46),
    new THREE.Vector2(0.24, 0.46),
    new THREE.Vector2(0.24, -0.46),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function buildTireProfileGeometry(): THREE.BufferGeometry {
  // Chunky off-road rubber tire carcass rotated so axle is along Z
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(1.02, -0.62),
    new THREE.Vector2(1.38, -0.74),
    new THREE.Vector2(1.68, -0.64),
    new THREE.Vector2(1.74, -0.45),
    new THREE.Vector2(1.74, 0.45),
    new THREE.Vector2(1.68, 0.64),
    new THREE.Vector2(1.38, 0.74),
    new THREE.Vector2(1.02, 0.62),
    new THREE.Vector2(1.02, -0.62),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.rotateX(Math.PI / 2);
  return geo;
}

class HelixCurve extends THREE.Curve<THREE.Vector3> {
  radius: number;
  height: number;
  turns: number;
  constructor(radius: number, height: number, turns: number) {
    super();
    this.radius = radius;
    this.height = height;
    this.turns = turns;
  }
  getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    const x = Math.cos(angle) * this.radius;
    const z = Math.sin(angle) * this.radius;
    const y = (t - 0.5) * this.height;
    return optionalTarget.set(x, y, z);
  }
}

function getPlasticMaterial(
  colorId: TechnicColorId,
  options: PartMeshOptions = {}
): THREE.MeshPhysicalMaterial {
  const def = TECHNIC_COLORS[colorId] ?? TECHNIC_COLORS['light-gray'];
  const key = `${colorId}::${options.ghost ? 'g' : 's'}::${options.highlighted ? 'h' : 'n'}::${options.selected ? 'sel' : 'nosel'}`;

  const existing = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (existing) return existing;

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(def.hex),
    roughness: options.ghost ? 0.6 : def.roughness,
    metalness: options.ghost ? 0.0 : def.metalness,
    clearcoat: options.ghost ? 0.0 : def.clearcoat,
    clearcoatRoughness: 0.18,
    transparent: Boolean(options.ghost),
    opacity: options.ghost ? 0.22 : 1.0,
    depthWrite: !options.ghost,
    emissive: options.selected
      ? new THREE.Color('#E85D04')
      : options.highlighted
        ? new THREE.Color('#F97316')
        : new THREE.Color('#000000'),
    emissiveIntensity: options.selected ? 0.35 : options.highlighted ? 0.14 : 0.0,
  });

  materialCache.set(key, mat);
  return mat;
}

function getSpecialMaterial(
  kind: 'rubber' | 'chrome' | 'steel' | 'dark-rim',
  options: PartMeshOptions = {}
): THREE.MeshStandardMaterial {
  const key = `special::${kind}::${options.ghost ? 'g' : 's'}::${options.highlighted ? 'h' : 'n'}::${options.selected ? 'sel' : 'nosel'}`;
  const existing = materialCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (existing) return existing;

  const presets = {
    rubber: { color: '#1A1C20', roughness: 0.88, metalness: 0.02 },
    chrome: { color: '#E2E8F0', roughness: 0.14, metalness: 0.92 },
    steel: { color: '#475569', roughness: 0.26, metalness: 0.8 },
    'dark-rim': { color: '#272C35', roughness: 0.28, metalness: 0.28 },
  }[kind];

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(presets.color),
    roughness: presets.roughness,
    metalness: presets.metalness,
    transparent: Boolean(options.ghost),
    opacity: options.ghost ? 0.22 : 1.0,
    depthWrite: !options.ghost,
    emissive: options.selected
      ? new THREE.Color('#E85D04')
      : options.highlighted
        ? new THREE.Color('#F97316')
        : new THREE.Color('#000000'),
    emissiveIntensity: options.selected ? 0.32 : options.highlighted ? 0.12 : 0.0,
  });

  materialCache.set(key, mat);
  return mat;
}

function attachOptionalEdges(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  options: PartMeshOptions
) {
  if (!options.showEdges && !options.highlighted && !options.selected) return;
  const edgeGeo = new THREE.EdgesGeometry(geo, 32);
  const edgeColor = options.selected ? 0xe85d04 : options.highlighted ? 0xea580c : 0x1e293b;
  const edgeMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: options.selected ? 0.95 : options.highlighted ? 0.55 : 0.22,
  });
  const lines = new THREE.LineSegments(edgeGeo, edgeMat);
  lines.userData.isHelperEdge = true;
  group.add(lines);
}

export function createTechnicPartMesh(
  partId: string,
  colorId: TechnicColorId,
  options: PartMeshOptions = {}
): THREE.Group {
  const group = new THREE.Group();
  group.name = `technic_${partId}`;
  const mainMat = getPlasticMaterial(colorId, options);

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material = mainMat,
    pos?: [number, number, number],
    rot?: [number, number, number],
    addEdges = true
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = !options.ghost;
    mesh.receiveShadow = !options.ghost;
    group.add(mesh);
    if (addEdges && (options.showEdges || options.highlighted || options.selected)) {
      const edgeGeo = new THREE.EdgesGeometry(geo, 35);
      const edgeMat = new THREE.LineBasicMaterial({
        color: options.selected ? 0xe85d04 : options.highlighted ? 0xf97316 : 0x334155,
        transparent: true,
        opacity: options.selected ? 0.95 : options.highlighted ? 0.42 : 0.18,
      });
      const lines = new THREE.LineSegments(edgeGeo, edgeMat);
      if (pos) lines.position.set(pos[0], pos[1], pos[2]);
      if (rot) lines.rotation.set(rot[0], rot[1], rot[2]);
      lines.userData.isHelperEdge = true;
      group.add(lines);
    }
    return mesh;
  };

  switch (partId) {
    case 'beam-3': {
      const geo = getCachedGeometry('beam-3', () => buildStraightBeamGeometry(3));
      addMesh(geo);
      break;
    }
    case 'beam-5': {
      const geo = getCachedGeometry('beam-5', () => buildStraightBeamGeometry(5));
      addMesh(geo);
      break;
    }
    case 'beam-7': {
      const geo = getCachedGeometry('beam-7', () => buildStraightBeamGeometry(7));
      addMesh(geo);
      break;
    }
    case 'beam-11': {
      const geo = getCachedGeometry('beam-11', () => buildStraightBeamGeometry(11));
      addMesh(geo);
      break;
    }
    case 'beam-l-3x5': {
      const geo = getCachedGeometry('beam-l-3x5', buildLBeam3x5Geometry);
      addMesh(geo);
      break;
    }
    case 'frame-5x7': {
      const geo = getCachedGeometry('frame-5x7', buildFrame5x7Geometry);
      addMesh(geo);
      break;
    }
    case 'gear-8': {
      const geo = getCachedGeometry('gear-8', () => buildGearGeometry(8));
      addMesh(geo);
      break;
    }
    case 'gear-16': {
      const geo = getCachedGeometry('gear-16', () => buildGearGeometry(16));
      addMesh(geo);
      // Inner hub collar for visual depth
      const hub = getCachedGeometry('gear-16-hub', () => {
        const g = new THREE.CylinderGeometry(0.45, 0.45, 0.62, 20);
        g.rotateX(Math.PI / 2);
        return g;
      });
      addMesh(hub, mainMat, undefined, undefined, false);
      break;
    }
    case 'gear-24': {
      const geo = getCachedGeometry('gear-24', () => buildGearGeometry(24));
      addMesh(geo);
      const hub = getCachedGeometry('gear-24-hub', () => {
        const g = new THREE.CylinderGeometry(0.48, 0.48, 0.66, 20);
        g.rotateX(Math.PI / 2);
        return g;
      });
      addMesh(hub, mainMat, undefined, undefined, false);
      break;
    }
    case 'gear-40': {
      const geo = getCachedGeometry('gear-40', () => buildGearGeometry(40));
      addMesh(geo);
      const hub = getCachedGeometry('gear-40-hub', () => {
        const g = new THREE.CylinderGeometry(0.55, 0.55, 0.72, 24);
        g.rotateX(Math.PI / 2);
        return g;
      });
      addMesh(hub, mainMat, undefined, undefined, false);
      break;
    }
    case 'axle-3': {
      const geo = getCachedGeometry('axle-3', () => buildCrossAxleGeometry(3));
      addMesh(geo);
      break;
    }
    case 'axle-5': {
      const geo = getCachedGeometry('axle-5', () => buildCrossAxleGeometry(5));
      addMesh(geo);
      break;
    }
    case 'axle-8': {
      const geo = getCachedGeometry('axle-8', () => buildCrossAxleGeometry(8));
      addMesh(geo);
      break;
    }
    case 'bush-1': {
      const geo = getCachedGeometry('bush-1', buildBushGeometry);
      addMesh(geo);
      // Signature Technic center grip groove ring
      const groove = getCachedGeometry('bush-groove', () => {
        const g = new THREE.TorusGeometry(0.43, 0.04, 10, 22);
        return g;
      });
      addMesh(groove, mainMat, [0, 0, 0], undefined, false);
      break;
    }
    case 'pin-2':
    case 'pin-3': {
      const len = partId === 'pin-3' ? 2.9 : 1.92;
      const bodyGeo = getCachedGeometry(`${partId}-body`, () => {
        const g = new THREE.CylinderGeometry(0.285, 0.285, len, 18);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const collarGeo = getCachedGeometry('pin-collar', () => {
        const g = new THREE.CylinderGeometry(0.365, 0.365, 0.16, 18);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const tipRingGeo = getCachedGeometry('pin-tip-ring', () => {
        const g = new THREE.TorusGeometry(0.29, 0.032, 8, 16);
        return g;
      });
      addMesh(bodyGeo);
      addMesh(collarGeo, mainMat, [0, 0, partId === 'pin-3' ? -0.45 : 0], undefined, false);
      addMesh(tipRingGeo, mainMat, [0, 0, len / 2 - 0.12], undefined, false);
      addMesh(tipRingGeo, mainMat, [0, 0, -len / 2 + 0.12], undefined, false);
      break;
    }
    case 'connector-90': {
      // Two perpendicular Technic barrels joined by a structural block
      const blockGeo = getCachedGeometry('conn-90-block', () => new THREE.BoxGeometry(0.88, 0.88, 0.88));
      const barrelZ = getCachedGeometry('conn-90-bz', () => {
        const g = new THREE.CylinderGeometry(0.45, 0.45, 0.96, 18);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const barrelX = getCachedGeometry('conn-90-bx', () => {
        const g = new THREE.CylinderGeometry(0.45, 0.45, 0.96, 18);
        g.rotateZ(Math.PI / 2);
        return g;
      });
      addMesh(blockGeo);
      addMesh(barrelZ, mainMat, [0, 0, 0.48], undefined, false);
      addMesh(barrelX, mainMat, [0.48, 0, 0], undefined, false);
      break;
    }
    case 'wheel-43': {
      const rubberMat = getSpecialMaterial('rubber', options);
      const rimMat = colorId === 'black' ? getSpecialMaterial('dark-rim', options) : mainMat;

      // 1. Chunky rubber tire carcass
      const tireGeo = getCachedGeometry('wheel-43-tire', buildTireProfileGeometry);
      addMesh(tireGeo, rubberMat, undefined, undefined, false);

      // 2. Molded radial off-road tread blocks (18 lugs)
      const lugGeo = getCachedGeometry('wheel-43-lug', () => new THREE.BoxGeometry(0.28, 0.16, 0.52));
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2;
        const r = 1.72;
        const zOff = i % 2 === 0 ? 0.28 : -0.28;
        const mesh = new THREE.Mesh(lugGeo, rubberMat);
        mesh.position.set(Math.cos(angle) * r, Math.sin(angle) * r, zOff);
        mesh.rotation.set(0, 0, angle + Math.PI / 2);
        mesh.castShadow = !options.ghost;
        mesh.receiveShadow = !options.ghost;
        group.add(mesh);
      }

      // 3. Recessed rim cylinder + 6 spokes + axle hub
      const rimBarrel = getCachedGeometry('wheel-43-rim', () => {
        const g = new THREE.CylinderGeometry(1.04, 1.04, 1.08, 24);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const rimPlate = getCachedGeometry('wheel-43-plate', () => {
        const g = new THREE.CylinderGeometry(0.96, 0.96, 0.24, 24);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const hubGeo = getCachedGeometry('wheel-43-hub', () => {
        const g = new THREE.CylinderGeometry(0.36, 0.36, 1.18, 16);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const spokeGeo = getCachedGeometry('wheel-43-spoke', () => new THREE.BoxGeometry(0.18, 1.85, 0.22));

      addMesh(rimBarrel, rimMat, undefined, undefined, true);
      addMesh(rimPlate, rimMat, [0, 0, -0.1], undefined, false);
      addMesh(hubGeo, getSpecialMaterial('steel', options), undefined, undefined, false);
      for (let s = 0; s < 3; s++) {
        addMesh(spokeGeo, rimMat, [0, 0, 0.28], [0, 0, (s * Math.PI) / 3], false);
      }
      break;
    }
    case 'pulley-winch': {
      const geo = getCachedGeometry('pulley-winch', buildPulleyGeometry);
      addMesh(geo);
      break;
    }
    case 'panel-5x3': {
      const geo = getCachedGeometry('panel-5x3', buildPanel5x3Geometry);
      addMesh(geo);
      break;
    }
    case 'shock-spring': {
      const steelMat = getSpecialMaterial('steel', options);
      const chromeMat = getSpecialMaterial('chrome', options);
      const darkMat = getPlasticMaterial('dark-gray', options);

      // Lower body sleeve
      const lowerBody = getCachedGeometry('shock-lower', () => new THREE.CylinderGeometry(0.32, 0.32, 1.45, 16));
      // Chrome inner piston rod
      const pistonRod = getCachedGeometry('shock-rod', () => new THREE.CylinderGeometry(0.14, 0.14, 2.75, 14));
      // Upper collar cap
      const topCap = getCachedGeometry('shock-top', () => new THREE.CylinderGeometry(0.42, 0.42, 0.45, 16));
      // Helical coil spring
      const coilGeo = getCachedGeometry('shock-coil', () => {
        const helix = new HelixCurve(0.44, 1.95, 6.5);
        return new THREE.TubeGeometry(helix, 64, 0.068, 8, false);
      });
      // Top & bottom eyelet mounting rings
      const eyeletGeo = getCachedGeometry('shock-eye', () => {
        const s = new THREE.Shape();
        s.absarc(0, 0, 0.42, 0, Math.PI * 2, false);
        addCircularHole(s, 0, 0, 0.26);
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.46, bevelEnabled: false, curveSegments: 14 });
        g.translate(0, 0, -0.23);
        return g;
      });

      addMesh(lowerBody, darkMat, [0, -0.78, 0], undefined, false);
      addMesh(pistonRod, chromeMat, [0, 0.1, 0], undefined, false);
      addMesh(topCap, mainMat, [0, 1.05, 0], undefined, false);
      addMesh(coilGeo, steelMat, [0, 0.05, 0], undefined, false);
      addMesh(eyeletGeo, darkMat, [0, -1.7, 0], undefined, true);
      addMesh(eyeletGeo, mainMat, [0, 1.7, 0], undefined, true);
      break;
    }
    case 'claw-technic': {
      const geo = getCachedGeometry('claw-technic', buildClawGeometry);
      addMesh(geo);
      break;
    }
    default: {
      const fallback = getCachedGeometry('beam-3', () => buildStraightBeamGeometry(3));
      addMesh(fallback);
      attachOptionalEdges(group, fallback, options);
      break;
    }
  }

  return group;
}
