# Tesla Roadster 2: a four-lesson coding sequence for computational thinking in STEM

Unofficial classroom design built on this simulator. Not affiliated with Tesla, Inc.

This note is the pedagogical layer the running app does not contain by itself. It states who the lessons are for, why this platform is used, how four lessons move from an unplugged plan to a conditional program, what student work should look like, and how a teacher responds to common mistakes. The runnable artifact is the simulator in this repository (Circuit site for Lessons 2–4; Curl ramp only as an optional extension).

## 1. Context

| Item | Choice |
| --- | --- |
| Learners | Hong Kong junior secondary, Secondary 2–3 (about 13–15). A class that has met sequence in Scratch or an equivalent block tool, and is ready for a short text program. |
| Length | Four lessons, about 40 minutes each. Lessons 2–4 need one computer or tablet per pair, a current browser, and the static site (`npm run dev` or the deployed build). |
| STEM link | Mathematics: speed as distance over time, choosing and comparing quantities. Science (physics): acceleration, a speed limit, and the idea that a number in a program becomes a motion. |
| Authentic problem | A test driver must send a car around a closed circuit safely: complete the laps, stay in lane, and slow down when a condition is met. Students do not drive with the keyboard for the assessed tasks. They write the instructions. |
| CT focus | Decomposition and algorithms (Lesson 1–2), repetition (Lesson 3), conditionals and evaluation against data (Lesson 4). |

The sequence is deliberately narrower than the whole simulator. `Follow Track`, `Repeat`, `If`, `Set Max Speed`, and `Brake` are enough. The curl-ramp `Launch` program is a single extension for groups who finish early. It shows the same physics idea (a speed you set has to be enough for the manoeuvre) without becoming a fifth required lesson.

## 2. Learning objectives

By the end of Lesson 4, students can:

1. Break one lap into a short ordered list of commands (decomposition, algorithm).
2. Set a maximum speed and run a program that completes one lap on the circuit (sequence and parameters).
3. Use `Repeat` so the same lap instruction runs more than once, instead of pasting it (pattern, abstraction of “one lap”).
4. Use `If … then` with a live reading (`lap` or `speed`) to change the motion, then use the on-screen data to decide whether the rule worked (conditional reasoning, evaluation).

Success is evidence on the circuit, not a screenshot of pretty code. The app already checks three of these outcomes (one lap on track, two laps with a `Repeat`, an `If` plus a car that has stopped). Teachers should still look at the program, because a passed banner with a copied sample is not the same as a student choice.

## 3. Why this platform

Scratch is the better first language for upper primary. Python is the better language when the goal is a data table or a graph. This class sits between those two.

The editor is a small text language with the same ideas as blocks: every program starts with `Start` and ends with `Stop`, `Repeat` is a counted loop, and `If` reads values the car is actually producing (`speed`, `lap`, `distance`). Students type a line instead of dragging a block, which is the step before Python, but they never write a general-purpose script. The interpreter does not use `eval`. Loops, program size, and run time are capped (`src/scripting/limits.ts`).

The STEM content is the reason to accept a custom tool. A sprite moving 10 steps does not make metres per second visible. Here `Set Max Speed 16` is 16 m/s, `Brake` changes that target, and the strip beside the stage shows time, speed, and distance for the same run. That is the justification against age and classroom limits: one browser tab, no install on student machines if the teacher hosts the static build, and a language small enough to project on the board.

What this platform is not for: teaching syntax of Python, file handling, or a full engineering project with a micro:bit. Those need a different module.

## 4. Lesson sequence

### Lesson 1 — Unplugged: write the lap before any computer (decomposition)

**Goal.** Students produce a paper algorithm another pair can follow.

**Sequence.**

1. Show a 60-second screen recording or a live reset of the circuit with no code. Ask: what must the driver decide, in order? Collect words on the board (how fast, follow the road, how many laps, when to slow down).
2. Pairs write a six-to-ten line plan in ordinary language. No blocks yet. Require an order: start, speed choice, what repeats, when to change, stop.
3. Pairs swap plans. The second pair acts as the car and walks a taped rectangle, only doing what is written. Ambiguous lines (“go properly”, “turn a bit”) fail on purpose.
4. Exit ticket: rewrite one failed line as a precise instruction (a number plus an action).

