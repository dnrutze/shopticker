// Step 4: delete an item from the edit row (SPEC 69-75, G1-G7).
// Every negative check ("no message", "button not counting", "still 6 rows")
// runs on a frozen clock, so it cannot pass just because a message, highlight
// or Confirm ran out while Playwright retried.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const START = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
  'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']; // Eggs ticked
const WITHOUT_MILK = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
  'Bread rolls — 1 pcs', 'Eggs — 6 pcs'];
const LONG = 'Wholegrain spelt flour from the mill 123'; // 40 characters

// "Delete" turns into "Confirm (n)" while it waits; found by its place in the edit row.
const deleteButton = page => page.locator('#editRow')
  .getByRole('button', { name: /^(Delete|Confirm \(\d\))$/ });
const editLabel = page => page.getByText(/^Editing: /);
const doneRows = page => page.locator('#list li.done');

async function seed(page) {
  await h.add(page, 'Rice', 5000, 'g');
  await h.add(page, 'Flour', 500, 'g');
  await h.add(page, 'apple', 6, 'pcs');
  await h.add(page, 'Eggs', 6, 'pcs');
  await h.add(page, 'Bread rolls', 1, 'pcs');
  await h.add(page, 'Milk', 1, 'pcs');
  await h.tick(page, 'Eggs');
  await h.expectRows(page, START);
}

async function expectAddMode(page, unit) {
  await expect(h.addButton(page)).toBeVisible();
  await expect(h.saveButton(page)).toHaveCount(0);
  await expect(editLabel(page)).toHaveCount(0);
  await expect(deleteButton(page)).toHaveCount(0);
  await expect(page.locator('#list li.editing')).toHaveCount(0);
  await expect(h.nameField(page)).toHaveValue('');
  await expect(h.qtyField(page)).toHaveValue('');
  await expect(h.unitField(page)).toHaveValue(unit);
  await expect(h.nameField(page)).not.toBeFocused();
  await expect(h.qtyField(page)).not.toBeFocused();
}

// Starts the Delete Confirm on a frozen clock and moves past the 0.8 s guard.
async function armDelete(page) {
  await deleteButton(page).click();
  await expect(deleteButton(page)).toHaveText('Confirm (5)');
  await page.clock.runFor(1000);
}

async function expectSize44(locator) {
  const b = await locator.boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
}

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
});

test.describe('G1 – Delete in the edit row only', () => {
  test('the normal action row has no Delete button; its left slot is empty', async ({ page }) => {
    await seed(page);
    await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
    const slots = page.locator('#actions > *');
    await expect(slots).toHaveCount(3);
    await expect(slots.nth(0)).toHaveText('');
    await expect(slots.nth(1)).toHaveText('Clear ticked');
  });

  test('edit row: Delete left, "Editing: <name>" middle, Cancel right, buttons at least 44 × 44', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await expect(deleteButton(page)).toHaveText('Delete');
    await expect(page.getByText('Editing: Milk', { exact: true })).toBeVisible();
    const del = await deleteButton(page).boundingBox();
    const label = await page.getByText('Editing: Milk', { exact: true }).boundingBox();
    const cancel = await h.cancelButton(page).boundingBox();
    expect(del.x + del.width).toBeLessThanOrEqual(label.x + 0.5);
    expect(label.x + label.width).toBeLessThanOrEqual(cancel.x + 0.5);
    expect(cancel.x + cancel.width).toBeLessThanOrEqual(393);
    expect(del.x).toBeGreaterThanOrEqual(0);
    await expectSize44(deleteButton(page));
    await expectSize44(h.cancelButton(page));
    await expect(h.clearTicked(page)).toBeHidden();
  });

  test('a 40-character name fits: buttons keep their place and size, delete message is exact', async ({ page }) => {
    expect(LONG.length).toBe(40);
    await seed(page);
    await h.add(page, LONG, 2, 'pcs');
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs', `${LONG} — 2 pcs`,
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']);
    await h.edit(page, LONG);
    const label = page.getByText(`Editing: ${LONG}`, { exact: true });
    await expect(label).toBeAttached();
    const del = await deleteButton(page).boundingBox();
    const lab = await label.boundingBox();
    const cancel = await h.cancelButton(page).boundingBox();
    expect(del.x + del.width).toBeLessThanOrEqual(lab.x + 0.5);
    expect(lab.x + lab.width).toBeLessThanOrEqual(cancel.x + 0.5);
    expect(cancel.x + cancel.width).toBeLessThanOrEqual(393);
    await expectSize44(deleteButton(page));
    await expectSize44(h.cancelButton(page));
    await h.freezeClock(page);
    await armDelete(page);
    await expectSize44(deleteButton(page)); // "Confirm (4)"
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText(`${LONG} deleted.`);
    await h.expectRows(page, START);
  });
});

