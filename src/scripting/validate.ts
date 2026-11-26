/**
 * Static checks that catch the common classroom mistakes before anything moves:
 * missing Start / Stop, unknown variable names, and literal Repeat counts that are too large.
 */
import type { Expr, Program, Stmt } from './ast';
import { walk } from './ast';
import { LIMITS, type Limits } from './limits';

export interface Issue {
  line: number;
  col: number;
  message: string;
  severity: 'error' | 'warning';
}

/** Which site the program will run on — some blocks only make sense on one of them. */
export type Site = 'circuit' | 'jump';

/** Values the simulator exposes to student programs (read-only). */
export const BUILTINS = [
  'speed',
  'accel',
  'distance',
  'time',
  'progress',
  'lap',
  'lateral',
  'ontrack',
  'heading',
] as const;

function eachExpr(stmt: Stmt, visit: (e: Expr) => void): void {
  switch (stmt.kind) {
    case 'accelerate':
    case 'brake':
    case 'setAcceleration':
    case 'setMaxSpeed':
      visit(stmt.value);
      break;
    case 'wait':
      visit(stmt.seconds);
      break;
    case 'turn':
      visit(stmt.angle);
      break;
    case 'drive':
      visit(stmt.distance);
      break;
    case 'repeat':
      visit(stmt.count);
      break;
    case 'set':
      visit(stmt.value);
      break;
    case 'if':
      visit(stmt.cond);
      break;
    default:
      break;
  }
}

function eachIdent(expr: Expr, visit: (e: Extract<Expr, { kind: 'var' }>) => void): void {
  if (expr.kind === 'var') visit(expr);
  else if (expr.kind === 'unary') eachIdent(expr.expr, visit);
  else if (expr.kind === 'binary') {
    eachIdent(expr.left, visit);
    eachIdent(expr.right, visit);
  }
}

export function validate(program: Program, limits: Limits = LIMITS, site?: Site): Issue[] {
  const issues: Issue[] = [];

  if (program.statements.length === 0) {
    issues.push({ line: 1, col: 1, message: 'The program is empty. Start with "Start".', severity: 'error' });
    return issues;
  }

  const first = program.statements[0]!;
  if (first.kind !== 'start') {
    issues.push({
      line: first.line,
      col: first.col,
      message: 'Every program must begin with "Start".',
      severity: 'error',
    });
  }

  const last = program.statements[program.statements.length - 1]!;
  if (last.kind !== 'stop') {
    issues.push({
      line: last.line,
      col: last.col,
      message: 'Every program must finish with "Stop".',
      severity: 'error',
    });
  }

  const declared = new Set<string>();
  walk(program.statements, (s) => {
    if (s.kind === 'set') declared.add(s.name);
  });

  const known = new Set<string>([...BUILTINS, ...declared]);

  walk(program.statements, (s) => {
    eachExpr(s, (expr) => {
      eachIdent(expr, (v) => {
        if (!known.has(v.name)) {
          issues.push({
            line: v.line,
            col: v.col,
            message: `Unknown variable "${v.name}". Use Set ${v.name} to ... first.`,
            severity: 'error',
          });
        }
      });
    });

    if (s.kind === 'repeat' && s.count.kind === 'num') {
      const n = s.count.value;
      if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) {
        issues.push({
          line: s.line,
          col: s.col,
          message: 'Repeat needs a whole number of times (0 or more).',
          severity: 'error',
        });
      } else if (n > limits.maxRepeat) {
        issues.push({
          line: s.line,
          col: s.col,
          message: `Repeat is limited to ${limits.maxRepeat} times.`,
          severity: 'error',
        });
      }
    }

    if (s.kind === 'wait' && s.seconds.kind === 'num' && s.seconds.value < 0) {
      issues.push({
        line: s.line,
        col: s.col,
        message: 'Wait needs a positive number of seconds.',
        severity: 'error',
      });
    }

    if (site === 'circuit' && s.kind === 'launch') {
      issues.push({
        line: s.line,
        col: s.col,
        message: '“Launch” only works on the Curl ramp — switch the site first.',
        severity: 'error',
      });
    }

    if (site === 'jump' && s.kind === 'followTrack') {
      issues.push({
        line: s.line,
        col: s.col,
        message: '“Follow Track” needs the circuit — switch the site first.',
        severity: 'error',
      });
    }
  });

  return issues;
}