**Differentiation.** Students who finish draw a box around the lines that would be repeated, but they do not learn `Repeat` syntax today. Students who struggle get a word bank: start, speed, follow the track, again, slow down, stop.

**Formative check.** The swapped pair can perform the plan without asking a question. If they must ask, the algorithm is not finished.

### Lesson 2 — One lap with a speed limit (sequence)

**Goal.** A program that matches the beginner task: set a maximum speed, follow the track once, stay on track.

**Sequence.**

1. Project the command table. Only introduce `Start`, `Set Max Speed`, `Follow Track`, `Stop`. Show that `Start` / `Stop` are required.
2. Think-aloud a wrong program first: `Follow Track` with no speed setting, or a missing `Stop`. Read the error list. Do not present the sample as the first thing on screen.
3. Pairs write their own four-line program, press **Path Preview**, then **Run**.
4. They change only the speed number, run again, and say what changed in the data strip (higher cap, lap still one).
5. Close by matching each line to a line from their Lesson 1 plan.

**Sample that meets the goal** (also the in-app Beginner sample):

```text
Start
Set Max Speed 16
Follow Track
Stop
```

**Differentiation.** Support: the starter `Start / Accelerate 4 / Stop` is already in the editor; the teacher adds `Follow Track` with the pair. Extension: replace the single lap with `Drive Forward` and `Turn` only if the pair can say why a square is a different route from the circuit. Do not require the square for this lesson.

**Formative check.** The run shows at least one lap, the car still marked on track, and distance well above a short straight. The beginner check in the app is a prompt, not the mark. Ask one student to point at the line that chose the speed.

### Lesson 3 — The same lap, more than once (repetition)

**Goal.** Two laps driven by `Repeat`, not by pasting `Follow Track` twice.

**Sequence.**

1. Return the Lesson 1 papers. Ask which lines were “do that again”.
2. Show `Repeat n times { … }` with the lap command inside. Contrast it with two copies of `Follow Track`: same motion, worse algorithm, because a change must be made in two places.
3. Pairs edit yesterday’s program. They predict `lap` before running.
4. A pair that used copy-paste is asked to wrap the command and run again. Both runs should finish two laps. The difference is the structure, which the app’s intermediate check requires (`Repeat` present and `lap >= 2`).

**Sample that meets the goal:**

```text
Start
Set Max Speed 20
Repeat 2 times {
  Follow Track
}
Stop
```

**Misconception to catch here.** Students put `Stop` inside the braces, so the second lap never starts. Students set `Repeat 1` and still expect two laps.

**Formative check.** Program contains one `Repeat`, the trace or the panel shows two laps, and the student can say what would happen if the 2 became a 3 without running it.

### Lesson 4 — Change the motion when the data says so (condition and evaluation)

**Goal.** An `If` that uses a live reading to slow down or stop, plus a sentence that uses the data strip as evidence.

**Sequence.**

1. Unplugged two minutes: “After the first lap, the test rule is: go slower.” Students name the reading that tells them the first lap is done (`lap`) or that the car is above a chosen speed (`speed`).
2. Introduce one form only: `If lap >= 1 then Set Max Speed 12`. Read it as “when this is true, do that”.
3. Pairs place the `If` inside the `Repeat`, run, and write two numbers from the strip (speed during lap 1, speed during lap 2).
4. Plenary: one pair whose car kept the high speed explains why (condition never true, `If` after `Stop`, compared the wrong reading). The class evaluates the rule, not the animation.
5. Optional last eight minutes for a finished pair: switch to **Curl ramp**, run `Launch`, and answer “what happens if the max speed is too low to climb?” They are predicting the same relationship (a number controls a motion) on a harder track. It is not required.

**Sample that meets the goal:**

```text
Start
Set Max Speed 24
Repeat 2 times {
  Follow Track
  If lap >= 1 then Set Max Speed 12
}
Brake 6
Stop
```