test.describe('G2 – Confirm pattern', () => {
  test('Delete turns into a red "Confirm (5)" that counts down to 1', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).click();
    await expect(deleteButton(page)).toHaveText('Confirm (5)');
    await expect(deleteButton(page)).toHaveClass(/confirming/);
    await expectSize44(deleteButton(page));
    await page.clock.runFor(1000);
    await expect(deleteButton(page)).toHaveText('Confirm (4)');
    await page.clock.runFor(3000);
    await expect(deleteButton(page)).toHaveText('Confirm (1)');
    await h.expectRows(page, START);
  });

  test('guard: a tap after 0.6 s is ignored, a tap after 0.9 s deletes', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).click();
    await page.clock.runFor(600);
    await deleteButton(page).click();
    await expect(deleteButton(page)).toHaveText('Confirm (5)');
    await h.expectRows(page, START);
    await page.clock.runFor(300);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
  });
});

test.describe('G3 – Confirm deletes the edited item', () => {
  test('unticked item: deleted, saved, editing ends, "<name> deleted."', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
    await expectAddMode(page, 'pcs');
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await page.reload();
    await h.expectRows(page, WITHOUT_MILK);
    await expect(doneRows(page)).toHaveCount(1);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
  });

  test('ticked item: deleted and saved; no ticked rows left', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Eggs');
    await h.freezeClock(page);
    await armDelete(page);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Eggs deleted.');
    const expected = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs'];
    await h.expectRows(page, expected);
    await expect(doneRows(page)).toHaveCount(0);
    await expect(h.clearTicked(page)).toBeDisabled();
    await expectAddMode(page, 'pcs');
    await page.reload();
    await h.expectRows(page, expected);
    await expect(doneRows(page)).toHaveCount(0);
  });

  test('unsaved changes are dropped; message uses the stored name; unit returns', async ({ page }) => {
    await seed(page);
    await h.unitField(page).selectOption('g');
    await h.edit(page, 'Milk');
    await h.nameField(page).fill('Oat milk');
    await h.qtyField(page).fill('3');
    await h.unitField(page).selectOption('ml');
    await h.freezeClock(page);
    await armDelete(page);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
    await expectAddMode(page, 'g');
    await page.reload();
    await h.expectRows(page, WITHOUT_MILK);
  });

  test('typed text that would be rejected does not block the delete', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.nameField(page).fill('');
    await h.qtyField(page).fill('0');
    await h.freezeClock(page);
    await armDelete(page);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
  });
});

test.describe('G4 – no Confirm within 5 s', () => {
  test('nothing deleted, editing continues, typed changes stay', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).click();
    await h.nameField(page).fill('Milky');
    await h.qtyField(page).fill('7');
    await expect(deleteButton(page)).toHaveText('Confirm (5)'); // typing does not cancel
    await expect(h.message(page)).toHaveText('');
    await page.clock.runFor(5000);
    await expect(deleteButton(page)).toHaveText('Delete');
    await expect(page.getByText('Editing: Milk', { exact: true })).toBeVisible();
    await expect(h.nameField(page)).toHaveValue('Milky');
    await expect(h.qtyField(page)).toHaveValue('7');
    await h.expectRows(page, START);
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'Milky — 7 pcs', 'apple — 6 pcs',
      'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
  });
});

