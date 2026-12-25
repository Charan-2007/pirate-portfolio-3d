import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createInkMaterial, getOutlineMaterial } from './inkMaterial';

// Crisp 5x5 chunky bitmap font definitions for uppercase block letters used in chapter names.
// Every letter is built from merged extruded rounded rectangles with toon shading + outline.
const FONT_5X5 = {
  A: ['01110', '10001', '11111', '10001', '10001'],
  B: ['11110', '10001', '11110', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '11110', '10000', '11111'],
  H: ['10001', '10001', '11111', '10001', '10001'],
  I: ['111', '010', '010', '010', '111'],
  J: ['00111', '00010', '00010', '10010', '01100'],
  N: ['10001', '11001', '10101', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '11110', '10000', '10000'],
  R: ['11110', '10001', '11110', '10100', '10010'],
  S: ['01111', '10000', '01110', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100'],
};

function makeMat(color, halftone) {
  return createInkMaterial({ color, halftone });
}

function addBox(parent, geoArgs, pos, mat, outlineMat, rot = null) {
  const geo = new THREE.BoxGeometry(geoArgs[0], geoArgs[1], geoArgs[2]);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (outlineMat) {
    const o = new THREE.Mesh(geo, outlineMat);
    mesh.add(o);
  }
  return mesh;
}

function addMesh(parent, geo, pos, mat, outlineMat, rot = null, name = '') {
  const mesh = new THREE.Mesh(geo, mat);
  if (name) mesh.name = name;
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (outlineMat) {
    const o = new THREE.Mesh(geo, outlineMat);
    mesh.add(o);
  }
  return mesh;
}

export function createPlaceholderEmblem(kind, { halftone = true, outlines = true } = {}) {
  const grp = new THREE.Group();
  grp.name = `emblem-${kind}`;
  const outlineMat = outlines ? getOutlineMaterial(0.035) : null;

  const base = makeMat('#F2F5F8', halftone);
  const dark = makeMat('#263240', halftone);
  const accent = makeMat('#7C5CFF', halftone);
  const accentTeal = makeMat('#3FC7C0', halftone);
  const gold = makeMat('#F2C14E', halftone);
  const coral = makeMat('#E5594A', halftone);
  const wood = makeMat('#C88A55', halftone);

  if (kind === 'about-cap-books') {
    // Stack of 3 books on ground
    addBox(grp, [4.6, 0.72, 3.3], [0, 0.36, 0], accentTeal, outlineMat, [0, 0.08, 0]);
    addBox(grp, [4.3, 0.68, 3.0], [0.1, 1.06, -0.05], coral, outlineMat, [0, -0.1, 0]);
    addBox(grp, [4.0, 0.62, 2.8], [-0.08, 1.71, 0.08], gold, outlineMat, [0, 0.14, 0]);
    // White page edge inserts
    addBox(grp, [4.2, 0.44, 0.25], [0.1, 1.06, 1.42], base, null, [0, -0.1, 0]);
    // Graduation cap skullcap + mortarboard + gold button & tassel
    addMesh(grp, new THREE.CylinderGeometry(1.15, 1.32, 0.95, 14), [0, 2.48, 0], dark, outlineMat);
    addBox(grp, [3.6, 0.2, 3.6], [0, 3.04, 0], dark, outlineMat, [0.06, Math.PI * 0.25, 0.04]);
    addMesh(grp, new THREE.SphereGeometry(0.18, 10, 8), [0, 3.22, 0], gold, outlineMat);
    addBox(grp, [0.12, 0.1, 1.9], [0.72, 3.16, 0.72], gold, outlineMat, [0, -Math.PI * 0.25, 0]);
    addMesh(grp, new THREE.CylinderGeometry(0.16, 0.24, 0.75, 8), [1.32, 2.68, 1.32], gold, outlineMat);
    grp.scale.setScalar(1.55);
  } else if (kind === 'tech-laptop') {
    // Round low pedestal
    addMesh(grp, new THREE.CylinderGeometry(3.4, 3.7, 0.7, 20), [0, 0.35, 0], base, outlineMat);
    addMesh(grp, new THREE.CylinderGeometry(2.9, 3.0, 0.24, 20), [0, 0.8, 0], dark, outlineMat);
    // Laptop base deck
    addBox(grp, [4.6, 0.32, 3.1], [0, 1.08, 0.35], base, outlineMat);
    addBox(grp, [3.9, 0.08, 1.95], [0, 1.26, 0.15], dark, null);
    // Lid tilted back + glowing screen
    const lid = new THREE.Group();
    lid.position.set(0, 1.22, -1.12);
    lid.rotation.x = -0.28;
    grp.add(lid);
    addBox(lid, [4.6, 3.0, 0.28], [0, 1.5, 0], base, outlineMat);
    addBox(lid, [4.05, 2.45, 0.08], [0, 1.5, 0.16], dark, null);
    // Raised "</>" glyph in accent color
    addBox(lid, [0.24, 0.9, 0.16], [-1.02, 1.66, 0.24], accentTeal, outlineMat, [0, 0, -0.58]);
    addBox(lid, [0.24, 0.9, 0.16], [-1.02, 1.22, 0.24], accentTeal, outlineMat, [0, 0, 0.58]);
    addBox(lid, [0.24, 1.55, 0.16], [0, 1.46, 0.24], gold, outlineMat, [0, 0, -0.26]);
    addBox(lid, [0.24, 0.9, 0.16], [1.02, 1.66, 0.24], accentTeal, outlineMat, [0, 0, 0.58]);
    addBox(lid, [0.24, 0.9, 0.16], [1.02, 1.22, 0.24], accentTeal, outlineMat, [0, 0, -0.58]);
    grp.scale.setScalar(1.45);
  } else if (kind === 'certs-trophy') {
    // 3-step podium
    addBox(grp, [5.6, 0.7, 3.6], [0, 0.35, 0], base, outlineMat);
    addBox(grp, [4.0, 0.65, 2.8], [0, 1.02, 0], dark, outlineMat);
    addBox(grp, [2.6, 0.6, 2.2], [0, 1.64, 0], accent, outlineMat);
    // Lathe cup trophy
    const profile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(1.05, 0.0),
      new THREE.Vector2(0.95, 0.32),
      new THREE.Vector2(0.38, 0.65),
      new THREE.Vector2(0.28, 1.45),
      new THREE.Vector2(0.85, 2.05),
      new THREE.Vector2(1.45, 3.05),
      new THREE.Vector2(1.62, 3.75),
      new THREE.Vector2(1.38, 3.75),
      new THREE.Vector2(0.0, 2.35),
    ];
    addMesh(grp, new THREE.LatheGeometry(profile, 18), [0, 1.94, 0], gold, outlineMat);
    // Two handles
    const handleGeo = new THREE.TorusGeometry(0.68, 0.14, 8, 14, Math.PI * 1.15);
    addMesh(grp, handleGeo, [-1.38, 4.78, 0], gold, outlineMat, [0, 0, Math.PI * 0.45]);
    addMesh(grp, handleGeo, [1.38, 4.78, 0], gold, outlineMat, [0, Math.PI, Math.PI * 0.45]);
    // Rolled scroll + medal on podium
    addMesh(grp, new THREE.CylinderGeometry(0.28, 0.28, 1.9, 10), [-1.85, 1.0, 1.2], base, outlineMat, [0, 0.2, Math.PI * 0.5]);
    addMesh(grp, new THREE.TorusGeometry(0.3, 0.06, 6, 10), [-1.85, 1.0, 1.2], coral, null, [0, Math.PI * 0.5 + 0.2, 0]);
    addMesh(grp, new THREE.CylinderGeometry(0.45, 0.45, 0.16, 14), [1.95, 1.1, 1.05], gold, outlineMat, [Math.PI * 0.4, 0, 0]);
    grp.scale.setScalar(1.38);
  } else if (kind === 'contact-bottle') {
    // Code-built fallback bottle if GLB is missing (no 404)
    const bodyPts = [
      new THREE.Vector2(0, 0.14), new THREE.Vector2(0.62, 0.0), new THREE.Vector2(0.65, 1.35),
      new THREE.Vector2(0.22, 2.02), new THREE.Vector2(0.22, 2.40), new THREE.Vector2(0.27, 2.52),
      new THREE.Vector2(0.18, 2.58),
    ];
    const glassMat = createInkMaterial({ color: '#BFE8F5', halftone: false, transparent: true, opacity: halftone ? 0.35 : 0.45, side: THREE.DoubleSide });
    glassMat.depthWrite = false;
    const gMesh = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 18), glassMat);
    gMesh.renderOrder = 5;
    grp.add(gMesh);
    addMesh(grp, new THREE.CylinderGeometry(0.16, 0.21, 0.48, 12), [0, 2.60, 0], makeMat('#5B361C', halftone), outlineMat);
    addMesh(grp, new THREE.TorusGeometry(0.24, 0.045, 6, 14), [0, 2.28, 0], makeMat('#7F5C33', halftone), outlineMat, [Math.PI * 0.5, 0, 0]);
    const scr = addMesh(grp, new THREE.CylinderGeometry(0.18, 0.18, 1.2, 12, 1, true), [-0.06, 0.78, 0], makeMat('#D9BC8F', halftone), outlineMat, [0.06, 0, -0.34]);
    addMesh(grp, new THREE.TorusGeometry(0.19, 0.03, 6, 12), [-0.06, 0.78, 0], makeMat('#AD3D33', halftone), null, [Math.PI * 0.5, -0.34, 0]);
    void scr;
    grp.scale.setScalar(3.6);
  } else if (kind === 'contact-mailbox') {
    // Post
    addBox(grp, [0.55, 3.0, 0.55], [0, 1.5, 0], wood, outlineMat);
    addMesh(grp, new THREE.CylinderGeometry(1.1, 1.25, 0.35, 12), [0, 0.175, 0], dark, outlineMat);
    // Rounded postbox body
    addBox(grp, [2.0, 1.3, 3.0], [0, 3.35, 0], accent, outlineMat);
    addMesh(grp, new THREE.CylinderGeometry(1.0, 1.0, 3.0, 14, 1, false, 0, Math.PI), [0, 4.0, 0], accent, outlineMat, [Math.PI * 0.5, Math.PI * 0.5, 0]);
    // Door front dark trim
    addBox(grp, [1.72, 1.45, 0.14], [0, 3.45, 1.52], dark, outlineMat);
    // Flag UP
    addBox(grp, [0.14, 1.45, 0.18], [1.12, 4.15, 0.4], coral, outlineMat);
    addBox(grp, [0.14, 0.5, 0.8], [1.12, 4.65, 0.82], coral, outlineMat);
    // Leaning envelope
    addBox(grp, [1.6, 1.05, 0.12], [-1.35, 0.62, 0.8], base, outlineMat, [-0.28, 0.42, 0]);
    // Paper plane mesh named "plane" for floating bob animation
    const planeGeo = new THREE.BufferGeometry();
    const pVerts = new Float32Array([
      0, 0, 1.15,    -0.85, 0.16, -0.8,   -0.16, 0.04, -0.55,
      0, 0, 1.15,    -0.16, 0.04, -0.55,   0, -0.28, -0.55,
      0, 0, 1.15,     0, -0.28, -0.55,     0.16, 0.04, -0.55,
      0, 0, 1.15,     0.16, 0.04, -0.55,   0.85, 0.16, -0.8,
    ]);
    planeGeo.setAttribute('position', new THREE.BufferAttribute(pVerts, 3));
    planeGeo.computeVertexNormals();
    const planeMat = createInkMaterial({ color: '#FFFFFF', side: THREE.DoubleSide, halftone });
    addMesh(grp, planeGeo, [1.85, 5.9, 1.1], planeMat, outlineMat, [0.15, -0.55, -0.22], 'plane');
    grp.scale.setScalar(1.38);
  } else if (kind === 'projects-screens') {
    // 3 small floating framed screens around the Kenney tower
    const positions = [
      [-4.2, 4.4, 2.2, 0.35],
      [4.0, 5.2, 1.4, -0.42],
      [0.4, 7.6, -2.8, 0.08],
    ];
    const screenColors = [accent, accentTeal, gold];
    positions.forEach(([px, py, pz, ry], idx) => {
      const sg = new THREE.Group();
      sg.name = `screen-${idx + 1}`;
      sg.position.set(px, py, pz);
      sg.rotation.set(0, ry, 0);
      addBox(sg, [2.8, 1.9, 0.22], [0, 0, 0], dark, outlineMat);
      addBox(sg, [2.42, 1.52, 0.08], [0, 0, 0.12], screenColors[idx], null);
      addBox(sg, [1.6, 0.18, 0.12], [-0.25, 0.38, 0.16], base, null);
      addBox(sg, [1.1, 0.14, 0.12], [-0.5, 0.05, 0.16], base, null);
      grp.add(sg);
    });
  }

  return grp;
}

