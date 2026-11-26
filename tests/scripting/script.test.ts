import { describe, expect, it } from 'vitest';
import { Interpreter, type Task } from '../../src/scripting/interpreter';
import { lex } from '../../src/scripting/lexer';
import { LIMITS } from '../../src/scripting/limits';
import { parse } from '../../src/scripting/parser';
import { SAMPLES } from '../../src/scripting/samples';
import { checkTasks } from '../../src/scripting/tasks';
import { ScriptError } from '../../src/scripting/tokens';
import { validate } from '../../src/scripting/validate';

const noState = () => ({});

function runOnce(code: string, state: Record<string, number | boolean> = {}): Task[] {
  const program = parse(code);
  const interp = new Interpreter(program, { readState: () => state });
  const tasks: Task[] = [];
  for (let t = interp.next(); t; t = interp.next()) tasks.push(t);
  return tasks;
}

describe('lexer', () => {
  it('reads numbers, words and punctuation and skips comments', () => {
    const tokens = lex('Accelerate 4.5 # a comment\nTurn Left 90 // another\n');
    expect(tokens.map((t) => t.value)).toEqual([
      'accelerate',
      '4.5',
      'turn',
      'left',
      '90',
      '<end>',
    ]);
    expect(tokens[0]!.line).toBe(1);
    expect(tokens[2]!.line).toBe(2);
  });

  it('rejects text that is too long', () => {
    const huge = 'Start\n' + 'Accelerate 1\n'.repeat(2000);
    expect(() => lex(huge)).toThrow(ScriptError);
  });

  it('rejects stray characters', () => {
    expect(() => lex('Start ; Stop')).toThrow(/Unexpected character/);
  });
});

describe('parser', () => {
  it('parses the four command families', () => {
    const program = parse(`Start
Accelerate 3
Brake 2
Turn Left 90
Turn Right 45
Drive Forward 20
Drive Backward 5
Follow Track
Wait 1.5
Set Acceleration 2
Set Max Speed 30
Record Data
Repeat 2 times {
  Turn Left 10
}
If speed > 10 then Brake 2 else Accelerate 1
Set x to 2 * (3 + 1)
Stop`);
    const kinds = program.statements.map((s) => s.kind);
    expect(kinds).toEqual([
      'start',
      'accelerate',
      'brake',
      'turn',
      'turn',
      'drive',
      'drive',
      'followTrack',
      'wait',
      'setAcceleration',
      'setMaxSpeed',
      'record',
      'repeat',
      'if',
      'set',
      'stop',
    ]);
  });

  it('reports unclosed blocks with a position', () => {
    try {
      parse('Start\nRepeat 2 times {\nAccelerate 1\n');
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ScriptError);
      expect((e as ScriptError).message).toMatch(/Missing "\}"/);
    }
  });

  it('rejects unknown commands with a helpful message', () => {
    expect(() => parse('Start\nJump 3\nStop')).toThrow(/is not a command/);
  });

  it('refuses deep nesting', () => {
    const depth = LIMITS.maxDepth + 2;
    const code =
      'Start\n' +
      'Repeat 1 times {\n'.repeat(depth) +
      'Accelerate 1\n' +
      '}\n'.repeat(depth) +
      'Stop';
    expect(() => parse(code)).toThrow(/nested blocks/);
  });

  it('refuses oversized programs before running them', () => {
    const code = 'Start\n' + 'Accelerate 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1\n'.repeat(450) + 'Stop';
    expect(() => parse(code)).toThrow(/too complex|too many tokens|too long/);
  });
});

describe('validation', () => {
  it('requires Start and Stop', () => {
    const issues = validate(parse('Accelerate 2'));
    expect(issues.map((i) => i.message)).toEqual([
      'Every program must begin with "Start".',
      'Every program must finish with "Stop".',
    ]);
  });

  it('catches unknown variables but allows built-ins', () => {
    const bad = validate(parse('Start\nAccelerate factor\nStop'));
    expect(bad).toHaveLength(1);
    expect(bad[0]!.message).toMatch(/Unknown variable "factor"/);

    const good = validate(parse('Start\nAccelerate distance / 10\nStop'));
    expect(good).toHaveLength(0);
  });

  it('rejects a literal Repeat above the limit', () => {
    const issues = validate(parse(`Start\nRepeat ${LIMITS.maxRepeat + 1} times {\nStop\n}\nStop`));
    expect(issues.some((i) => /Repeat is limited/.test(i.message))).toBe(true);
  });

  it('accepts every bundled sample', () => {
    for (const sample of SAMPLES) {
      const issues = validate(parse(sample.code));
      expect(issues, sample.id).toHaveLength(0);
    }
  });
});

