// Step 3 extras not covered by step3-edit.spec.js: E9 (SPEC 56), second half of
// E11 (SPEC 58) and E14 (SPEC 61).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const START = ['Rice — 5000 g', 'apple — 6 pcs', 'Milk — 1 pcs'];

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
  await h.add(page, 'Rice', 5000, 'g');
  await h.add(page, 'apple', 6, 'pcs');
  await h.add(page, 'Milk', 1, 'pcs');
  await h.expectRows(page, START);
});

async function expectNoFieldFocused(page) {
  await expect(h.nameField(page)).not.toBeFocused();
  await expect(h.qtyField(page)).not.toBeFocused();
  await expect(h.unitField(page)).not.toBeFocused();
}

test.describe('Step 3 extra – E9: Save without changes', () => {
  test('only leaves edit mode: no message, no highlight, storage unchanged', async ({ page }) => {
    const before = await h.readStorage(page, 'ShopTicker');
    await h.edit(page, 'Milk');
    await h.freezeClock(page); // stricter: nothing can time out while checks retry
    await h.saveButton(page).click();
    await expect(h.addButton(page)).toBeVisible();
    await expect(page.getByText(/^Editing: /)).toHaveCount(0);
    await h.expectRows(page, START);
    await expect(h.message(page)).toHaveText('');
    await expect(h.row(page, 'Milk')).not.toHaveClass(/highlight/);
    expect(await h.readStorage(page, 'ShopTicker')).toBe(before);
  });

  test('a name that only differs by outer spaces counts as unchanged', async ({ page }) => {
    const before = await h.readStorage(page, 'ShopTicker');
    await h.edit(page, 'Milk');
    await h.nameField(page).fill('  Milk  ');
    // Frozen clock: a wrongly shown message or highlight cannot fade away
    // while the retrying checks below wait.
    await h.freezeClock(page);
    await h.saveButton(page).click();
    // Edit mode has ended (not a rejected Save that stays in edit mode).
    await expect(h.addButton(page)).toBeVisible();
    await expect(h.saveButton(page)).toHaveCount(0);
    await expect(page.getByText(/^Editing: /)).toHaveCount(0);
    await expect(page.locator('#list li.editing')).toHaveCount(0);
    await h.expectRows(page, START);
    await expect(h.row(page, 'Milk')).not.toHaveClass(/highlight/);
    await expect(h.message(page)).toHaveText('');
    expect(await h.readStorage(page, 'ShopTicker')).toBe(before);
  });
});

test.describe('Step 3 extra – E11: tapping the same name', () => {
  test('does nothing and keeps the typed changes', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.nameField(page).fill('Milky');
    await h.qtyField(page).fill('7');
    await h.unitField(page).selectOption('ml');
    await h.edit(page, 'Milk');
    await expect(h.nameField(page)).toHaveValue('Milky');
    await expect(h.qtyField(page)).toHaveValue('7');
    await expect(h.unitField(page)).toHaveValue('ml');
    await expect(page.getByText('Editing: Milk', { exact: true })).toBeVisible();
    await expect(h.row(page, 'Milk')).toHaveClass(/editing/);
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Milky — 7 ml', 'apple — 6 pcs']);
  });
});

test.describe('Step 3 extra – E14: focus', () => {
  // Changed for SPEC 68 (F5): the cursor goes to the quantity field, value selected.
  test('starting an edit and switching to another item puts the cursor in the quantity field, value selected', async ({ page }) => {
    const selection = () => h.qtyField(page).evaluate(el => [el.selectionStart, el.selectionEnd]);
    await h.edit(page, 'Milk');
    await expect(h.qtyField(page)).toBeFocused();
    await expect.poll(selection).toEqual([0, 1]);
    await h.edit(page, 'apple');
    await expect(h.qtyField(page)).toBeFocused();
    await expect(h.nameField(page)).toHaveValue('apple');
    await expect.poll(selection).toEqual([0, 1]);
  });

  test('no field is focused after Save', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.qtyField(page).fill('2');
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'apple — 6 pcs', 'Milk — 2 pcs']);
    await expectNoFieldFocused(page);
  });

  test('no field is focused after Save with the Enter key', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.qtyField(page).fill('2');
    await h.qtyField(page).press('Enter');
    await h.expectRows(page, ['Rice — 5000 g', 'apple — 6 pcs', 'Milk — 2 pcs']);
    await expectNoFieldFocused(page);
  });

  test('no field is focused after Cancel', async ({ page }) => {
    await h.edit(page, 'Milk');
    await h.unitField(page).selectOption('g');
    await h.cancelButton(page).click();
    await h.expectRows(page, START);
    await expectNoFieldFocused(page);
  });
});
