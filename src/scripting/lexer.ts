/**
 * Hand-written lexer. No eval, no regex-driven code generation: a small state machine that
 * turns text into tokens, preserving line/column for friendly error messages.
 */
import { LIMITS } from './limits';
import { ScriptError, type Token } from './tokens';

const PUNCT = new Set(['(', ')', '{', '}', '+', '-', '*', '/', '>', '<', '=']);
const TWO_CHAR = new Set(['>=', '<=', '==', '!=']);

export function lex(source: string, maxTokens = LIMITS.maxTokens): Token[] {
  if (source.length > LIMITS.maxSourceChars) {
    throw new ScriptError(
      `Program is too long (${source.length} characters, limit ${LIMITS.maxSourceChars}).`,
    );
  }

  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const push = (type: Token['type'], value: string, text: string, atLine: number, atCol: number) => {
    if (tokens.length >= maxTokens) {
      throw new ScriptError(`Program has too many tokens (limit ${maxTokens}).`, atLine, atCol);
    }
    tokens.push({ type, value, text, line: atLine, col: atCol });
  };

  const advance = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (source[i] === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < source.length) {
    const c = source[i]!;

    if (c === '\n' || c === '\r' || c === ' ' || c === '\t') {
      advance();
      continue;
    }

    // Comments: # ... and // ...
    if (c === '#' || (c === '/' && source[i + 1] === '/')) {
      while (i < source.length && source[i] !== '\n') advance();
      continue;
    }

    const startLine = line;
    const startCol = col;

    // Numbers: 12, 3.5, .5
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      let text = '';
      while (i < source.length && /[0-9.]/.test(source[i]!)) {
        text += source[i];
        advance();
      }
      if ((text.match(/\./g) ?? []).length > 1) {
        throw new ScriptError(`"${text}" is not a valid number.`, startLine, startCol);
      }
      push('number', text, text, startLine, startCol);
      continue;
    }

    // Identifiers / keywords (letters, digits, underscore)
    if (/[A-Za-z_]/.test(c)) {
      let text = '';
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i]!)) {
        text += source[i];
        advance();
      }
      push('ident', text.toLowerCase(), text, startLine, startCol);
      continue;
    }

    const two = source.slice(i, i + 2);
    if (TWO_CHAR.has(two)) {
      push('punct', two, two, startLine, startCol);
      advance(2);
      continue;
    }

    if (c === '!') {
      throw new ScriptError('Use "!=" for "not equal".', startLine, startCol);
    }

    if (PUNCT.has(c)) {
      push('punct', c, c, startLine, startCol);
      advance();
      continue;
    }

    throw new ScriptError(`Unexpected character "${c}".`, startLine, startCol);
  }

  tokens.push({ type: 'eof', value: '<end>', text: '', line, col });
  return tokens;
}