describe('interpreter', () => {
  it('yields tasks in source order', () => {
    const tasks = runOnce(`Start
Accelerate 3
Turn Left 90
Drive Forward 20
Wait 2
Stop`);
    expect(tasks).toEqual([
      { kind: 'accelerate', value: 3 },
      { kind: 'turn', dir: 'left', degrees: 90 },
      { kind: 'drive', dir: 'forward', distance: 20 },
      { kind: 'wait', seconds: 2 },
      { kind: 'stop' },
    ]);
  });

  it('repeats a block the requested number of times', () => {
    const tasks = runOnce(`Start
Repeat 3 times {
  Accelerate 1
}
Stop`);
    expect(tasks.filter((t) => t.kind === 'accelerate')).toHaveLength(3);
  });

  it('evaluates variables and arithmetic', () => {
    const tasks = runOnce(`Start
Set x to 2 + 3
Set y to x * (4 - 1)
Accelerate y
Stop`);
    expect(tasks[0]).toEqual({ kind: 'accelerate', value: 15 });
  });

  it('reads live simulator state in conditions', () => {
    const fast = runOnce(
      `Start
If speed > 15 then Brake 4 else Accelerate 2
Stop`,
      { speed: 20 },
    );
    expect(fast[0]).toEqual({ kind: 'brake', value: 4 });

    const slow = runOnce(
      `Start
If speed > 15 then Brake 4 else Accelerate 2
Stop`,
      { speed: 5 },
    );
    expect(slow[0]).toEqual({ kind: 'accelerate', value: 2 });
  });

  it('supports boolean tests against state flags', () => {
    const tasks = runOnce(
      `Start
If ontrack == false then Brake 5
Stop`,
      { ontrack: false },
    );
    expect(tasks[0]).toEqual({ kind: 'brake', value: 5 });
  });

  it('Stop inside a loop ends the whole program', () => {
    const tasks = runOnce(`Start
Repeat 5 times {
  Accelerate 1
  Stop
}
Accelerate 99
Stop`);
    expect(tasks.filter((t) => t.kind === 'accelerate')).toHaveLength(1);
    expect(tasks.filter((t) => t.kind === 'stop')).toHaveLength(1);
  });

  it('stops at the step limit', () => {
    const program = parse(`Start
Repeat 200 times {
  Accelerate 1
}
Stop`);
    const interp = new Interpreter(program, {
      readState: noState,
      limits: { ...LIMITS, maxSteps: 50 },
    });
    expect(() => {
      for (let t = interp.next(); t; t = interp.next()) {
        /* drain */
      }
    }).toThrow(/too long/);
  });

  it('refuses runtime Repeat above the limit', () => {
    expect(() =>
      runOnce(`Start
Set n to 500
Repeat n times {
  Accelerate 1
}
Stop`),
    ).toThrow(/Repeat is limited/);
  });

  it('reports division by zero', () => {
    expect(() => runOnce('Start\nAccelerate 4 / 0\nStop')).toThrow(/divide by zero/);
  });

  it('reports unknown variables at run time', () => {
    expect(() => runOnce('Start\nAccelerate ghost\nStop')).toThrow(/Unknown variable "ghost"/);
  });
});

describe('lesson checks', () => {
  const telemetry = (patch: Partial<{ lap: number; onTrack: boolean; speed: number; distance: number; progress: number }>) => ({
    lap: 0,
    onTrack: true,
    speed: 0,
    distance: 0,
    progress: 0,
    ...patch,
  });

  it('passes the beginner task on a clean lap', () => {
    const results = checkTasks(parse(SAMPLES[0]!.code), telemetry({ lap: 1, distance: 240 }));
    expect(results.find((r) => r.id === 'beginner')?.passed).toBe(true);
    expect(results.find((r) => r.id === 'intermediate')?.passed).toBe(false);
  });

  it('needs a Repeat block for the intermediate task', () => {
    const withRepeat = checkTasks(parse(SAMPLES[1]!.code), telemetry({ lap: 2, distance: 480 }));
    expect(withRepeat.find((r) => r.id === 'intermediate')?.passed).toBe(true);

    const noRepeat = checkTasks(
      parse('Start\nFollow Track\nFollow Track\nStop'),
      telemetry({ lap: 2, distance: 480 }),
    );
    expect(noRepeat.find((r) => r.id === 'intermediate')?.passed).toBe(false);
  });

  it('needs an If block and a stop for the advanced task', () => {
    const code = 'Start\nFollow Track\nIf lap >= 1 then Brake 6\nStop';
    expect(checkTasks(parse(code), telemetry({ lap: 1, distance: 240, speed: 0 })).find((r) => r.id === 'advanced')?.passed).toBe(true);
    expect(checkTasks(parse(code), telemetry({ lap: 1, distance: 240, speed: 9 })).find((r) => r.id === 'advanced')?.passed).toBe(false);
  });
});

describe('sandboxing', () => {
  const attacks = [
    'Start\nfetch("https://example.com")\nStop',
    'Start\nAccelerate constructor\nStop',
    'Start\nAccelerate this.constructor.constructor("return 1")()\nStop',
    'Start\nSpeed; process.exit()\nStop',
    'Start\nwindow.location = "x"\nStop',
    'Start\nAccelerate 1) + eval("1")\nStop',
  ];

  it.each(attacks)('rejects %s', (code) => {
    let rejected = false;
    try {
      const program = parse(code);
      const issues = validate(program);
      if (issues.length > 0) {
        rejected = true;
      } else {
        runOnce(code);
      }
    } catch (e) {
      expect(e).toBeInstanceOf(ScriptError);
      rejected = true;
    }
    expect(rejected).toBe(true);
  });

  it('never lets a program name reach a global property', () => {
    const state = { speed: 3 };
    const tasks = runOnce('Start\nAccelerate speed\nStop', state);
    expect(tasks[0]).toEqual({ kind: 'accelerate', value: 3 });
    // A name that exists on Object.prototype is still just an unknown variable.
    expect(() => runOnce('Start\nAccelerate toString\nStop')).toThrow(/Unknown variable/);
  });
});
