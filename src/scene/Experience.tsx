/**
 * The 3D lesson scene (code-split from the shell). Two sites share one Canvas:
 *  - the flat teaching circuit (bright studio, orbit camera, driven-path overlay)
 *  - the signature curl ramp (night test site, suction climb, mid-air roll, landing)
 */
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { host } from '../app/host';
import { RAMP } from '../sim/track';
import { useApp, type Quality } from '../state/store';
import { CameraRig } from './cameras/CameraRig';
import { OrbitRig } from './cameras/OrbitRig';
import { Car } from './car/Car';
import { ExhaustParticles } from './effects/Plumes';
import {
  Drones,
  Ground,
  LightPanels,
  NIGHT,
  NightSky,
  RunwayLamps,
  Searchlights,
  SiteWall,
} from './environment/Night';
import { StudioFloor } from './environment/Studio';
import { Ramp } from './environment/Ramp';
import { showFatal } from '../ui/fatal';
import { Track } from './track/Track';
import { RoutePreview } from './track/RoutePreview';
import { Trail } from './track/Trail';

const getSim = () => host.sim;

const PRESETS: Record<Quality, { dpr: number; shadows: number; particles: number }> = {
  low: { dpr: 1, shadows: 0, particles: 500 },
  medium: { dpr: 1.5, shadows: 1024, particles: 1000 },
  high: { dpr: 2, shadows: 2048, particles: 1600 },
};

function SimDriver() {
  useFrame((_, dt) => host.frame(dt), -2);
  return null;
}

/** Overhead key light that follows the car, so its shadow stays crisp wherever it is. */
function KeyLight({
  carRef,
  shadowSize,
  color,
  intensity,
}: {
  carRef: React.RefObject<THREE.Group | null>;
  shadowSize: number;
  color: string;
  intensity: number;
}) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const dir = useMemo(() => new THREE.Vector3(0.4, 1, -0.35).normalize(), []);
  useFrame(() => {
    const car = carRef.current;
    if (!car || !light.current) return;
    target.position.copy(car.position);
    light.current.position.copy(car.position).addScaledVector(dir, 55);
    target.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        color={color}
        intensity={intensity}
        castShadow={shadowSize > 0}
        shadow-mapSize-width={shadowSize || 512}
        shadow-mapSize-height={shadowSize || 512}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
    </>
  );
}

/** Floodlight washing the face of the curl. */
function RampFlood() {
  const light = useRef<THREE.SpotLight>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(RAMP.x, RAMP.radius, RAMP.z0 + RAMP.radius * 0.6);
    return o;
  }, []);
  useEffect(() => {
    if (light.current) light.current.target = target;
  }, [target]);
  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={light}
        position={[RAMP.x, 2, RAMP.z0 - 26]}
        angle={0.42}
        penumbra={0.7}
        intensity={2.4}
        decay={0}
        distance={0}
        color="#f2f5ff"
      />
    </>
  );
}

function RendererSettings() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }, [gl]);
  return null;
}

function FirstFrame() {
  const n = useRef(0);
  useFrame(() => {
    if (++n.current === 2) window.dispatchEvent(new Event('trs:first-frame'));
  });
  return null;
}

/** If the GPU drops its context (driver reset), say so instead of showing a dead canvas. */
function ContextWatch() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (e: Event) => {
      e.preventDefault();
      showFatal(
        'The browser lost its 3D graphics context (usually the GPU driver resetting).\nReload the page to continue.',
      );
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [gl]);
  return null;
}

export default function Experience() {
  const carRef = useRef<THREE.Group>(null);
  const quality = useApp((s) => s.quality);
  const previewPath = useApp((s) => s.previewPath);
  const track = useApp((s) => s.track);
  const site = useApp((s) => s.site);
  const reducedMotion = useApp((s) => s.reducedMotion);
  const set = useApp((s) => s.set);
  const preset = PRESETS[quality];
  const jump = site === 'jump';
  const dpr = Math.min(
    preset.dpr,
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  );

  return (
    <Canvas
      className="scene"
      shadows={preset.shadows > 0 ? 'percentage' : false}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
      camera={
        jump
          ? { fov: 50, near: 0.1, far: 3000, position: [-2, 1, -40] }
          : { fov: 45, near: 0.1, far: 2000, position: [-16, 10, -17] }
      }
      aria-label={
        jump ? 'The Roadster climbing the curl ramp' : 'Tesla Roadster on the teaching circuit'
      }
      role="img"
    >
      <RendererSettings />
      <ContextWatch />
      <PerformanceMonitor
        onDecline={() => {
          const q = useApp.getState().quality;
          set({ quality: q === 'high' ? 'medium' : 'low' });
        }}
      />
      {jump ? (
        <>
          <color attach="background" args={[NIGHT]} />
          <fogExp2 attach="fog" args={[NIGHT, 0.0042]} />
          <hemisphereLight args={['#2a3446', '#000000', 0.35]} />
          <KeyLight carRef={carRef} shadowSize={preset.shadows} color="#e6ecff" intensity={1.6} />
          <RampFlood />
        </>
      ) : (
        <>
          <color attach="background" args={['#eef1f5']} />
          <fog attach="fog" args={['#eef1f5', 260, 640]} />
          <hemisphereLight args={['#ffffff', '#c9d2de', 1.1]} />
          <ambientLight intensity={0.35} />
          <KeyLight carRef={carRef} shadowSize={preset.shadows} color="#ffffff" intensity={2.1} />
        </>
      )}

      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer
            form="rect"
            intensity={2.4}
            color="#ffffff"
            position={[0, 14, 0]}
            rotation-x={Math.PI / 2}
            scale={[40, 10, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.1}
            color="#e8f0ff"
            position={[-18, 6, -10]}
            scale={[4, 22, 1]}
            target={[0, 1, 0]}
          />
          <Lightformer
            form="rect"
            intensity={0.8}
            color="#ff6040"
            position={[18, 4, 10]}
            scale={[6, 14, 1]}
            target={[0, 1, 0]}
          />
        </Environment>
      </Suspense>

      <SimDriver />

      {jump ? (
        <>
          <NightSky />
          <Ground />
          <RunwayLamps />
          <SiteWall />
          <LightPanels />
          <Searchlights reducedMotion={reducedMotion} />
          <Drones reducedMotion={reducedMotion} />
          <Ramp />
          <Car carRef={carRef} />
          <ExhaustParticles
            sim={getSim}
            trim="rocket"
            maxParticles={preset.particles}
            carGroup={carRef}
          />
          <CameraRig carRef={carRef} />
        </>
      ) : (
        <>
          <StudioFloor />
          <Track layout={track} />
          {previewPath && <RoutePreview layout={track} />}
          <Trail />
          <Car carRef={carRef} />
          <OrbitRig carRef={carRef} />
        </>
      )}

      <FirstFrame />
    </Canvas>
  );
}
