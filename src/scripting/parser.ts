/**
 * Recursive-descent parser for the classroom language. Commands are keyword phrases, so newlines
 * are optional; block structure uses braces. Every error carries a line/column.
 */
import type { BinaryOp, Expr, Program, Stmt } from './ast';
import { LIMITS } from './limits';
import { lex } from './lexer';
import { ScriptError, type Token } from './tokens';

const COMPARE: BinaryOp[] = ['>', '<', '>=', '<=', '==', '!='];

class Parser {
  private pos = 0;
  private nodes = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly maxNodes = LIMITS.maxNodes,
    private readonly maxDepth = LIMITS.maxDepth,
  ) {}

  private get current(): Token {
    return this.tokens[this.pos] ?? this.tokens[this.tokens.length - 1]!;
  }

  private atEnd(): boolean {
    return this.current.type === 'eof';
  }

  private advance(): Token {
    const t = this.current;
    if (!this.atEnd()) this.pos++;
    return t;
  }

  private count(): void {
    if (++this.nodes > this.maxNodes) {
      throw new ScriptError(
        `Program is too complex (more than ${this.maxNodes} parts).`,
        this.current.line,
        this.current.col,
      );
    }
  }

  private isIdent(value?: string): boolean {
    const t = this.current;
    return t.type === 'ident' && (value === undefined || t.value === value);
  }

  private isPunct(value: string): boolean {
    return this.current.type === 'punct' && this.current.value === value;
  }

  private expectIdent(value?: string, what = 'a command'): Token {
    if (this.current.type !== 'ident' || (value !== undefined && this.current.value !== value)) {
      const found = this.current.type === 'eof' ? 'end of program' : `"${this.current.text}"`;
      throw new ScriptError(
        `Expected ${value ? `"${value}"` : what}, found ${found}.`,
        this.current.line,
        this.current.col,
      );
    }
    return this.advance();
  }

  private expectPunct(value: string): Token {
    if (!this.isPunct(value)) {
      const found = this.current.type === 'eof' ? 'end of program' : `"${this.current.text}"`;
      throw new ScriptError(`Expected "${value}", found ${found}.`, this.current.line, this.current.col);
    }
    return this.advance();
  }

  parseProgram(): Program {
    const statements: Stmt[] = [];
    while (!this.atEnd()) statements.push(this.parseStatement(0));
    return { statements, nodes: this.nodes };
  }

  private parseBlock(depth: number): Stmt[] {
    this.expectPunct('{');
    const body: Stmt[] = [];
    while (!this.isPunct('}')) {
      if (this.atEnd()) {
        throw new ScriptError('Missing "}" to close this block.', this.current.line, this.current.col);
      }
      body.push(this.parseStatement(depth + 1));
    }
    this.expectPunct('}');
    if (body.length === 0) {
      throw new ScriptError('This block is empty.', this.current.line, this.current.col);
    }
    return body;
  }

  /** A block, or a single command after `then` / `else`. */
  private parseBranch(depth: number): Stmt[] {
    if (this.isPunct('{')) return this.parseBlock(depth);
    return [this.parseStatement(depth + 1)];
  }

  private parseStatement(depth: number): Stmt {
    if (depth > this.maxDepth) {
      throw new ScriptError(
        `Too many nested blocks (limit ${this.maxDepth}).`,
        this.current.line,
        this.current.col,
      );
    }
    const t = this.current;
    if (t.type !== 'ident') {
      throw new ScriptError(`Commands start with a word, found "${t.text || t.value}".`, t.line, t.col);
    }
    const line = t.line;
    const col = t.col;
    switch (t.value) {
      case 'start':
        this.advance();
        this.count();
        return { kind: 'start', line, col };
      case 'stop':
        this.advance();
        this.count();
        return { kind: 'stop', line, col };
      case 'accelerate':
        this.advance();
        return { kind: 'accelerate', value: this.parseValue(), line, col };
      case 'brake':
        this.advance();
        return { kind: 'brake', value: this.parseValue(), line, col };
      case 'turn': {
        this.advance();
        const dirTok = this.current;
        if (!(this.isIdent('left') || this.isIdent('right'))) {
          throw new ScriptError('Use "Turn Left <angle>" or "Turn Right <angle>".', line, col);
        }
        const dir = this.advance().value as 'left' | 'right';
        return { kind: 'turn', dir, angle: this.parseValue(), line, col: dirTok.col };
      }
      case 'drive': {
        this.advance();
        if (!(this.isIdent('forward') || this.isIdent('backward'))) {
          throw new ScriptError('Use "Drive Forward <metres>" or "Drive Backward <metres>".', line, col);
        }
        const dir = this.advance().value as 'forward' | 'backward';
        return { kind: 'drive', dir, distance: this.parseValue(), line, col };
      }
      case 'follow':
        this.advance();
        this.expectIdent('track', '"track" after "Follow"');
        return { kind: 'followTrack', line, col };
      case 'launch':
        this.advance();
        return { kind: 'launch', line, col };
      case 'wait':
        this.advance();
        return { kind: 'wait', seconds: this.parseValue(), line, col };
      case 'repeat': {
        this.advance();
        const count = this.parseValue();
        if (this.isIdent('times')) this.advance();
        const body = this.parseBlock(depth);
        this.count();
        return { kind: 'repeat', count, body, line, col };
      }
      case 'set': {
        this.advance();
        if (this.isIdent('acceleration')) {
          this.advance();
          return { kind: 'setAcceleration', value: this.parseValue(), line, col };
        }
        if (this.isIdent('max')) {
          this.advance();
          this.expectIdent('speed', '"speed" after "Set Max"');
          return { kind: 'setMaxSpeed', value: this.parseValue(), line, col };
        }
        if (this.isIdent('speed')) {
          this.advance();
          this.expectIdent('to', '"to" after "Set Speed"');
          return { kind: 'setMaxSpeed', value: this.parseValue(), line, col };
        }
        const name = this.expectIdent(undefined, 'a variable name');
        this.expectIdent('to', '"to" after the variable name');
        const value = this.parseValue();
        this.count();
        return { kind: 'set', name: name.value, value, line, col };
      }
      case 'if': {
        this.advance();
        const cond = this.parseExpr();
        this.expectIdent('then', '"then" after the condition');
        const then = this.parseBranch(depth);
        let otherwise: Stmt[] | null = null;
        if (this.isIdent('else')) {
          this.advance();
          otherwise = this.parseBranch(depth);
        }
        this.count();
        return { kind: 'if', cond, then, otherwise, line, col };
      }
      case 'record':
        this.advance();
        this.expectIdent('data', '"data" after "Record"');
        return { kind: 'record', line, col };
      default:
        throw new ScriptError(
          `"${t.text}" is not a command. Try Start, Accelerate, Turn, Drive, Wait, Repeat, Set, If or Stop.`,
          line,
          col,
        );
    }
  }

  /** A numeric argument (may contain maths and variables). */
  private parseValue(): Expr {
    return this.parseExpr();
  }

  private parseExpr(): Expr {
    const left = this.parseAdditive();
    if (this.current.type === 'punct' && COMPARE.includes(this.current.value as BinaryOp)) {
      const op = this.advance();
      const right = this.parseAdditive();
      this.count();
      return { kind: 'binary', op: op.value as BinaryOp, left, right, line: op.line, col: op.col };
    }
    return left;
  }

  private parseAdditive(): Expr {
    let left = this.parseMultiplicative();
    while (this.isPunct('+') || this.isPunct('-')) {
      const op = this.advance();
      const right = this.parseMultiplicative();
      this.count();
      left = { kind: 'binary', op: op.value as BinaryOp, left, right, line: op.line, col: op.col };
    }
    return left;
  }

  private parseMultiplicative(): Expr {
    let left = this.parseUnary();
    while (this.isPunct('*') || this.isPunct('/')) {
      const op = this.advance();
      const right = this.parseUnary();
      this.count();
      left = { kind: 'binary', op: op.value as BinaryOp, left, right, line: op.line, col: op.col };
    }
    return left;
  }

  private parseUnary(): Expr {
    if (this.isPunct('-')) {
      const op = this.advance();
      const expr = this.parseUnary();
      this.count();
      return { kind: 'unary', op: '-', expr, line: op.line, col: op.col };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Expr {
    const t = this.current;
    if (t.type === 'number') {
      this.advance();
      this.count();
      return { kind: 'num', value: Number(t.text), line: t.line, col: t.col };
    }
    if (this.isPunct('(')) {
      this.advance();
      const inner = this.parseExpr();
      this.expectPunct(')');
      return inner;
    }
    if (t.type === 'ident') {
      this.advance();
      this.count();
      if (t.value === 'true' || t.value === 'false') {
        return { kind: 'bool', value: t.value === 'true', line: t.line, col: t.col };
      }
      return { kind: 'var', name: t.value, line: t.line, col: t.col };
    }
    const found = t.type === 'eof' ? 'end of program' : `"${t.text || t.value}"`;
    throw new ScriptError(`Expected a number or variable, found ${found}.`, t.line, t.col);
  }
}

export function parse(source: string, options: Partial<Pick<typeof LIMITS, 'maxTokens' | 'maxNodes' | 'maxDepth'>> = {}): Program {
  const tokens = lex(source, options.maxTokens ?? LIMITS.maxTokens);
  const parser = new Parser(tokens, options.maxNodes ?? LIMITS.maxNodes, options.maxDepth ?? LIMITS.maxDepth);
  return parser.parseProgram();
}
