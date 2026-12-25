// Step 3: edit an item (Build decisions 8, 19, 48-63). Written before the
// feature exists: these tests are expected to fail until Step 3 is built.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const editRowText = name => `Editing: ${name}`;

// Rice 5000 g, Flour 500 g, apple 6 pcs, Bread rolls 1 pcs, Milk 1 pcs, Eggs 6 pcs (ticked).
async function seed(page) {
  await h.add(page, 'Rice', 5000, 'g');
  await h.add(page, 'Flour', 500, 'g');
  await h.add(page, 'apple', 6, 'pcs');
  await h.add(page, 'Eggs', 6, 'pcs');
  await h.add(page, 'Bread rolls', 1, 'pcs');
  await h.add(page, 'Milk', 1, 'pcs');
  await h.tick(page, 'Eggs');
  await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
    'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
  await expect(h.unitField(page)).toHaveValue('pcs');
}

async function expectAddMode(page, unit) {
  await expect(h.addButton(page)).toBeVisible();
  await expect(h.saveButton(page)).toHaveCount(0);
  await expect(page.getByText(/^Editing: /)).toHaveCount(0);
  await expect(h.clearTicked(page)).toBeVisible();
  await expect(h.nameField(page)).toHaveValue('');
  await expect(h.qtyField(page)).toHaveValue('');
  await expect(h.unitField(page)).toHaveValue(unit);
  await expect(page.locator('#list li.editing')).toHaveCount(0);
}

async function saveEdit(page, { name, qty, unit } = {}) {
  if (name !== undefined) await h.nameField(page).fill(name);
  if (qty !== undefined) await h.qtyField(page).fill(String(qty));
  if (unit !== undefined) await h.unitField(page).selectOption(unit);
  await h.saveButton(page).click();
}

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
  await seed(page);
});

