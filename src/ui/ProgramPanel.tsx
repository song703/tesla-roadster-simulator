/**
 * The programming panel: four colour-coded groups of command blocks, parameter boxes, the program
 * editor, sample programs, undo/clear and the problem list.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { parse } from '../scripting/parser';
import { SAMPLES, STARTER } from '../scripting/samples';
import { validate, type Issue } from '../scripting/validate';
import { ScriptError } from '../scripting/tokens';

type Colour = 'green' | 'orange' | 'blue' | 'cyan';

interface ParamDef {
  key: string;
  label: string;
  def: string;
  width?: number;
}

interface CommandDef {
  id: string;
  label: string;
  colour: Colour;
  params?: ParamDef[];
  template: string;
  /** Where the caret goes after inserting (the marker is removed). */
  marker?: string;
  title?: string;
}

const MARK = '|caret|';

const COMMANDS: CommandDef[] = [
  { id: 'start', label: 'Start', colour: 'green', template: 'Start' },
  { id: 'stop', label: 'Stop', colour: 'green', template: 'Stop' },
  {
    id: 'accelerate',
    label: 'Accelerate',
    colour: 'green',
    params: [{ key: 'a', label: 'm/s', def: '4' }],
    template: 'Accelerate {a}',
  },
  {
    id: 'brake',
    label: 'Brake',
    colour: 'green',
    params: [{ key: 'a', label: 'm/s', def: '4' }],
    template: 'Brake {a}',
  },
  {
    id: 'turnLeft',
    label: 'Turn Left',
    colour: 'orange',
    params: [{ key: 'a', label: '°', def: '90' }],
    template: 'Turn Left {a}',
  },
  {
    id: 'turnRight',
    label: 'Turn Right',
    colour: 'orange',
    params: [{ key: 'a', label: '°', def: '90' }],
    template: 'Turn Right {a}',
  },
  {
    id: 'follow',
    label: 'Follow Track',
    colour: 'orange',
    template: 'Follow Track',
    title: 'Drive one lap along the centreline (circuit)',
  },
  {
    id: 'launch',
    label: 'Launch',
    colour: 'orange',
    template: 'Launch',
    title: 'Climb the curl ramp and jump (Curl ramp site)',
  },
  {
    id: 'forward',
    label: 'Drive Forward',
    colour: 'orange',
    params: [{ key: 'd', label: 'm', def: '50' }],
    template: 'Drive Forward {d}',
  },
  {
    id: 'backward',
    label: 'Drive Backward',
    colour: 'orange',
    params: [{ key: 'd', label: 'm', def: '20' }],
    template: 'Drive Backward {d}',
  },
  {
    id: 'repeat',
    label: 'Repeat',
    colour: 'blue',
    params: [{ key: 'n', label: 'times', def: '2' }],
    template: `Repeat {n} times {\n  ${MARK}\n}`,
  },
  {
    id: 'set',
    label: 'Set',
    colour: 'blue',
    params: [
      { key: 'v', label: 'variable', def: 'x', width: 64 },
      { key: 'n', label: 'to', def: '1' },
    ],
    template: 'Set {v} to {n}',
  },
  {
    id: 'ifThen',
    label: 'If … then',
    colour: 'blue',
    params: [
      { key: 'c', label: 'condition', def: 'speed > 10', width: 110 },
      { key: 'a', label: 'action', def: 'Brake 4', width: 90 },
    ],
    template: 'If {c} then {a}',
  },
  {
    id: 'ifElse',
    label: 'If … then … else',
    colour: 'blue',
    params: [
      { key: 'c', label: 'condition', def: 'lap >= 1', width: 90 },
      { key: 'a', label: 'then', def: 'Brake 4', width: 80 },
      { key: 'b', label: 'else', def: 'Accelerate 2', width: 90 },
    ],
    template: 'If {c} then {a} else {b}',
  },
  {
    id: 'setAccel',
    label: 'Set Acceleration',
    colour: 'cyan',
    params: [{ key: 'a', label: 'm/s²', def: '3' }],
    template: 'Set Acceleration {a}',
  },
  {
    id: 'setMax',
    label: 'Set Max Speed',
    colour: 'cyan',
    params: [{ key: 'v', label: 'm/s', def: '20' }],
    template: 'Set Max Speed {v}',
  },
  {
    id: 'wait',
    label: 'Wait',
    colour: 'cyan',
    params: [{ key: 's', label: 's', def: '2' }],
    template: 'Wait {s}',
  },
  { id: 'record', label: 'Record Data', colour: 'cyan', template: 'Record Data' },
];

