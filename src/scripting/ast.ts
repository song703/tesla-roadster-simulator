/** Syntax tree for the classroom language. Statements are commands; expressions compute numbers. */
export type BinaryOp = '+' | '-' | '*' | '/' | '>' | '<' | '>=' | '<=' | '==' | '!=';

export type Expr =
  | { kind: 'num'; value: number; line: number; col: number }
  | { kind: 'bool'; value: boolean; line: number; col: number }
  | { kind: 'var'; name: string; line: number; col: number }
  | { kind: 'unary'; op: '-'; expr: Expr; line: number; col: number }
  | { kind: 'binary'; op: BinaryOp; left: Expr; right: Expr; line: number; col: number };

export type CompareOp = '>' | '<' | '>=' | '<=' | '==' | '!=';

export type Stmt =
  | { kind: 'start'; line: number; col: number }
  | { kind: 'stop'; line: number; col: number }
  | { kind: 'accelerate'; value: Expr; line: number; col: number }
  | { kind: 'brake'; value: Expr; line: number; col: number }
  | { kind: 'turn'; dir: 'left' | 'right'; angle: Expr; line: number; col: number }
  | { kind: 'drive'; dir: 'forward' | 'backward'; distance: Expr; line: number; col: number }
  | { kind: 'followTrack'; line: number; col: number }
  | { kind: 'launch'; line: number; col: number }
  | { kind: 'wait'; seconds: Expr; line: number; col: number }
  | { kind: 'repeat'; count: Expr; body: Stmt[]; line: number; col: number }
  | { kind: 'set'; name: string; value: Expr; line: number; col: number }
  | { kind: 'setAcceleration'; value: Expr; line: number; col: number }
  | { kind: 'setMaxSpeed'; value: Expr; line: number; col: number }
  | { kind: 'record'; line: number; col: number }
  | {
      kind: 'if';
      cond: Expr;
      then: Stmt[];
      otherwise: Stmt[] | null;
      line: number;
      col: number;
    };

export interface Program {
  statements: Stmt[];
  /** Total AST nodes, used against the limits. */
  nodes: number;
}

/** Walk every statement (including nested blocks). */
export function walk(statements: Stmt[], visit: (s: Stmt) => void): void {
  for (const s of statements) {
    visit(s);
    if (s.kind === 'repeat') walk(s.body, visit);
    else if (s.kind === 'if') {
      walk(s.then, visit);
      if (s.otherwise) walk(s.otherwise, visit);
    }
  }
}

