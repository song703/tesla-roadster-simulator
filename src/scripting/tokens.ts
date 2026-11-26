/** Tokens for the classroom language (one command per phrase, no punctuation ceremony). */
export type TokenType = 'number' | 'ident' | 'punct' | 'eof';

export interface Token {
  type: TokenType;
  /** Lower-cased for identifiers; the raw symbol for punctuation. */
  value: string;
  /** Original text, for error messages. */
  text: string;
  line: number;
  col: number;
}

/** A student-facing error with a source position. */
export class ScriptError extends Error {
  readonly line: number;
  readonly col: number;

  constructor(message: string, line = 1, col = 1) {
    super(message);
    this.name = 'ScriptError';
    this.line = line;
    this.col = col;
  }
}
