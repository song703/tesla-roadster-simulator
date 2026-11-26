/**
 * Smoke test of the built site: the classroom shell loads, a program drives the car on the
 * circuit, validation catches mistakes, and the original curl-ramp jump still completes.
 * Fails on any console error.
 */
import { expect, test, type Page } from '@playwright/test';

type TRS = {
  host: {
    sim: {
      telemetry: {
        position: number[];
        speed: number;
        distance: number;
        lap: number;
        upright: number;
        tankMass: number;
      };
      paused: boolean;
    } | null;
    hold: boolean;
    stepFor(n: number): void;
  };
  app: {
    getState(): {
      load: { stage: string };
      mode: string;
      runState: string;
      issues: { message: string }[];
      site: string;
      result: { success: boolean; headline: string; reachedRamp: boolean } | null;
    };
  };
};

declare global {
  interface Window {
    __trs: TRS;
  }
}

const shot = (page: Page, name: string) => page.screenshot({ path: `artifacts/e2e-${name}.png` });

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

async function ready(page: Page) {
  await page.goto('/');
  await page.waitForSelector('.app-title');
  await page.waitForFunction(() => window.__trs?.app.getState().load.stage === 'ready', null, {
    timeout: 60_000,
  });
}

test('classroom shell: title, two columns, live data', async ({ page }) => {
  const errors = trackErrors(page);
  await ready(page);

  await expect(page.locator('.app-title')).toHaveText(
    'Tesla Roadster 2 STEM Programming Simulator',
  );
  await expect(page.locator('.app-sub')).toContainText('Run / Pause');

  const layout = await page.evaluate(() => {
    const w = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().width;
    return { stage: w('.stage'), workspace: w('.workspace'), border: getComputedStyle(document.querySelector('.panel')!).borderLeftWidth };
  });
  expect(layout.stage / layout.workspace).toBeGreaterThan(0.63);
  expect(layout.stage / layout.workspace).toBeLessThan(0.67);
  expect(layout.border).toBe('2px');

  await shot(page, 'shell');

  await page.click('button:has-text("Tutorial")');
  await expect(page.locator('.task')).toHaveCount(3);
  await page.click('text=Got it');

  expect(errors).toEqual([]);
});

test('a program really drives the car', async ({ page }) => {
  const errors = trackErrors(page);
  await ready(page);

  await page.locator('.editor').fill('Start\nAccelerate 5\nDrive Forward 40\nStop');
  await page.click('button.btn-run');

  await expect
    .poll(() => page.evaluate(() => window.__trs.app.getState().runState), { timeout: 120_000 })
    .toBe('done');

  const t = await page.evaluate(() => ({
    distance: window.__trs.host.sim!.telemetry.distance,
    speed: window.__trs.host.sim!.telemetry.speed,
  }));
  expect(t.distance).toBeGreaterThan(30);
  expect(t.speed).toBeLessThan(2);

  await shot(page, 'program-done');
  expect(errors).toEqual([]);
});

test('invalid program is refused with a line number', async ({ page }) => {
  const errors = trackErrors(page);
  await ready(page);

  await page.locator('.editor').fill('Accelerate 4');
  await page.click('button.btn-run');

  const issues = await page.$$eval('.issue', (els) => els.map((e) => e.textContent ?? ''));
  expect(issues.join(' ')).toContain('Start');
  expect(issues.join(' ')).toContain('Stop');
  expect(await page.evaluate(() => window.__trs.app.getState().mode)).toBe('idle');

  expect(errors).toEqual([]);
});

test('the curl-ramp jump still lands', async ({ page }) => {
  const errors = trackErrors(page);
  await ready(page);

  await page.click('button.seg:has-text("Curl ramp")');
  await page.waitForFunction(() => window.__trs.app.getState().load.stage === 'ready', null, {
    timeout: 60_000,
  });

  await page.mouse.click(500, 260);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => {
      const app = window.__trs.app.getState();
      return app.mode === 'done' || app.mode === 'manual';
    },
    null,
    { timeout: 80_000 },
  );
  await page.keyboard.up('KeyW');

  await expect
    .poll(() => page.evaluate(() => window.__trs.app.getState().mode), { timeout: 120_000 })
    .toBe('done');

  const result = await page.evaluate(() => window.__trs.app.getState().result);
  expect(result?.reachedRamp).toBe(true);
  expect(result?.success).toBe(true);
  await shot(page, 'jump');
  expect(errors).toEqual([]);
});