export function createBlockWord(word, { color = '#FFFFFF', depth = 0.72, cell = 0.42, halftone = true, outlines = true } = {}) {
  const grp = new THREE.Group();
  grp.name = `letters-${word.toLowerCase()}`;
  const mat = createInkMaterial({ color, halftone });
  const outlineMat = outlines ? getOutlineMaterial(0.032) : null;

  const chars = String(word || '').toUpperCase().split('');
  const charGap = cell * 1.1;
  const widths = chars.map((c) => (FONT_5X5[c]?.[0]?.length || 3) * cell);
  const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * charGap;

  // Build crisp beveled extruded cube per lit pixel (grouped per char for clean low-poly readability)
  const unitGeo = new THREE.BoxGeometry(cell * 1.02, cell * 1.02, depth);
  const parts = [];
  let cursorX = -totalW * 0.5;
  chars.forEach((ch, ci) => {
    const grid = FONT_5X5[ch];
    if (!grid) {
      cursorX += widths[ci] + charGap;
      return;
    }
    const rows = grid.length;
    const cols = grid[0].length;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (grid[r][c] !== '1') continue;
        const g = unitGeo.clone();
        g.translate(
          cursorX + (c + 0.5) * cell,
          (rows - 1 - r + 0.5) * cell,
          0
        );
        parts.push(g);
      }
    }
    cursorX += widths[ci] + charGap;
  });
  unitGeo.dispose();

  if (parts.length > 0) {
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (merged) {
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const wordMesh = new THREE.Mesh(merged, mat);
      wordMesh.name = `word-mesh-${word.toLowerCase()}`;
      wordMesh.castShadow = true;
      wordMesh.receiveShadow = true;
      grp.add(wordMesh);
      if (outlineMat) {
        grp.add(new THREE.Mesh(merged, outlineMat));
      }
    }
  }

  // Slightly slant back for heroic top-down readability
  grp.rotation.x = -0.22;
  return grp;
}