const GROUPS: { colour: Colour; title: string; ids: string[] }[] = [
  { colour: 'green', title: 'Car', ids: ['start', 'stop', 'accelerate', 'brake'] },
  {
    colour: 'orange',
    title: 'Steering & route',
    ids: ['turnLeft', 'turnRight', 'follow', 'launch', 'forward', 'backward'],
  },
  { colour: 'blue', title: 'Program logic', ids: ['repeat', 'set', 'ifThen', 'ifElse'] },
  { colour: 'cyan', title: 'STEM data', ids: ['setAccel', 'setMax', 'wait', 'record'] },
];

/** Blocks that only make sense on one site. */
function availableOn(id: string, site: 'circuit' | 'jump'): boolean {
  if (id === 'follow') return site === 'circuit';
  if (id === 'launch') return site === 'jump';
  return true;
}

export function ProgramPanel() {
  const program = useApp((s) => s.program);
  const history = useApp((s) => s.history);
  const storeIssues = useApp((s) => s.issues);
  const runState = useApp((s) => s.runState);
  const runMessage = useApp((s) => s.runMessage);
  const records = useApp((s) => s.records);
  const taskResults = useApp((s) => s.taskResults);
  const warnings = useApp((s) => s.warnings);
  const result = useApp((s) => s.result);
  const set = useApp((s) => s.set);
  const site = useApp((s) => s.site);

  const editor = useRef<HTMLTextAreaElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [showRecords, setShowRecords] = useState(true);

  const issues: Issue[] = useMemo(() => {
    try {
      return validate(parse(program), undefined, site);
    } catch (e) {
      const err = e instanceof ScriptError ? e : new ScriptError(String(e));
      return [{ line: err.line, col: err.col, message: err.message, severity: 'error' }];
    }
  }, [program, site]);

  const shown = storeIssues.length > 0 && runState !== 'running' ? storeIssues : issues;
  const errors = shown.filter((i) => i.severity === 'error');

  useEffect(() => {
    if (runState === 'running') set({ issues: [] });
  }, [runState, set]);

  const change = (next: string) => set({ program: next });

  const pushHistory = (previous: string) => {
    set({ history: [...history.slice(-49), previous] });
  };

  const insert = (raw: string, marker?: string) => {
    const el = editor.current;
    const text = program;
    const start = el ? (el.selectionStart ?? text.length) : text.length;
    const end = el ? (el.selectionEnd ?? start) : start;
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const indent = (text.slice(lineStart, start).match(/^\s*/) ?? [''])[0];

    const markerIndex = marker ? raw.indexOf(marker) : -1;
    const clean = marker ? raw.replace(marker, '') : raw;
    const lines = clean.split('\n');
    const block = lines.map((line, i) => (i === 0 ? line : indent + line)).join('\n');

    const next = text.slice(0, start) + block + text.slice(end);
    pushHistory(text);
    change(next);

    const caret =
      markerIndex >= 0
        ? start + markerIndex + (markerIndex > raw.indexOf('\n') ? indent.length : 0)
        : start + block.length;
    requestAnimationFrame(() => {
      const node = editor.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
  };

  const runCommand = (cmd: CommandDef) => {
    const filled = cmd.template.replace(/\{(\w+)\}/g, (_, key: string) => {
      const raw = values[`${cmd.id}:${key}`] ?? '';
      const def = cmd.params?.find((p) => p.key === key)?.def ?? '0';
      return raw.trim() === '' ? def : raw.trim();
    });
    insert(filled, MARK);
  };

  const undo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1]!;
    set({ history: history.slice(0, -1), program: previous });
  };

  const clear = () => {
    pushHistory(program);
    change(STARTER);
    set({ issues: [] });
  };

  const loadSample = (id: string) => {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    pushHistory(program);
    change(sample.code);
    set({ issues: [] });
  };

  const goto = (issue: Issue) => {
    const el = editor.current;
    if (!el) return;
    const lines = program.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(issue.line - 1, lines.length); i++) {
      offset += lines[i]!.length + 1;
    }
    offset += Math.max(0, issue.col - 1);
    el.focus();
    el.setSelectionRange(offset, offset);
    const lineHeight = 20;
    el.scrollTop = Math.max(0, (issue.line - 3) * lineHeight);
  };

  return (
    <div className="program">
      {site === 'jump' && (
        <div className="panel-empty jump-card">
          <p>
            <b>Curl ramp.</b> Press <b>Run</b> and the car drives the runway, climbs the 170° curl
            on suction, hangs upside down, rolls level in mid-air on the thrusters and lands. Use
            the <b>Launch</b> block in your program; hold <b>W</b> to drive it by hand instead.
          </p>
          {/*
            The result block keeps its structure forever and only toggles `hidden`. Browser
            translation extensions wrap text nodes in <font>, and React then cannot remove the
            node it wanted to remove (the infamous removeChild crash on Reset).
          */}
          <p className="jump-result" hidden={!result}>
            <b>{result?.headline ?? ''}</b>
            <br hidden={!result?.success} />
            <span>
              {result?.success
                ? `${Math.round(result.maxHeight)} m high · ${result.peakG.toFixed(1)} g on landing · ${Math.round(result.airUsed)} kg of air`
                : ''}
            </span>
          </p>
          <p className="muted" hidden={!!result}>
            No jump yet — press Run or hold W.
          </p>
        </div>
      )}

      <div className="blocks" aria-label="Command blocks">
        {GROUPS.map((group) => (
          <div key={group.colour} className={`block-group group-${group.colour}`}>
            <div className="group-title">{group.title}</div>
            {group.ids
              .filter((id) => availableOn(id, site))
              .map((id) => {
                const cmd = COMMANDS.find((c) => c.id === id)!;
                return (
                  <div key={cmd.id} className="cmd-row">
                    <button
                      type="button"
                      className={`cmd cmd-${cmd.colour}`}
                      title={cmd.title ?? cmd.template}
                      onClick={() => runCommand(cmd)}
                    >
                      {cmd.label}
                    </button>
                    {cmd.params?.map((p) => (
                      <label key={p.key} className="param">
                        <input
                          aria-label={`${cmd.label} ${p.label}`}
                          value={values[`${cmd.id}:${p.key}`] ?? ''}
                          placeholder={p.def}
                          style={p.width ? { width: p.width } : undefined}
                          onChange={(e) =>
                            setValues((v) => ({ ...v, [`${cmd.id}:${p.key}`]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              runCommand(cmd);
                            }
                          }}
                        />
                        <span>{p.label}</span>
                      </label>
                    ))}
                  </div>
                );
              })}
          </div>
        ))}
      </div>

      <div className="editor-head">
        <span className="panel-label">Program</span>
        <div className="editor-actions">
          <select
            className="sample-select"
            aria-label="Load a sample program"
            value=""
            onChange={(e) => {
              if (e.target.value) loadSample(e.target.value);
            }}
          >
            <option value="">Load sample…</option>
            {SAMPLES.filter((s) => s.site === site).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-tiny" onClick={undo} disabled={!history.length}>
            Undo
          </button>
          <button type="button" className="btn btn-tiny" onClick={clear}>
            Clear
          </button>
        </div>
      </div>

      <textarea
        ref={editor}
        className="editor"
        spellCheck={false}
        value={program}
        onChange={(e) => change(e.target.value)}
        aria-label="Program editor"
        rows={14}
        placeholder="Start
Accelerate 4
Follow Track
Stop"
      />

      <div className={`status status-${runState}`}>
        <span className="status-dot" />
        {runState === 'running'
          ? runMessage || 'Running'
          : runState === 'done'
            ? runMessage || 'Finished'
            : runState === 'error'
              ? 'Stopped with an error'
              : 'Ready'}
      </div>

      <ul
        className="warnings"
        aria-live="polite"
        hidden={warnings.length === 0 || runState === 'running'}
      >
        {warnings.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>

      <ul className="issues" aria-live="polite" hidden={errors.length === 0}>
        {errors.slice(0, 5).map((issue, i) => (
          <li key={i}>
            <button type="button" className="issue" onClick={() => goto(issue)}>
              <span className="issue-line">line {issue.line}</span> {issue.message}
            </button>
          </li>
        ))}
      </ul>

      <ul
        className="task-checks"
        aria-live="polite"
        hidden={taskResults.length === 0 || runState === 'running'}
      >
        {taskResults.map((task) => (
          <li key={task.id} className={task.passed ? 'pass' : 'fail'}>
            <span className="tick">{task.passed ? '✓' : '✗'}</span>
            <span className="task-name">{task.label}</span>
            <span className="task-detail">{task.detail}</span>
          </li>
        ))}
      </ul>

      <div className="records" hidden={records.length === 0}>
        <button type="button" className="records-head" onClick={() => setShowRecords((v) => !v)}>
          Data log · {records.length} rows {showRecords ? '▾' : '▸'}
        </button>
        {showRecords && (
          <table>
            <thead>
              <tr>
                <th>t (s)</th>
                <th>v (m/s)</th>
                <th>s (m)</th>
                <th>progress</th>
              </tr>
            </thead>
            <tbody>
              {records.slice(-8).map((r, i) => (
                <tr key={i}>
                  <td>{r.time.toFixed(1)}</td>
                  <td>{r.speed.toFixed(1)}</td>
                  <td>{r.distance.toFixed(0)}</td>
                  <td>{Math.round(r.progress * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel-hint">
        Click a block to insert it at the cursor. Every program starts with <code>Start</code> and
        ends with <code>Stop</code>.
      </div>
    </div>
  );
}
