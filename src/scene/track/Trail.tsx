/**
 * Driven-path overlay: the ribbon the car has actually driven, sampled by the sim (one point
 * every 0.5 m). Drawn as a thin strip so it reads clearly on the dark road at any zoom level.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { host } from '../../app/host';

const MAX_POINTS = 3000;
const Y = 0.028;
const HALF_WIDTH = 0.22;

export function Trail() {
  const positions = useMemo(() => new Float32Array(MAX_POINTS * 2 * 3), []);

  const mesh = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const indices: number[] = [];
    for (let i = 0; i < MAX_POINTS - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometry.setIndex(indices);
    geometry.setDrawRange(0, 0);
    const material = new THREE.MeshBasicMaterial({
      color: '#12d6a4',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    return new THREE.Mesh(geometry, material);
  }, [positions]);

  useFrame(() => {
    const sim = host.sim;
    if (!sim) return;
    const trail = sim.trail;
    const count = Math.min(trail.length, MAX_POINTS);
    if (count < 2) {
      mesh.visible = false;
      return;
    }
    const start = trail.length - count;
    for (let i = 0; i < count; i++) {
      const p = trail[start + i]!;
      const prev = trail[start + Math.max(0, i - 1)]!;
      const next = trail[start + Math.min(count - 1, i + 1)]!;
      const dx = next[0] - prev[0];
      const dz = next[2] - prev[2];
      const len = Math.hypot(dx, dz) || 1;
      const nx = (dz / len) * HALF_WIDTH;
      const nz = (-dx / len) * HALF_WIDTH;
      const o = i * 6;
      positions[o] = p[0] + nx;
      positions[o + 1] = Y;
      positions[o + 2] = p[2] + nz;
      positions[o + 3] = p[0] - nx;
      positions[o + 4] = Y;
      positions[o + 5] = p[2] - nz;
    }
    const attribute = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    attribute.needsUpdate = true;
    mesh.geometry.setDrawRange(0, (count - 1) * 6);
    mesh.visible = true;
  });

  return <primitive object={mesh} />;
}
