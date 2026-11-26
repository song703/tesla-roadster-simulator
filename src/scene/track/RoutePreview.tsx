/**
 * The blue dashed line under the car: a kinematic dry run of the program in the editor, so a
 * student can see the route before pressing Run. It mirrors the runner's semantics exactly
 * (see app/preview.ts) instead of drawing the centreline.
 */
import { useDeferredValue, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { previewRoute } from '../../app/preview';
import { parse } from '../../scripting/parser';
import { validate } from '../../scripting/validate';
import type { TrackLayout } from '../../sim/circuit';
import { useApp } from '../../state/store';

const Y = 0.026;
const COLOUR = '#0a7ad1';

export function RoutePreview({ layout }: { layout: TrackLayout }) {
  const program = useApp((s) => s.program);
  const deferred = useDeferredValue(program);

  const result = useMemo(() => {
    try {
      const ast = parse(deferred);
      if (validate(ast, undefined, 'circuit').length > 0) return null;
      return previewRoute(ast, layout);
    } catch {
      return null;
    }
  }, [deferred, layout]);

  const line = useMemo(() => {
    if (!result || result.points.length < 2) return null;
    const geometry = new THREE.BufferGeometry().setFromPoints(
      result.points.map(([x, z]) => new THREE.Vector3(x, Y, z)),
    );
    const material = new THREE.LineDashedMaterial({
      color: COLOUR,
      dashSize: 1.8,
      gapSize: 1.1,
      transparent: true,
      opacity: 0.95,
    });
    const object = new THREE.Line(geometry, material);
    object.computeLineDistances();
    return object;
  }, [result]);

  useEffect(
    () => () => {
      line?.geometry.dispose();
      line?.material.dispose();
    },
    [line],
  );

  const end = result && result.points.length > 1 ? result.points[result.points.length - 1] : null;

  return (
    <>
      {line && <primitive object={line} />}
      {end && (
        <mesh position={[end[0], Y + 0.012, end[1]]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.65, 1.0, 28]} />
          <meshBasicMaterial color={COLOUR} transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  );
}
