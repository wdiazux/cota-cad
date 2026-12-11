import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STEP_TIMEOUT = 15_000;
const SAVE_TIMEOUT = 20_000;
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const missing = ['DEMO_SITE', 'DEMO_SESSION'].filter((name) => !process.env[name]);
if (missing.length) {
  console.log(`missing environment variable: ${missing.join(', ')}`);
  process.exit(2);
}

const site = process.env.DEMO_SITE.replace(/\/+$/, '');
const shotsDir = process.env.DEMO_SHOTS || './demo-shots';
mkdirSync(shotsDir, { recursive: true });

const { storage_key: storageKey, ...session } = JSON.parse(readFileSync(process.env.DEMO_SESSION, 'utf8'));
if (!storageKey) {
  console.log('DEMO_SESSION has no storage_key');
  process.exit(2);
}

const stamp = new Date().toISOString();
const title = `Demo bracket ${stamp}`;
const imagePath = join(tmpdir(), 'demo-concept.png');
const skillPath = join(tmpdir(), 'demo-skill.md');
writeFileSync(imagePath, Buffer.from(PNG_BASE64, 'base64'));
writeFileSync(skillPath, '# Demo skill\n\n- Keep wall thickness at 3 mm.\n- Leave 0.2 mm clearance on every joint.\n');

const consoleErrors = [];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(STEP_TIMEOUT);
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});
page.on('pageerror', (error) => consoleErrors.push(error.message));

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function field(name) {
  const host = page.locator(`[data-demo="${name}"]`).first();
  await host.waitFor({ state: 'attached' });
  const tag = await host.evaluate((el) => el.tagName.toLowerCase());
  if (['input', 'textarea', 'select'].includes(tag)) return host;
  return page.locator(`[data-demo="${name}"] input, [data-demo="${name}"] textarea`).first();
}

async function fileInput(name) {
  const host = page.locator(`[data-demo="${name}"]`).first();
  await host.waitFor({ state: 'attached' });
  const isInput = await host.evaluate((el) => el.tagName === 'INPUT' && el.type === 'file');
  return isInput ? host : page.locator(`[data-demo="${name}"] input[type="file"]`).first();
}

async function isOn(target) {
  return target.evaluate((el) => {
    const aria = el.getAttribute('aria-checked');
    return aria !== null ? aria === 'true' : Boolean(el.checked);
  });
}

async function switchOn(selector) {
  const host = page.locator(selector).first();
  await host.waitFor({ state: 'attached' });
  const isControl = await host.evaluate((el) => el.matches('input[type="checkbox"], [role="switch"]'));
  const target = isControl ? host : host.locator('input[type="checkbox"], [role="switch"]').first();
  if (!(await isOn(target))) {
    try {
      await target.click({ timeout: 3000 });
    } catch {
      await target.click({ force: true });
    }
  }
  await page.waitForFunction(
    (el) => {
      const aria = el.getAttribute('aria-checked');
      return aria !== null ? aria === 'true' : Boolean(el.checked);
    },
    await target.elementHandle(),
    { timeout: 5000 },
  ).catch(() => {
    throw new Error(`switch did not turn on: ${selector}`);
  });
}

async function alertText() {
  const texts = await page
    .locator('[role="alert"]')
    .allInnerTexts()
    .catch(() => []);
  return texts.map((text) => text.trim()).filter(Boolean).join(' | ');
}

let stepNumber = 0;
async function step(name, action) {
  stepNumber += 1;
  const prefix = String(stepNumber).padStart(2, '0');
  try {
    const detail = await action();
    await page.screenshot({ path: join(shotsDir, `${prefix}-${slug(name)}.png`), fullPage: true });
    console.log(`ok ${stepNumber} ${name}${detail ? ` ${detail}` : ''}`);
  } catch (error) {
    await page
      .screenshot({ path: join(shotsDir, `${prefix}-${slug(name)}-failed.png`), fullPage: true })
      .catch(() => {});
    const alert = await alertText();
    console.log(`fail ${stepNumber} ${name}: ${error.message.split('\n')[0]}`);
    if (alert) console.log(`alert: ${alert}`);
    if (consoleErrors.length) console.log(`console errors:\n${consoleErrors.map((text) => `  ${text}`).join('\n')}`);
    await browser.close();
    process.exit(1);
  }
}

