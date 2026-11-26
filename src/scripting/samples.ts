/** Example programs for the Tutorial, one per student task and one for the curl ramp. */
export type SampleSite = 'circuit' | 'jump';

export interface Sample {
  id: 'beginner' | 'intermediate' | 'advanced' | 'square' | 'ramp';
  label: string;
  labelZh: string;
  site: SampleSite;
  code: string;
}

export const SAMPLES: Sample[] = [
  {
    id: 'beginner',
    label: 'Beginner — one lap',
    labelZh: '初级 — 跑完一圈',
    site: 'circuit',
    code: `Start
Set Max Speed 16
Follow Track
Stop`,
  },
  {
    id: 'intermediate',
    label: 'Intermediate — two laps',
    labelZh: '中级 — 跑两圈',
    site: 'circuit',
    code: `Start
Set Max Speed 20
Repeat 2 times {
  Follow Track
}
Stop`,
  },
  {
    id: 'advanced',
    label: 'Advanced — slow down for lap two',
    labelZh: '高级 — 第二圈减速',
    site: 'circuit',
    code: `Start
Set Max Speed 24
Repeat 2 times {
  Follow Track
  If lap >= 1 then Set Max Speed 12
}
Brake 6
Stop`,
  },
  {
    id: 'square',
    label: 'Square — four corners',
    labelZh: '方形 — 四个直角弯',
    site: 'circuit',
    code: `Start
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Stop`,
  },
  {
    id: 'ramp',
    label: 'Curl ramp — jump',
    labelZh: '坡道 — 冲坡跳起',
    site: 'jump',
    code: `Start
Launch
Record Data
Stop`,
  },
];

/** What the editor starts with when a student presses "Clear" on the circuit. */
export const STARTER = `Start
Accelerate 4
Stop`;
