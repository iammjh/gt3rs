import * as THREE from 'three';
import { mats, matNames } from './materials.js';
import { merge } from './geo.js';

// Teardown order. off = how far the whole system travels, win = when it moves on the 0..1 teardown slider.
export const SYSTEMS = {
  wheels: { name: 'Wheels & tyres', off: [0, 0, 0], win: [0, 0.2] },
  aero: { name: 'Aerodynamics', off: [0, 0, 0], win: [0.06, 0.28] },
  body: { name: 'Body panels', off: [0, 0, 0], win: [0.12, 0.38] },
  glass: { name: 'Glass & lights', off: [0, 0, 0], win: [0.2, 0.42] },
  interior: { name: 'Interior', off: [0, 1.0, 0], win: [0.32, 0.55] },
  cooling: { name: 'Cooling & fluids', off: [1.3, 0, 0], win: [0.38, 0.58] },
  brakes: { name: 'Brakes', off: [0, 0, 0], win: [0.42, 0.62] },
  suspension: { name: 'Suspension & steering', off: [0, 0, 0], win: [0.46, 0.68] },
  exhaust: { name: 'Exhaust', off: [-3.4, 0.1, 0], win: [0.5, 0.72] },
  engine: { name: 'Engine', off: [-2.7, 0.85, 0], win: [0.54, 0.76] },
  gearbox: { name: 'PDK gearbox', off: [-0.9, 0.35, 0], win: [0.6, 0.8] },
  electrical: { name: 'Electrical', off: [0, 0.2, 0], win: [0.44, 0.66] },
  chassis: { name: 'Chassis', off: [0, 0, 0], win: [0.6, 0.85] },
};

export const parts = [];
export const carRoot = new THREE.Group();

/**
 * geo: geometry, or [[geometry, 'material'], ...] for multi-material parts.
 * o: { ex:[x,y,z] own travel, pivot, anim(part, state), d: description, win }
 */
export function add(sys, name, geo, mat, o = {}) {
  const list = Array.isArray(geo) && Array.isArray(geo[0]) ? geo : [[geo, mat]]; // raw: ready-made geometry and material objects
  const outer = new THREE.Group(), inner = new THREE.Group();
  outer.add(inner);
  const bb = new THREE.Box3();
  const gs = list.map(([g, m]) => { if (!o.raw) g = merge(g); g.computeBoundingBox(); bb.union(g.boundingBox); return [g, m]; });
  const pivot = o.pivot ? new THREE.Vector3(...o.pivot) : bb.getCenter(new THREE.Vector3());
  const part = {
    id: parts.length, sys, name, outer, inner, pivot, ex: new THREE.Vector3(...(o.ex || [0, 0, 0])), d: o.d || '', anim: o.anim, win: o.win,
    material: o.material || matNames[list[0][1]], size: bb.getSize(new THREE.Vector3()), animPos: new THREE.Vector3(), meshes: [], out: 0, outTarget: 0, hidden: false,
  };
  for (const [g, m] of gs) {
    g.translate(-pivot.x, -pivot.y, -pivot.z);
    const mesh = new THREE.Mesh(g, o.raw ? m : mats[m]);
    mesh.castShadow = !mesh.material.transparent;
    mesh.receiveShadow = true;
    mesh.userData = { part, base: mesh.material };
    part.meshes.push(mesh);
    inner.add(mesh);
  }
  part.box = bb.translate(pivot.clone().negate());
  outer.position.copy(pivot);
  carRoot.add(outer);
  parts.push(part);
  return part;
}
export const LR = [[-1, 'left'], [1, 'right']];
