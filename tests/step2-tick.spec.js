// Step 2: tick, untick, Clear ticked with Confirm (Build decisions 2, 21, 22, 39-47).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const START = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs', 'Eggs — 6 pcs',
  'Bread rolls — 1 pcs', 'Milk — 1 pcs'];

async function seed(page) {
  await h.add(page, 'Rice', 5000, 'g');
  await h.add(page, 'Flour', 500, 'g');
  await h.add(page, 'apple', 6, 'pcs');
  await h.add(page, 'Eggs', 6, 'pcs');
  await h.add(page, 'Bread rolls', 1, 'pcs');
  await h.add(page, 'Milk', 1, 'pcs');
  await h.expectRows(page, START);
}

// Eggs, Bread rolls and Milk ticked.
async function seedThreeTicked(page) {
  await seed(page);
  await h.tick(page, 'Eggs');
  await h.tick(page, 'Bread rolls');
  await h.tick(page, 'Milk');
  await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
    'Eggs — 6 pcs', 'Bread rolls — 1 pcs', 'Milk — 1 pcs']);
}

const AFTER_CLEAR = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs'];

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
});

test.describe('Step 2 – tick and untick', () => {
  test('start: no row ticked, Clear ticked in the middle of the action row and greyed out', async ({ page }) => {
    await seed(page);
    for (const name of ['Rice', 'Flour', 'apple', 'Eggs', 'Bread rolls', 'Milk']) {
      await expect(page.getByRole('button', { name: `Tick ${name}`, exact: true }))
        .toHaveAttribute('aria-pressed', 'false');
    }
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.clearTicked(page)).toBeDisabled();
    const slots = page.locator('#actions > *');
    await expect(slots).toHaveCount(3);
    await expect(slots.nth(1)).toHaveText('Clear ticked');
  });

  test('Clear ticked with nothing ticked does nothing and shows no message', async ({ page }) => {
    await seed(page);
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await h.clearTicked(page).click({ force: true });
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.clearTicked(page)).not.toHaveClass(/confirming/);
    await expect(h.message(page)).toHaveText('');
    await h.expectRows(page, START);
  });

  test('ticking moves the item to the bottom group, greyed and struck through', async ({ page }) => {
    await seed(page);
    await h.tick(page, 'Flour');
    await h.expectRows(page, ['Rice — 5000 g', 'apple — 6 pcs', 'Eggs — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Flour — 500 g']);
    await expect(h.row(page, 'Flour')).toHaveClass(/done/);
    await expect(page.getByRole('button', { name: 'Untick Flour', exact: true }))
      .toHaveAttribute('aria-pressed', 'true');
    await expect(h.clearTicked(page)).toBeEnabled();
  });

  test('ticked group is sorted by the same rule', async ({ page }) => {
    await seed(page);
    await h.tick(page, 'Flour');
    await h.tick(page, 'Eggs');
    await h.expectRows(page, ['Rice — 5000 g', 'apple — 6 pcs', 'Bread rolls — 1 pcs',
      'Milk — 1 pcs', 'Flour — 500 g', 'Eggs — 6 pcs']);
  });

  test('unticking moves the item back to its place', async ({ page }) => {
    await seed(page);
    await h.tick(page, 'Flour');
    await h.tick(page, 'Eggs');
    await h.untick(page, 'Flour');
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
    await expect(h.row(page, 'Flour')).not.toHaveClass(/done/);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
  });

  test('ticked state survives a reload', async ({ page }) => {
    await seed(page);
    await h.tick(page, 'Eggs');
    await page.reload();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
    await expect(page.getByRole('button', { name: 'Untick Eggs', exact: true }))
      .toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#list li.done')).toHaveCount(1);
    await expect(h.clearTicked(page)).toBeEnabled();
  });

  test('adding a duplicate of a ticked item highlights it and keeps it ticked', async ({ page }) => {
    await seed(page);
    await h.tick(page, 'Eggs');
    await h.add(page, 'eggs');
    await expect(h.message(page)).toHaveText(h.MSG.duplicate('Eggs'));
    await expect(h.row(page, 'Eggs')).toHaveClass(/highlight/);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
    await expect(h.rows(page)).toHaveCount(6);
  });
});

