import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const proofDir = path.join(root, 'proof');
const bestScore = '640';

async function ensureProofDir() {
  await fs.mkdir(proofDir, { recursive: true });
}

async function withPage(task) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await context.addInitScript((value) => {
    window.localStorage.setItem('coil-best-score', value);
  }, bestScore);
  const page = await context.newPage();

  try {
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await task(page);
  } finally {
    await context.close();
    await browser.close();
  }
}

async function captureScreenshots() {
  await withPage(async (page) => {
    await page.screenshot({ path: path.join(proofDir, 'title.png') });
  });

  await withPage(async (page) => {
    await page.evaluate(() => {
      window.__coil?.reset({ seed: 12 });
      window.__coil?.startRound();
      window.__coil?.setSnake(
        [
          { col: 6, row: 11 },
          { col: 7, row: 11 },
          { col: 7, row: 10 },
          { col: 8, row: 10 },
          { col: 8, row: 9 },
          { col: 9, row: 9 },
          { col: 9, row: 8 },
          { col: 10, row: 8 },
        ],
        'left',
      );
      window.__coil?.setPellet({ col: 2, row: 15 });
      window.__coil?.setScore(180);
      window.__coil?.setCombo(5, 2.4);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(proofDir, 'gameplay.png') });
  });

  await withPage(async (page) => {
    await page.evaluate(() => {
      window.__coil?.reset({ seed: 8 });
      window.__coil?.startRound();
      window.__coil?.setSnake(
        [
          { col: 7, row: 12 },
          { col: 6, row: 12 },
          { col: 5, row: 12 },
          { col: 5, row: 13 },
          { col: 6, row: 13 },
          { col: 7, row: 13 },
          { col: 8, row: 13 },
        ],
        'left',
      );
      window.__coil?.setScore(180);
      window.__coil?.step(1);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(proofDir, 'game-over.png') });
  });
}

async function captureComboVideo() {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: {
      dir: proofDir,
      size: { width: 1280, height: 720 },
    },
  });
  await context.addInitScript((value) => {
    window.localStorage.setItem('coil-best-score', value);
  }, bestScore);

  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  await page.evaluate(async () => {
    const coil = window.__coil;
    if (!coil) return;

    coil.reset({ seed: 21 });
    coil.startRound();
    coil.setSnake(
      [
        { col: 5, row: 8 },
        { col: 4, row: 8 },
        { col: 3, row: 8 },
      ],
      'right',
    );
    coil.setPellet({ col: 6, row: 8 });
    coil.setAutoStep(false);

    const pause = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

    await pause(250);
    coil.step(1);
    coil.setPellet({ col: 7, row: 8 });
    await pause(250);
    coil.step(1);
    coil.setPellet({ col: 8, row: 8 });
    await pause(250);
    coil.step(1);
    coil.setAutoStep(true);
  });

  await page.waitForTimeout(2600);
  const video = page.video();
  await context.close();
  await browser.close();

  if (!video) {
    throw new Error('Missing Playwright video output');
  }

  const videoPath = await video.path();
  const target = path.join(proofDir, 'combo.webm');
  await fs.rm(target, { force: true });
  await fs.rename(videoPath, target);
}

await ensureProofDir();
await captureScreenshots();
await captureComboVideo();
