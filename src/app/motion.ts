/**
 * Motion constants shared by the program runner (real physics) and the route preview (kinematics).
 * They live in one place so the preview cannot silently drift away from what the car really does.
 * The values are measured from the simulation (see tests/sim/semantics.test.ts).
 */

/** Lateral acceleration the car aims for in curves, m/s². */
export const CURVE_LAT_ACCEL = 7.5;
/** Speed used by "Drive Forward" when no cruise speed has been set, m/s. */
export const DEFAULT_DRIVE_SPEED = 6;
/** Speed the car holds while turning, m/s. */
export const TURN_SPEED = 2.6;
/** Radius the car traces on full steering lock at TURN_SPEED, m (measured). */
export const TURN_RADIUS = 6.4;
/** Reverse speed for "Drive Backward", m/s. */
export const REVERSE_SPEED = 2.5;
/** Longitudinal acceleration at full throttle, m/s² (measured; maps Set Acceleration). */
export const FULL_THROTTLE_ACCEL = 18;
/** Braking deceleration with the brakes fully applied, m/s² (measured). */
export const BRAKE_DECEL = 12;
