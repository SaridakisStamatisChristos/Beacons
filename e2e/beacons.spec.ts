import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const errors = new WeakMap<Page, string[]>();
const ready = async (page: Page, hash = ''): Promise<void> => {
  await page.goto(`/${hash}`);
  await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 60_000 });
};

test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('lights the first fire and the news reaches Argos', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Light the first fire' }).click();
  await expect(page.locator('#verdict')).toContainText('is burning');
  await expect(page.locator('#verdict')).toContainText('The news gets through. Argos sees it', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Light it again' })).toBeVisible();
});

test.describe('without animation', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('haze stops the news, and the page says where', async ({ page }) => {
    await ready(page);
    await page.locator('#air').fill('0');
    await expect(page.locator('#air-says')).toContainText('Hazy');
    await page.locator('#light').click();
    await expect(page.locator('#verdict')).toContainText('The news stops at');
    await expect(page.locator('#leg-says')).toContainText('too little light');
  });

  test('changes a fire, shares it, and gets the same chain back', async ({ page }) => {
    await ready(page);
    await page.getByRole('button', { name: 'Try Mycenae' }).click();
    await expect(page.locator('#leg-title')).toContainText('Arachnaion to Mycenae');
    await expect(page).toHaveURL(/arachnaion_mycenae/);
    const legs = await page.locator('#list').innerText();
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 60_000 });
    expect(await page.locator('#list').innerText()).toBe(legs);
    await page.getByRole('button', { name: 'Back to the play' }).click();
    await expect(page.locator('#list')).toContainText('Arachnaion to Argos');
  });

  test('taps a fire on the map, shows who sees it, adds one, removes one, drags one', async ({ page }) => {
    await ready(page);
    const box = await page.locator('#map').boundingBox();
    if (!box) throw new Error('no map');
    // Walk down the middle of the map until a fire answers.
    let [x, y] = [0, 0];
    for (let i = 0; i < 187 && (await page.locator('#card').isHidden()); i++) {
      [x, y] = [box.x + box.width * (0.1 + 0.08 * (i % 11)), box.y + box.height * (0.12 + 0.05 * Math.floor(i / 11))];
      await page.mouse.click(x, y);
    }
    await expect(page.locator('#card h3')).not.toBeEmpty();
    await page.getByRole('button', { name: 'Who can see it?' }).click();
    await expect(page.getByRole('button', { name: 'Who can see it?' })).toHaveAttribute('aria-pressed', 'true');
    const chosen = await page.locator('#card h3').innerText();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + box.width * 0.14, y + box.height * 0.1, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('#card h3')).not.toHaveText(chosen);
    await expect(page.locator('#list li')).toHaveCount(8);
    await page.getByRole('button', { name: 'Add a fire after it' }).click();
    await expect(page.locator('#list li')).toHaveCount(9);
    await page.getByRole('button', { name: 'Remove it' }).click();
    await expect(page.locator('#list li')).toHaveCount(8);
    await expect(page.locator('#card')).toBeHidden();
  });

  test('finds a chain with fewer fires', async ({ page }) => {
    await ready(page);
    const before = await page.locator('#list li').count();
    await page.getByRole('button', { name: 'Find the fewest fires' }).click();
    await expect(page.locator('#status')).toContainText('fires are enough tonight', { timeout: 60_000 });
    expect(await page.locator('#list li').count()).toBeLessThan(before);
    await page.locator('#light').click();
    await expect(page.locator('#verdict')).toContainText('The news gets through');
  });

  test('spells a message in torches', async ({ page }) => {
    await ready(page);
    await page.locator('#text').fill('Τροία ἑάλω');
    await expect(page.locator('#greek')).toHaveText('ΤΡΟΙΑΕΑΛΩ');
    await expect(page.locator('#torch-says')).toContainText('9 letters');
    await page.locator('#text').fill('');
    await expect(page.locator('#torch-says')).toHaveText('Type some letters to send.');
  });
});

test('ignores a broken link and says when the terrain is missing', async ({ page }) => {
  await ready(page, '#c=__proto___x&f=NaN');
  await expect(page.locator('#list li')).toHaveCount(8);
  await page.route('**/terrain.bin.gz', (r) => r.abort());
  await page.reload();
  await expect(page.locator('#loading')).toContainText('did not load');
});
