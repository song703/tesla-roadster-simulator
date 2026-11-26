/**
 * The interpreter. It is a generator: each `next()` hands the simulator one task and returns,
 * so a program never blocks the frame and the runner can stop it at any point. No `eval`, no
 * `Function`, no dynamic property access — only the commands parsed above.
 */
import type { Expr, Program, Stmt } from './ast';
import { LIMITS, type Limits } from './limits';
import { ScriptError } from './tokens';

export type Task =
  | { kind: 'accelerate'; value: number }
  | { kind: 'brake'; value: number }
  | { kind: 'turn'; dir: 'left' | 'right'; degrees: number }
  | { kind: 'drive'; dir: 'forward' | 'backward'; distance: number }
  | { kind: 'followTrack' }
  | { kind: 'launch' }
  | { kind: 'wait'; seconds: number }
  | { kind: 'setAcceleration'; value: number }
  | { kind: 'setMaxSpeed'; value: number }
  | { kind: 'record' }
  | { kind: 'stop' };

export type StateReader = () => Record<string, number | boolean>;

export interface InterpreterOptions {
  readState: StateReader;
  limits?: Limits;
}

const truthy = (v: number | boolean): boolean => (typeof v === 'boolean' ? v : v !== 0);

export class Interpreter {
  private readonly gen: Generator<Task, void, void>;
  private readonly limits: Limits;
  private readonly vars = new Map<string, number | boolean>();
  private stopped = false;
  private done = false;
  private stepCount = 0;
  private iterations = 0;

  constructor(program: Program, private readonly options: InterpreterOptions) {
    this.limits = options.limits ?? LIMITS;
    this.gen = this.exec(program.statements);
  }

  get steps(): number {
    return this.stepCount;
  }

  get finished(): boolean {
    return this.done;
  }

  /** Next task to execute, or null when the program is over. */
  next(): Task | null {
    if (this.done) return null;
    const result = this.gen.next();
    if (result.done) {
      this.done = true;
      return null;
    }
    if (++this.stepCount > this.limits.maxSteps) {
      throw new ScriptError(`Program is too long: more than ${this.limits.maxSteps} steps.`);
    }
    return result.value;
  }

  private *exec(statements: Stmt[]): Generator<Task, void, void> {
    for (const s of statements) {
      if (this.stopped) return;
      switch (s.kind) {
        case 'start':
          break;
        case 'stop':
          this.stopped = true;
          yield { kind: 'stop' };
          return;
        case 'accelerate':
          yield { kind: 'accelerate', value: this.num(s.value, 'Accelerate') };
          break;
        case 'brake':
          yield { kind: 'brake', value: this.num(s.value, 'Brake') };
          break;
        case 'turn':
          yield { kind: 'turn', dir: s.dir, degrees: this.num(s.angle, 'Turn') };
          break;
        case 'drive':
          yield {
            kind: 'drive',
            dir: s.dir,
            distance: this.num(s.distance, 'Drive'),
          };
          break;
        case 'followTrack':
          yield { kind: 'followTrack' };
          break;
        case 'launch':
          yield { kind: 'launch' };
          break;
        case 'wait':
          yield { kind: 'wait', seconds: this.num(s.seconds, 'Wait') };
          break;
        case 'setAcceleration':
          yield { kind: 'setAcceleration', value: this.num(s.value, 'Set Acceleration') };
          break;
        case 'setMaxSpeed':
          yield { kind: 'setMaxSpeed', value: this.num(s.value, 'Set Max Speed') };
          break;
        case 'record':
          yield { kind: 'record' };
          break;
        case 'set':
          this.vars.set(s.name, this.value(s.value));
          break;
        case 'repeat': {
          const raw = this.num(s.count, 'Repeat');
          if (!Number.isFinite(raw) || raw < 0) {
            throw new ScriptError('Repeat needs a number of times (0 or more).', s.line, s.col);
          }
          const times = Math.floor(raw);
          if (times > this.limits.maxRepeat) {
            throw new ScriptError(
              `Repeat is limited to ${this.limits.maxRepeat} times.`,
              s.line,
              s.col,
            );
          }
          for (let i = 0; i < times; i++) {
            if (this.stopped) return;
            if (++this.iterations > this.limits.maxTotalIterations) {
              throw new ScriptError(
                `Too many loop iterations (limit ${this.limits.maxTotalIterations}).`,
                s.line,
                s.col,
              );
            }
            yield* this.exec(s.body);
          }
          break;
        }
        case 'if': {
          const cond = this.value(s.cond);
          if (truthy(cond)) {
            yield* this.exec(s.then);
          } else if (s.otherwise) {
            yield* this.exec(s.otherwise);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  private value(expr: Expr): number | boolean {
    switch (expr.kind) {
      case 'num':
        return expr.value;
      case 'bool':
        return expr.value;
      case 'var': {
        const name = expr.name;
        if (this.vars.has(name)) return this.vars.get(name)!;
        const state = this.options.readState();
        if (Object.prototype.hasOwnProperty.call(state, name)) return state[name]!;
        throw new ScriptError(`Unknown variable "${name}".`, expr.line, expr.col);
      }
      case 'unary':
        return -this.num(expr.expr, 'minus');
      case 'binary': {
        const a = this.value(expr.left);
        const b = this.value(expr.right);
        switch (expr.op) {
          case '+':
            return this.asNumber(a, expr) + this.asNumber(b, expr);
          case '-':
            return this.asNumber(a, expr) - this.asNumber(b, expr);
          case '*':
            return this.asNumber(a, expr) * this.asNumber(b, expr);
          case '/': {
            const d = this.asNumber(b, expr);
            if (d === 0) throw new ScriptError('Cannot divide by zero.', expr.line, expr.col);
            return this.asNumber(a, expr) / d;
          }
          case '>':
            return this.asNumber(a, expr) > this.asNumber(b, expr);
          case '<':
            return this.asNumber(a, expr) < this.asNumber(b, expr);
          case '>=':
            return this.asNumber(a, expr) >= this.asNumber(b, expr);
          case '<=':
            return this.asNumber(a, expr) <= this.asNumber(b, expr);
          case '==':
            return a === b;
          case '!=':
            return a !== b;
        }
      }
    }
  }

  private asNumber(v: number | boolean, expr: Expr): number {
    if (typeof v !== 'number') {
      throw new ScriptError('That value is true/false, but a number is needed here.', expr.line, expr.col);
    }
    return v;
  }

  private num(expr: Expr, what: string): number {
    const v = this.value(expr);
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new ScriptError(`${what} needs a number.`, expr.line, expr.col);
    }
    return v;
  }
}