let designId = '';

await step('signed in', async () => {
  await page.goto(`${site}/`);
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [storageKey, JSON.stringify(session)]);
  await page.goto(`${site}/app/`);
  await page.waitForFunction(
    () => location.pathname.includes('/app/login') || document.querySelector('[data-demo="new-design"]'),
  );
  if (new URL(page.url()).pathname.includes('/app/login')) throw new Error('session not accepted');
});

await step('new design form', async () => {
  await page.locator('[data-demo="new-design"]').first().click();
  await page.waitForURL(/\/app\/new\/?$/);
  await (await field('field-project')).waitFor();
});

await step('fields filled', async () => {
  await (await field('field-project')).fill('Demo project');
  await (await field('field-title')).fill(title);
  await (await field('field-summary')).fill('A small bracket made for the automated demo run.');
  await (await field('field-prompt')).fill('Design a bracket with two screw holes and a 3 mm wall.');
  const promptKind = page.locator('[data-demo="field-kind"] input[value="prompt"]');
  if (await promptKind.count()) await promptKind.first().check({ force: true });
  const engine = page.locator('[data-demo="field-engine"]').first();
  if ((await engine.count()) && (await engine.evaluate((el) => el.tagName === 'SELECT'))) {
    await engine.selectOption('openscad');
  }
});

await step('files chosen', async () => {
  await (await fileInput('field-image')).setInputFiles(imagePath);
  await (await fileInput('field-skills')).setInputFiles(skillPath);
  await page.locator('[data-demo="share-file"][data-file-name="demo-skill.md"]').first().waitFor();
});

await step('switches on', async () => {
  await switchOn('[data-demo="share-prompt"]');
  await switchOn('[data-demo="share-image"]');
  await switchOn('[data-demo="share-file"][data-file-name="demo-skill.md"]');
  await switchOn('[data-demo="field-public"]');
});

await step('design saved', async () => {
  await page.locator('[data-demo="save-design"]').first().click();
  await page.waitForFunction(
    () =>
      /\/app\/explore\/[0-9a-f-]{36}/.test(location.pathname) ||
      [...document.querySelectorAll('[role="alert"]')].some((el) => el.textContent.trim()),
    undefined,
    { timeout: SAVE_TIMEOUT },
  );
  const match = new URL(page.url()).pathname.match(/\/app\/explore\/([0-9a-f-]{36})/);
  if (!match) throw new Error(`save refused: ${await alertText()}`);
  designId = match[1];
  return `design ${designId}`;
});

await step('seen in My designs', async () => {
  await page.goto(`${site}/app/`);
  const card = page
    .locator('[data-demo="design-card"]')
    .filter({ has: page.locator('[data-demo="design-title"]', { hasText: title }) })
    .first();
  await card.waitFor();
  const shownId = await card.getAttribute('data-design-id');
  if (shownId !== designId) throw new Error(`card id ${shownId} differs from saved id ${designId}`);
});

await step('demo design deleted', async () => {
  await page.goto(`${site}/app/d/${designId}/edit`);
  await page.locator('[data-demo="delete-design"]').first().click();
  await page.locator('[data-demo="confirm-delete"]').first().click();
  await page.waitForURL((url) => /\/app\/?$/.test(url.pathname));
  await page.locator('[data-demo="new-design"]').first().waitFor();
  const left = page.locator(`[data-demo="design-card"][data-design-id="${designId}"]`);
  if (await left.count()) throw new Error(`design ${designId} still listed after delete`);
});

await browser.close();
console.log(`done ${stepNumber} steps`);
