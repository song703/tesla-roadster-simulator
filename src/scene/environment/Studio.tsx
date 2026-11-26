/**
 * Bright "studio" environment for the classroom scene: light floor, a readable survey grid and
 * world axes, so the car, the track and the numbers on the right all share one frame of reference.
 */
import { Grid } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';

export const STUDIO_BG = '#eef1f5';
export const STUDIO_FLOOR = '#e2e6ec';

const AXIS = {
  x: '#d64545',
  y: '#2f9e57',
  z: '#2f6fdd',
};

function AxisLine({ dir, color }: { dir: 'x' | 'y' | 'z'; color: string }) {
  const geometry = useMemo(() => {
    const len = dir === 'y' ? 8 : 70;
    const end =
      dir === 'x' ? [len, 0, 0] : dir === 'y' ? [0, len, 0] : [0, 0, len];
    return new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(end[0]!, end[1]! + 0.02, end[2]!),
    ]);
  }, [dir]);
  const material = useMemo(
    () => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }),
    [color],
  );
  return <primitive object={new THREE.Line(geometry, material)} />;
}

export function StudioFloor() {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={0} receiveShadow>
        <circleGeometry args={[430, 96]} />
        <meshStandardMaterial color={STUDIO_FLOOR} roughness={0.97} metalness={0} />
      </mesh>
      <Grid
        args={[600, 600]}
        position={[0, 0.006, 0]}
        cellSize={5}
        cellThickness={0.6}
        cellColor="#c6ccd6"
        sectionSize={25}
        sectionThickness={1.1}
        sectionColor="#a7b0bd"
        fadeDistance={320}
        fadeStrength={1}
        followCamera={false}
        infiniteGrid={false}
      />
      <AxisLine dir="x" color={AXIS.x} />
      <AxisLine dir="y" color={AXIS.y} />
      <AxisLine dir="z" color={AXIS.z} />
    </>
  );
}