test.describe('G5 – what cancels a pending Delete Confirm', () => {
  test('Save cancels it and saves; nothing is deleted later', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await h.qtyField(page).fill('2');
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
      'Milk — 2 pcs', 'Bread rolls — 1 pcs', 'Eggs — 6 pcs']);
    await expectAddMode(page, 'pcs');
    await page.clock.runFor(6000);
    await expect(h.rows(page)).toHaveCount(6);
    await h.edit(page, 'Milk');
    await expect(deleteButton(page)).toHaveText('Delete');
  });

  test('a rejected Save cancels it; editing continues', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await h.qtyField(page).fill('0');
    await h.qtyField(page).press('Enter');
    await expect(h.message(page)).toHaveText(h.MSG.badQty);
    await expect(deleteButton(page)).toHaveText('Delete');
    await expect(page.getByText('Editing: Milk', { exact: true })).toBeVisible();
    await expect(h.qtyField(page)).toHaveValue('0');
    await h.expectRows(page, START);
    // A new tap starts a new Confirm; it does not delete.
    await deleteButton(page).click();
    await expect(deleteButton(page)).toHaveText('Confirm (5)');
    await h.expectRows(page, START);
  });

  test('Cancel cancels it', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await h.cancelButton(page).click();
    await expectAddMode(page, 'pcs');
    await h.expectRows(page, START);
    await expect(h.message(page)).toHaveText('');
    await page.clock.runFor(6000);
    await h.expectRows(page, START);
    await h.edit(page, 'Milk');
    await expect(deleteButton(page)).toHaveText('Delete');
  });

  test('tapping another name cancels it; the new Delete deletes only the new item', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await h.edit(page, 'Flour');
    await expect(page.getByText('Editing: Flour', { exact: true })).toBeVisible();
    await expect(deleteButton(page)).toHaveText('Delete');
    await h.expectRows(page, START);
    await armDelete(page);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Flour deleted.');
    await h.expectRows(page, ['Rice — 5000 g', 'apple — 6 pcs', 'Bread rolls — 1 pcs',
      'Milk — 1 pcs', 'Eggs — 6 pcs']);
  });

  test('ticking or unticking any item cancels it; editing continues', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await h.tick(page, 'Flour');
    await expect(deleteButton(page)).toHaveText('Delete');
    await expect(page.getByText('Editing: Milk', { exact: true })).toBeVisible();
    await expect(h.rows(page)).toHaveCount(6);
    await armDelete(page);
    await h.untick(page, 'Eggs');
    await expect(deleteButton(page)).toHaveText('Delete');
    await expect(h.rows(page)).toHaveCount(6);
    await page.clock.runFor(6000);
    await h.expectRows(page, ['Rice — 5000 g', 'apple — 6 pcs', 'Eggs — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Flour — 500 g']);
  });

  test('a reload cancels it', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await deleteButton(page).click();
    await expect(deleteButton(page)).toHaveText(/^Confirm/);
    await page.reload();
    await h.expectRows(page, START);
    await expect(editLabel(page)).toHaveCount(0);
    await h.freezeClock(page);
    await page.clock.runFor(6000);
    await h.expectRows(page, START);
  });

  test('typing in the bar does not cancel it; Confirm still deletes the stored item', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).click();
    await h.nameField(page).fill('Milky');
    await page.keyboard.type(' typed');
    await expect(deleteButton(page)).toHaveText('Confirm (5)');
    await page.clock.runFor(1000);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
  });
});

test.describe('G6 – double taps', () => {
  test('a fast double click on Delete deletes nothing; Confirm keeps counting', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).dblclick();
    await expect(deleteButton(page)).toHaveText('Confirm (5)');
    await h.expectRows(page, START);
    await expect(h.message(page)).toHaveText('');
  });

  test('a fast double tap (touch) on Delete deletes nothing', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).tap();
    await deleteButton(page).tap();
    await expect(deleteButton(page)).toHaveText('Confirm (5)');
    await h.expectRows(page, START);
  });

  test('a double click on Confirm deletes one item and triggers nothing else', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    const b = await deleteButton(page).boundingBox();
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
    await expectAddMode(page, 'pcs');
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await expect(doneRows(page)).toHaveCount(1);
  });

  test('a double tap (touch) on Confirm deletes one item and triggers nothing else', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    const b = await deleteButton(page).boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await h.expectRows(page, WITHOUT_MILK);
    await expectAddMode(page, 'pcs');
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
  });
});

test.describe('G7 – deleting the last item', () => {
  test('the list shows "Your list is empty." and stays empty after a reload', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.expectRows(page, ['Milk — 1 pcs']);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await armDelete(page);
    await deleteButton(page).click();
    await expect(h.message(page)).toHaveText('Milk deleted.');
    await expect(h.rows(page)).toHaveCount(0);
    await expect(page.getByText('Your list is empty.')).toBeVisible();
    await expectAddMode(page, 'pcs');
    await page.reload();
    await expect(h.rows(page)).toHaveCount(0);
    await expect(page.getByText('Your list is empty.')).toBeVisible();
  });
});
