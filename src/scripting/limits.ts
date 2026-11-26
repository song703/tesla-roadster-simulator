/** Hard limits for student programs. Everything here is enforced; nothing runs unbounded. */
export interface Limits {
  /** Characters in the source. */
  maxSourceChars: number;
  /** Tokens produced by the lexer. */
  maxTokens: number;
  /** Statements + expressions in the syntax tree. */
  maxNodes: number;
  /** Nested blocks (Repeat / If). */
  maxDepth: number;
  /** Iterations of a single Repeat. */
  maxRepeat: number;
  /** Total loop iterations over the whole run. */
  maxTotalIterations: number;
  /** Tasks handed to the simulator. */
  maxSteps: number;
  /** Simulated seconds a single run may consume. */
  maxSimSeconds: number;
  /** Wall-clock seconds before the runner aborts (watchdog). */
  maxWallSeconds: number;  /** Distance a program may drive, m. */
  maxDistance: number;
}

export const LIMITS: Limits = {
  maxSourceChars: 20_000,
  maxTokens: 5_000,
  maxNodes: 5_000,
  maxDepth: 6,
  maxRepeat: 200,
  maxTotalIterations: 5_000,
  maxSteps: 50_000,
  maxSimSeconds: 300,
  maxWallSeconds: 180,
  maxDistance: 20_000,
};
