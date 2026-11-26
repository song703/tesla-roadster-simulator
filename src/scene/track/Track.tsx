/**
 * The teaching circuit drawn from the same centreline the physics uses
 * (src/sim/circuit.ts), so what students see is exactly what the progress readout measures.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { CIRCUITS, buildCenterline, type TrackLayout } from '../../sim/circuit';

const ROAD_Y = 0.012;
const LINE_Y = 0.02;

function useRoadGeometry(layout: TrackLayout) {
  return useMemo(() => {
    const cl = buildCenterline(CIRCUITS[layout]);
    const n = cl.points.length;
    const half = cl.width / 2;
    const positions = new Float32Array((n + 1) * 6);
    for (let i = 0; i <= n; i++) {
      const j = i % n;
      const p = cl.points[j]!;
      const d = cl.dir[j]!;
      // left = [d.z, 0, -d.x]
      const o = i * 6;
      positions[o] = p[0] + d[2] * half;
      positions[o + 1] = ROAD_Y;
      positions[o + 2] = p[2] - d[0] * half;
      positions[o + 3] = p[0] - d[2] * half;
      positions[o + 4] = ROAD_Y;
      positions[o + 5] = p[2] + d[0] * half;
    }
    const indices: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return { cl, geometry };
  }, [layout]);
}

function EdgeLines({ layout }: { layout: TrackLayout }) {
  const lines = useMemo(() => {
    const cl = buildCenterline(CIRCUITS[layout]);
    const offset = cl.width / 2 - 0.32;
    return [1, -1].map((sign) => {
      const pts = cl.points.map((p, i) => {
        const d = cl.dir[i]!;
        return new THREE.Vector3(p[0] + d[2] * offset * sign, LINE_Y, p[2] - d[0] * offset * sign);
      });
      pts.push(pts[0]!.clone());
      return new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: '#ffffff' }),
      );
    });
  }, [layout]);
  return (
    <>
      {lines.map((line, i) => (
        <primitive key={i} object={line} />
      ))}
    </>
  );
}

function CentreDashes({ layout }: { layout: TrackLayout }) {
  const dashes = useMemo(() => {
    const cl = buildCenterline(CIRCUITS[layout]);
    const pts: THREE.Vector3[] = [];
    const n = cl.points.length;
    for (let i = 0; i < n - 2; i += 5) {
      const a = cl.points[i]!;
      const b = cl.points[i + 2]!;
      pts.push(new THREE.Vector3(a[0], LINE_Y, a[2]), new THREE.Vector3(b[0], LINE_Y, b[2]));
    }
    return new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#f4d35e' }),
    );
  }, [layout]);
  return <primitive object={dashes} />;
}

function checkerTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let x = 0; x < 24; x++) {
      for (let y = 0; y < 3; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#16181d' : '#ffffff';
        ctx.fillRect(x * 8, y * 8, 8, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function StartGate({ layout }: { layout: TrackLayout }) {
  const { texture, strip, posts } = useMemo(() => {
    const cl = buildCenterline(CIRCUITS[layout]);
    const tex = checkerTexture();
    return {
      texture: tex,
      strip: {
        position: new THREE.Vector3(cl.startPos[0], LINE_Y + 0.002, cl.startPos[2]),
        yaw: cl.startYaw,
        width: cl.width,
      },
      posts: [1, -1].map((sign) => {
        const d = cl.dir[0]!;
        const offset = cl.width / 2 + 0.7;
        return new THREE.Vector3(
          cl.startPos[0] + d[2] * offset * sign,
          LINE_Y,
          cl.startPos[2] - d[0] * offset * sign,
        );
      }),
    };
  }, [layout]);

  return (
    <group>
      {/* Group yaw aligns the strip across the track; the mesh itself lies flat. */}
      <group position={strip.position} rotation-y={strip.yaw}>
        <mesh rotation-x={-Math.PI / 2}>
          <planeGeometry args={[strip.width, 1.4]} />
          <meshBasicMaterial map={texture} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {posts.map((p, i) => (
        <mesh key={i} position={[p.x, 1.6, p.z]} castShadow>
          <boxGeometry args={[0.22, 3.2, 0.22]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function DirectionArrows({ layout }: { layout: TrackLayout }) {
  const arrows = useMemo(() => {
    const cl = buildCenterline(CIRCUITS[layout]);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([0, 0, 1.1, -0.42, 0, -0.5, 0.42, 0, -0.5]), 3),
    );
    shape.computeVertexNormals();
    const material = new THREE.MeshBasicMaterial({
      color: '#f2b01e',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const out: THREE.Mesh[] = [];
    for (let k = 0; k < 8; k++) {
      const s = ((k + 0.4) / 8) * cl.length;
      const i = Math.min(cl.points.length - 1, Math.max(0, Math.round(s)));
      const p = cl.points[i]!;
      const d = cl.dir[i]!;
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.set(p[0], LINE_Y + 0.004, p[2]);
      mesh.rotation.y = Math.atan2(d[0], d[2]);
      out.push(mesh);
    }
    return out;
  }, [layout]);

  return (
    <>
      {arrows.map((a, i) => (
        <primitive key={i} object={a} />
      ))}
    </>
  );
}

export function Track({ layout }: { layout: TrackLayout }) {
  const { geometry } = useRoadGeometry(layout);
  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial color="#2c3138" roughness={0.95} metalness={0} />
      </mesh>
      <EdgeLines layout={layout} />
      <CentreDashes layout={layout} />
      <StartGate layout={layout} />
      <DirectionArrows layout={layout} />
    </group>
  );
}