test.describe('Step 3 – edit an item', () => {
  test('check 1: tapping a name starts edit mode with the item in the bar', async ({ page }) => {
    await h.edit(page, 'Milk');
    await expect(h.nameField(page)).toHaveValue('Milk');
    await expect(h.qtyField(page)).toHaveValue('1');
    await expect(h.unitField(page)).toHaveValue('pcs');
    await expect(h.saveButton(page)).toBeVisible();
    await expect(h.addButton(page)).toHaveCount(0);
    await expect(page.getByText(editRowText('Milk'), { exact: true })).toBeVisible();
    await expect(h.cancelButton(page)).toBeVisible();
    await expect(h.clearTicked(page)).toBeHidden();
    await expect(h.row(page, 'Milk')).toHaveClass(/editing/);
    await expect(h.qtyField(page)).toBeFocused(); // SPEC 68 (F5)
    await expect.poll(() => h.qtyField(page).evaluate(el => [el.selectionStart, el.selectionEnd]))
      .toEqual([0, 1]);
    await expect(h.rows(page)).toHaveCount(6);
  });

  test('check 2: saving a new quantity and unit re-sorts and returns to add mode', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await saveEdit(page, { qty: 3, unit: 'ml' });
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Milk — 3 ml', 'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
    await expect(h.row(page, 'Milk')).toHaveClass(/highlight/);
    await expect(h.message(page)).toHaveText('');
    await expectAddMode(page, 'pcs');
    await expect(h.nameField(page)).not.toBeFocused();
  });

  test('check 3: renaming to an existing name is rejected; Cancel keeps the item', async ({ page }) => {
    await h.edit(page, 'Milk');
    await saveEdit(page, { qty: 3, unit: 'ml' });
    await h.edit(page, 'Milk');
    await saveEdit(page, { name: 'eggs' });
    await expect(h.message(page)).toHaveText(h.MSG.duplicate('Eggs'));
    await expect(h.row(page, 'Eggs')).toHaveClass(/highlight/);
    await expect(h.saveButton(page)).toBeVisible();
    await expect(h.nameField(page)).toHaveValue('eggs');
    await h.cancelButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Milk — 3 ml', 'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
    await expectAddMode(page, 'pcs');
  });

  test('check 4: the same item with new capitals is allowed', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await saveEdit(page, { name: 'MILK' });
    await expect(h.message(page)).toHaveText('');
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'MILK — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('check 5: an edited name is trimmed and double spaces become one', async ({ page }) => {
    await h.edit(page, 'Bread rolls');
    await saveEdit(page, { name: '  Brown   bread  ' });
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Brown bread — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('check 6: quantities 0, 5001 and 2.5 are rejected in edit mode; 5000 is saved', async ({ page }) => {
    await h.edit(page, 'Milk');
    for (const bad of ['0', '5001', '2.5']) {
      await saveEdit(page, { qty: bad });
      await expect(h.message(page)).toHaveText(h.MSG.badQty);
      await expect(h.saveButton(page)).toBeVisible();
      await expect(h.qtyField(page)).toHaveValue(bad);
    }
    await saveEdit(page, { qty: 5000 });
    await h.expectRows(page, ['Milk — 5000 pcs', 'Rice — 5000 g', 'Flour — 500 g',
      'apple — 6 pcs', 'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('check 7: an empty name is rejected; Cancel keeps the item', async ({ page }) => {
    await h.edit(page, 'apple');
    await saveEdit(page, { name: '' });
    await expect(h.message(page)).toHaveText(h.MSG.emptyName);
    await expect(h.saveButton(page)).toBeVisible();
    await h.cancelButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('check 8: an empty quantity field saves 1', async ({ page }) => {
    await h.edit(page, 'apple');
    await saveEdit(page, { qty: '' });
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 1 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('check 9: a ticked item can be edited and stays ticked', async ({ page }) => {
    await h.edit(page, 'Eggs');
    await saveEdit(page, { qty: 12 });
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 12 pcs']);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
  });

  test('check 10: Cancel drops all changes', async ({ page }) => {
    await h.edit(page, 'Flour');
    await h.nameField(page).fill('Sugar');
    await h.qtyField(page).fill('250');
    await h.cancelButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
    await expectAddMode(page, 'pcs');
    await expect(h.nameField(page)).not.toBeFocused();
  });

  test('check 11: after an edit the unit returns to the one used before', async ({ page }) => {
    await h.add(page, 'Salt', undefined, 'g');
    await h.edit(page, 'Salt');
    await saveEdit(page, { unit: 'ml' });
    await expect(h.unitField(page)).toHaveValue('g');
    await h.add(page, 'Pepper');
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Pepper — 1 g', 'Salt — 1 ml', 'Eggs — 6 pcs']);
  });

  test('check 12: Enter saves in edit mode', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.qtyField(page).fill('2');
    await h.qtyField(page).press('Enter');
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Milk — 2 pcs', 'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
    await expectAddMode(page, 'pcs');
  });

  test('check 13: tapping another name switches the edit and drops unsaved changes', async ({ page }) => {
    await h.edit(page, 'Rice');
    await h.qtyField(page).fill('1');
    await h.edit(page, 'Flour');
    await expect(h.nameField(page)).toHaveValue('Flour');
    await expect(h.qtyField(page)).toHaveValue('500');
    await expect(h.unitField(page)).toHaveValue('g');
    await expect(page.getByText(editRowText('Flour'), { exact: true })).toBeVisible();
    await expect(h.row(page, 'Flour')).toHaveClass(/editing/);
    await expect(h.row(page, 'Rice')).not.toHaveClass(/editing/);
    await h.cancelButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('check 14: a reload during an edit saves nothing and opens in add mode', async ({ page }) => {
    await h.edit(page, 'Flour');
    await expect(h.saveButton(page)).toBeVisible();
    await h.qtyField(page).fill('100');
    await page.reload();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
    await expectAddMode(page, 'pcs');
  });

  test('check 15: edits survive a reload', async ({ page }) => {
    await h.edit(page, 'Milk');
    await saveEdit(page, { name: 'MILK', qty: 5000, unit: 'ml' });
    await h.edit(page, 'Bread rolls');
    await saveEdit(page, { name: 'Brown bread' });
    await h.edit(page, 'apple');
    await saveEdit(page, { qty: '' });
    await h.edit(page, 'Eggs');
    await saveEdit(page, { qty: 12 });
    await h.add(page, 'Salt', undefined, 'g');
    await h.edit(page, 'Salt');
    await saveEdit(page, { unit: 'ml' });
    await h.add(page, 'Pepper');
    await h.edit(page, 'Pepper');
    await saveEdit(page, { qty: 2 });
    const expected = ['MILK — 5000 ml', 'Rice — 5000 g', 'Flour — 500 g', 'Pepper — 2 g',
      'apple — 1 pcs', 'Brown bread — 1 pcs', 'Salt — 1 ml', 'Eggs — 12 pcs'];
    await h.expectRows(page, expected);
    await page.reload();
    await h.expectRows(page, expected);
    await expect(page.locator('#list li.done')).toHaveCount(1);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
  });

  test('check 16: starting an edit cancels a pending Clear ticked Confirm', async ({ page }) => {
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await h.edit(page, 'Flour');
    await expect(page.getByText(editRowText('Flour'), { exact: true })).toBeVisible();
    // Stricter: already cancelled when the edit starts (the action row is hidden
    // now), not only after Cancel, which also cancels a Confirm since Step 4.
    await expect(page.locator('#actions').getByRole('button',
      { name: 'Clear ticked', exact: true, includeHidden: true })).toHaveCount(1);
    await h.cancelButton(page).click();
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
    await expect(page.locator('#list li.done')).toHaveCount(1);
  });

  test('check 17: HTML in an edited name is shown literally', async ({ page }) => {
    await h.edit(page, 'Milk');
    await saveEdit(page, { name: '<i>Milk</i>' });
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      '<i>Milk</i> — 1 pcs', 'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
    await expect(page.locator('#list i')).toHaveCount(0);
  });

  test('check 18: in edit mode the name area, Cancel and Save are at least 44 × 44; Save at the right end', async ({ page }) => {
    await h.edit(page, 'Milk');
    const targets = [
      page.getByRole('button', { name: 'Edit Milk', exact: true }),
      h.cancelButton(page),
      h.saveButton(page),
    ];
    for (const loc of targets) {
      const box = await loc.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const save = await h.saveButton(page).boundingBox();
    const unit = await h.unitField(page).boundingBox();
    expect(save.x).toBeGreaterThan(unit.x);
    expect(save.x + save.width).toBeGreaterThan(393 - 16);
  });

  test('ticking the item while editing, then saving, keeps both the tick and the edit', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.qtyField(page).fill('3');
    await h.tick(page, 'Milk');
    await expect(h.saveButton(page)).toBeVisible();
    await expect(h.qtyField(page)).toHaveValue('3');
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Eggs — 6 pcs', 'Milk — 3 pcs']);
    await expect(h.row(page, 'Milk')).toHaveClass(/done/);
    await page.reload();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Eggs — 6 pcs', 'Milk — 3 pcs']);
    await expect(h.row(page, 'Milk')).toHaveClass(/done/);
  });

  test('E16: a double click on Cancel never starts or confirms Clear ticked', async ({ page }) => {
    await h.edit(page, 'Milk');
    const box = await h.cancelButton(page).boundingBox();
    await h.freezeClock(page);
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await page.clock.runFor(1000);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
    await expect(page.locator('#list li.done')).toHaveCount(1);
    await expect(h.message(page)).toHaveText('');
  });

  test('E16: a double tap (touch) on Cancel never starts or confirms Clear ticked', async ({ page }) => {
    await h.edit(page, 'Milk');
    const box = await h.cancelButton(page).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await h.freezeClock(page);
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await page.clock.runFor(1000);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(h.rows(page)).toHaveCount(6);
    await expect(page.locator('#list li.done')).toHaveCount(1);
  });
});
