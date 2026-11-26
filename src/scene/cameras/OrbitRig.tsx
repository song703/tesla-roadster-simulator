/**
 * Orbit camera for the teaching scene. The target drifts with the car so the lesson always
 * stays framed, while the student can rotate / tilt / zoom with the mouse or the view buttons.
 */
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { viewCtl } from './viewCtl';

const MIN_DISTANCE = 6;
const MAX_DISTANCE = 220;
const HOME = new THREE.Vector3(-18, 11, -19);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function OrbitRig({ carRef }: { carRef: React.RefObject<THREE.Group | null> }) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const prevCar = useRef(new THREE.Vector3());
  const drift = useRef(new THREE.Vector3());
  const ready = useRef(false);

  const place = useCallback(
    (target: THREE.Vector3) => {
      camera.position.copy(target).add(HOME);
      camera.lookAt(target);
      controls.current?.target.copy(target);
      controls.current?.update();
      prevCar.current.copy(target);
    },
    [camera],
  );

  useEffect(() => {
    const car = carRef.current?.position;
    place(car ? car.clone() : new THREE.Vector3());
    ready.current = true;
  }, [place, carRef]);

  useEffect(
    () =>
      viewCtl.subscribe((command) => {
        const ctl = controls.current;
        const car = carRef.current?.position;
        if (command.kind === 'reset') {
          place(car ? car.clone() : new THREE.Vector3());
          return;
        }
        const target = (car ?? ctl?.target ?? new THREE.Vector3()).clone();
        const offset = camera.position.clone().sub(ctl?.target ?? target);
        if (command.kind === 'zoom') {
          offset.multiplyScalar(command.dir < 0 ? 0.82 : 1.22);
          offset.setLength(clamp(offset.length(), MIN_DISTANCE, MAX_DISTANCE));
        } else {
          const sph = new THREE.Spherical().setFromVector3(offset);
          if (command.kind === 'rotate') sph.theta += command.dir * (Math.PI / 12);
          else sph.phi = clamp(sph.phi - command.dir * 0.11, 0.14, Math.PI / 2 - 0.03);
          offset.setFromSpherical(sph);
        }
        camera.position.copy(target).add(offset);
        camera.lookAt(target);
        ctl?.target.copy(target);
        ctl?.update();
      }),
    [place, camera, carRef],
  );

  useFrame((_, rawDt) => {
    const ctl = controls.current;
    const car = carRef.current;
    if (!ctl || !car || !ready.current) return;
    // Smoothly follow the car; moving target + camera together keeps the student's angle.
    const dt = Math.min(rawDt, 0.05);
    drift.current.copy(car.position).sub(prevCar.current).multiplyScalar(1 - Math.exp(-6 * dt));
    ctl.target.add(drift.current);
    camera.position.add(drift.current);
    prevCar.current.add(drift.current);
    ctl.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      enablePan={false}
      minDistance={MIN_DISTANCE}
      maxDistance={MAX_DISTANCE}
      maxPolarAngle={Math.PI / 2 - 0.02}
    />
  );
}