test.describe('Step 2 – Clear ticked with Confirm', () => {
  test('Confirm counts down 5 to 1; not pressed within 5 s clears nothing', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await page.clock.runFor(1000);
    await expect(h.clearTicked(page)).toHaveText('Confirm (4)');
    await page.clock.runFor(3000);
    await expect(h.clearTicked(page)).toHaveText('Confirm (1)');
    await page.clock.runFor(1000);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
    await expect(page.locator('#list li.done')).toHaveCount(3);
  });

  test('guard: a fast double click clears nothing and Confirm keeps counting', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page);
    await h.clearTicked(page).dblclick();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await expect(h.rows(page)).toHaveCount(6);
    await page.clock.runFor(5000);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
  });

  test('guard: a fast double tap (touch) clears nothing', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page);
    await h.clearTicked(page).tap();
    await h.clearTicked(page).tap();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await expect(h.rows(page)).toHaveCount(6);
  });

  test('guard: a tap after 0.6 s is ignored, a tap after 0.9 s confirms', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await page.clock.runFor(600);
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await expect(h.rows(page)).toHaveCount(6);
    await page.clock.runFor(300);
    await h.clearTicked(page).click();
    await expect(h.message(page)).toHaveText(h.MSG.cleared(3));
    await h.expectRows(page, AFTER_CLEAR);
  });

  test('a deliberate Confirm clears all ticked items', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await page.clock.runFor(1000);
    await h.clearTicked(page).click();
    await expect(h.message(page)).toHaveText(h.MSG.cleared(3));
    await h.expectRows(page, AFTER_CLEAR);
    await expect(page.locator('#list li.done')).toHaveCount(0);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.clearTicked(page)).toBeDisabled();
    await page.reload();
    await h.expectRows(page, AFTER_CLEAR);
    await expect(h.clearTicked(page)).toBeDisabled();
  });

  test('one cleared item uses the singular message', async ({ page }) => {
    await seed(page);
    await h.tick(page, 'Milk');
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await page.clock.runFor(1000);
    await h.clearTicked(page).click();
    await expect(h.message(page)).toHaveText(h.MSG.cleared(1));
    await expect(h.rows(page)).toHaveCount(5);
  });

  test('reload during the countdown clears nothing', async ({ page }) => {
    await seedThreeTicked(page);
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText(/^Confirm/);
    await page.reload();
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
    await expect(page.locator('#list li.done')).toHaveCount(3);
  });

  test('ticking during the countdown cancels the Confirm', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await h.tick(page, 'apple');
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
    await expect(page.locator('#list li.done')).toHaveCount(4);
    await page.clock.runFor(1000);
    await h.clearTicked(page).click(); // starts a new Confirm, does not clear
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await expect(h.rows(page)).toHaveCount(6);
  });

  test('unticking during the countdown cancels the Confirm', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await h.untick(page, 'Milk');
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(page.locator('#list li.done')).toHaveCount(2);
    await expect(h.rows(page)).toHaveCount(6);
  });

  test('Add during the countdown cancels the Confirm', async ({ page }) => {
    await seedThreeTicked(page);
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await h.add(page, 'Salt');
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(7);
    await expect(page.locator('#list li.done')).toHaveCount(3);
  });
});

test.describe('Step 2 – layout at 393 × 852', () => {
  test('tick buttons are at least 44 × 44 at the right edge', async ({ page }) => {
    await seed(page);
    const ticks = page.locator('#list li .tick');
    await expect(ticks).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      const box = await ticks.nth(i).boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeGreaterThan(393 - 16);
    }
  });

  test('Clear ticked and Confirm buttons are at least 44 × 44', async ({ page }) => {
    await seedThreeTicked(page);
    let box = await h.clearTicked(page).boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText(/^Confirm/);
    box = await h.clearTicked(page).boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});