**Extension that also meets the goal** (stop when speed is high; still needs an `If` and a car that ends nearly stopped):

```text
Start
Set Max Speed 18
Follow Track
If speed > 10 then Brake 8
Stop
```

**Formative check.** The program contains `If`, the final speed is low, and the written sentence cites a reading (“lap became 1, then max speed changed to 12”). A program that brakes every time with no condition does not pass, even if the car stops.

## 5. Expected student work

| Lesson | What to keep | Meets the objective | Does not |
| --- | --- | --- | --- |
| 1 | Paper plan | Ordered, each line doable by another pair | “Drive well”, no stop, no speed |
| 2 | Program text plus one sentence on what the speed number did | Beginner sample or an equivalent with their own max speed | Only `Accelerate` and no lap; car off the circuit the whole time |
| 3 | Program text | `Repeat` and two laps | Two pasted `Follow Track` lines |
| 4 | Program text plus two readings and one sentence | `If` tied to `lap` or `speed`, motion actually changes, car ends slow if the task was “brake” | `If` that is never true; brake with no condition |

## 6. Misconceptions and what the teacher says

| What students do | Why it happens | Response |
| --- | --- | --- |
| Missing `Start` or `Stop` | They treat the editor like a Scratch stack that runs loose blocks | Point at the error list. The language rejects the program before the car moves. |
| `Stop` inside `Repeat` | Stop looks like “end of the lap” | Ask: “which line runs on lap 2?” Move `Stop` to the last line. |
| `Repeat` pasted outside, body empty | Braces are new | Rebuild one working `Repeat` on the board; they change only the count. |
| Condition uses `=` and a future lap (`If lap = 2`) before lap 2 exists | They write the end state they want, not the test | Use `lap >= 1` after the first `Follow Track`, then watch the lap reading. |
| Car leaves the lane and they add more `Turn` at random | They do not separate “follow the centreline” from “draw my own route” | For the assessed laps, use `Follow Track`. Use `Turn` only in the optional square. |
| Copied sample, cannot point to the speed line | The sample buttons are on the panel | Hide samples until the plenary, or ask for a different number than 16 / 20 / 24. |
| Thinks a higher max speed always means a safer car | Games reward speed | The STEM point is the opposite on the test: the advanced task lowers the cap on purpose. |

## 7. Scaffolding, differentiation, assessment

Scaffolding runs one idea per lesson: precise language, then sequence and a parameter, then repetition, then a condition checked against data. The teacher programs in public before pairs do. Path Preview is the scaffold between “I wrote it” and “I run it”.

Support: word bank and the four-line skeleton, pair programming with the typist rotating each lesson, samples only after a first attempt. Extension: own speed values, the square route, then the curl ramp prediction. No student is required to use variables, `Wait`, or `Record Data`, though `Record Data` is the right extra for a student who wants a table.

Formative assessment is the exit evidence in the table above. A summative decision for this school sequence can be Lesson 4 only: the program, the two readings, and the sentence. That matches the course emphasis on computational thinking inside a STEM problem, not on how elaborate the code is.

## 8. What the group demonstrates in the presentation

Show, in this order, and keep each clip short:

1. Lesson 1 paper plan (one muddy line, then the repaired line).
2. Lesson 2 run: Path Preview, then one lap, finger on `Set Max Speed`.
3. Lesson 3: the pasted version beside the `Repeat` version.
4. Lesson 4: the speed reading before and after the `If`.
5. One limitation, said plainly: the circuit follower hides steering skill; the curl ramp is motivating and easy to overuse; the language is not portable to a Python exam. The design accepts that because the target move is from a block-like sequence to a conditional that students can check with data.

## 9. Notes for the written report

Use this file as the design description. The report still has to add literature (CT practices used in the course: decomposition, abstraction, algorithms, pattern recognition, evaluation), a critical section (strengths, classroom limits, what the group would change), and the AI-use appendix if any generative tool was used to draft lessons or code. The simulator’s own README is the technical manual for the artifact, not the theoretical justification.
