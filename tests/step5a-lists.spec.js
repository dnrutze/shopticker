// Step 5a: Lists panel, Save, Load, Clear list, bottom-part guard, storage of
// saved lists, and visibly red Confirm buttons (SPEC 77-85).
// Every check that something did NOT happen runs on a frozen clock, so it
// cannot pass just because a message, highlight or Confirm ran out.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const RED = 'rgb(198, 40, 40)';
const WHITE = 'rgb(255, 255, 255)';
const START = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs',
  'Bread rolls — 1 pcs', 'Milk — 1 pcs', 'Eggs — 6 pcs']; // Eggs ticked
const MSG = {
  saved: n => `Saved as ${n}.`,
  loaded: n => `${n} loaded.`,
  cleared: 'List cleared.',
  noName: 'Please enter a list name.',
  emptyList: 'Your list is empty — nothing to save.',
  full: 'You already have 3 saved lists. Delete one, or use an existing name to replace it.',
  savedUnreadable: 'Saved lists could not be read — a backup was kept.',
};

// ----- Locators -----
const panel = page => page.locator('#panel');
const listsButton = page => page.locator('#actions').getByRole('button', { name: 'Lists', exact: true });
const listName = page => page.getByLabel('List name');
const panelSave = page => panel(page).getByRole('button', { name: /^(Save|Confirm \(\d\))$/ });
const closeButton = page => panel(page).getByRole('button', { name: 'Close', exact: true });
const clearList = page => panel(page).getByRole('button', { name: /^(Clear list|Confirm \(\d\))$/ });
const savedNames = page => panel(page).locator('#savedLists li .savedName');
const noSaved = page => panel(page).getByText('No saved lists.', { exact: true });
const deleteButton = page => page.locator('#editRow').getByRole('button', { name: /^(Delete|Confirm \(\d\))$/ });

function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
const loadButton = (page, name) => panel(page).locator('#savedLists li')
  .filter({ has: page.locator('.savedName', { hasText: new RegExp('^' + escapeRegExp(name) + ' · ') }) })
  .getByRole('button', { name: /^(Load|Confirm \(\d\))$/ });

// ----- Actions -----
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

// Opens the panel and waits past the 0.5 s bottom-part guard.
async function openLists(page) {
  await listsButton(page).click();
  await expect(panel(page)).toBeVisible();
  await page.clock.runFor(900);
}

async function closeLists(page) {
  await closeButton(page).click();
  await expect(panel(page)).toBeHidden();
  await page.clock.runFor(900);
}

async function saveAs(page, name) {
  await listName(page).fill(name);
  await panelSave(page).click();
}

async function expectRed(locator) {
  await expect(locator).toHaveText(/^Confirm \(\d\)$/);
  await expect(locator).toHaveCSS('background-color', RED);
  await expect(locator).toHaveCSS('color', WHITE);
}

async function expectSize44(locator) {
  const b = await locator.boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
}

async function center(locator) {
  const b = await locator.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
});

// ===================================================================
test.describe('Confirm buttons are visibly red', () => {
  test('Clear ticked Confirm is red with white text', async ({ page }) => {
    await seed(page);
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await expectRed(h.clearTicked(page));
  });

  test('Delete Confirm in the edit row is red with white text', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await deleteButton(page).click();
    await expectRed(deleteButton(page));
  });

  test('overwrite Save Confirm in the panel is red with white text', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await h.freezeClock(page);
    await saveAs(page, 'weekly');
    await expectRed(panelSave(page));
  });

  test('Clear list Confirm is red with white text', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await h.freezeClock(page);
    await clearList(page).click();
    await expectRed(clearList(page));
  });

  test('Load Confirm is red with white text', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.add(page, 'Tea');
    await openLists(page);
    await h.freezeClock(page);
    await loadButton(page, 'Weekly').click();
    await expectRed(loadButton(page, 'Weekly'));
  });
});

// ===================================================================
test.describe('Panel', () => {
  test('Lists is in the right slot; the panel replaces action row and input bar; Close returns', async ({ page }) => {
    await seed(page);
    await expect(page.locator('#actions > *').nth(2)).toHaveText('Lists');
    await openLists(page);
    await expect(page.locator('#actions')).toBeHidden();
    await expect(h.nameField(page)).toBeHidden();
    await expect(h.addButton(page)).toHaveCount(0);
    await expect(noSaved(page)).toBeVisible();
    await expect(listName(page)).toHaveValue('');
    await expect(listName(page)).not.toBeFocused();
    await h.expectRows(page, START);
    await closeLists(page);
    await expect(page.locator('#actions')).toBeVisible();
    await expect(h.addButton(page)).toBeVisible();
  });

  test('opening the panel cancels a pending Clear ticked Confirm', async ({ page }) => {
    await seed(page);
    await h.freezeClock(page);
    await h.clearTicked(page).click();
    await expect(h.clearTicked(page)).toHaveText('Confirm (5)');
    await listsButton(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(page.locator('#actions').getByRole('button',
      { name: 'Clear ticked', exact: true, includeHidden: true })).toHaveCount(1);
    await page.clock.runFor(900);
    await closeLists(page);
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await h.expectRows(page, START);
  });

  test('tapping an item name while the panel is open closes it and starts the edit', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await h.edit(page, 'Milk');
    await expect(panel(page)).toBeHidden();
    await expect(page.getByText('Editing: Milk', { exact: true })).toBeVisible();
    await expect(h.saveButton(page)).toBeVisible();
  });

  test('panel controls are at least 44 × 44', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    for (const loc of [loadButton(page, 'Weekly'), clearList(page), closeButton(page),
      panelSave(page), listName(page)]) {
      await expectSize44(loc);
    }
  });
});

// ===================================================================
test.describe('Save', () => {
  test('a new name is saved; the panel stays open and the field is emptied', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await expect(h.message(page)).toHaveText(MSG.saved('Weekly'));
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
    await expect(listName(page)).toHaveValue('');
    await expect(panel(page)).toBeVisible();
    await h.expectRows(page, START);
  });

  test('Enter in the list-name field saves', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await listName(page).fill('Weekly');
    await listName(page).press('Enter');
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
  });

  test('an empty or blank list name is rejected', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await h.freezeClock(page);
    await saveAs(page, '');
    await expect(h.message(page)).toHaveText(MSG.noName);
    await saveAs(page, '    ');
    await expect(h.message(page)).toHaveText(MSG.noName);
    await expect(noSaved(page)).toBeVisible();
    await expect(savedNames(page)).toHaveCount(0);
  });

  test('the list-name field stops at 20 characters', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await listName(page).focus();
    await page.keyboard.insertText('Weekly shop list 0012345');
    await expect(listName(page)).toHaveValue('Weekly shop list 001');
    await panelSave(page).click();
    await expect(savedNames(page)).toHaveText(['Weekly shop list 001 · 6 items']);
  });

  test('saving an empty list is refused', async ({ page }) => {
    await openLists(page);
    await h.freezeClock(page);
    await saveAs(page, 'Weekly');
    await expect(h.message(page)).toHaveText(MSG.emptyList);
    await expect(noSaved(page)).toBeVisible();
  });

  test('an existing name (other case) needs Confirm; without it nothing is overwritten', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.add(page, 'Tea');
    await openLists(page);
    await h.freezeClock(page);
    await saveAs(page, 'weekly');
    await expect(panelSave(page)).toHaveText('Confirm (5)');
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
    await page.clock.runFor(5000);
    await expect(panelSave(page)).toHaveText('Save');
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
    await expect(h.message(page)).toHaveText('');
  });

  test('Confirm overwrites and keeps the original spelling', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.add(page, 'Tea');
    await openLists(page);
    await h.freezeClock(page);
    await saveAs(page, 'WEEKLY');
    await page.clock.runFor(1000);
    await panelSave(page).click();
    await expect(h.message(page)).toHaveText(MSG.saved('Weekly'));
    await expect(savedNames(page)).toHaveText(['Weekly · 7 items']);
  });

  test('a double click on the overwrite Save does not overwrite', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.add(page, 'Tea');
    await openLists(page);
    await listName(page).fill('weekly');
    await h.freezeClock(page);
    await panelSave(page).dblclick();
    await expect(panelSave(page)).toHaveText('Confirm (5)');
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
  });

  test('typing in the list-name field cancels a pending overwrite Confirm', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await h.freezeClock(page);
    await saveAs(page, 'weekly');
    await expect(panelSave(page)).toHaveText('Confirm (5)');
    await listName(page).press('End');
    await page.keyboard.type('x');
    await expect(panelSave(page)).toHaveText('Save');
    await expect(listName(page)).toHaveValue('weeklyx');
  });

  test('saved lists are sorted A–Z; a 4th new name is refused; overwriting still works with 3', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await saveAs(page, 'apple run');
    await saveAs(page, 'Party');
    await expect(savedNames(page)).toHaveText(['apple run · 6 items', 'Party · 6 items', 'Weekly · 6 items']);
    await h.freezeClock(page);
    await saveAs(page, 'Fourth');
    await expect(h.message(page)).toHaveText(MSG.full);
    await expect(savedNames(page)).toHaveText(['apple run · 6 items', 'Party · 6 items', 'Weekly · 6 items']);
    await saveAs(page, 'party');
    await expect(panelSave(page)).toHaveText('Confirm (5)');
    await page.clock.runFor(1000);
    await panelSave(page).click();
    await expect(h.message(page)).toHaveText(MSG.saved('Party'));
    await expect(savedNames(page)).toHaveCount(3);
  });
});

// ===================================================================
test.describe('Load', () => {
  test('Load restores names, amounts, units, ticks and order, and survives a reload', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await h.freezeClock(page);
    await clearList(page).click();
    await page.clock.runFor(1000);
    await clearList(page).click();
    await expect(h.rows(page)).toHaveCount(0);
    await page.clock.runFor(900);
    await openLists(page);
    await loadButton(page, 'Weekly').click(); // current list empty: no Confirm
    await expect(h.message(page)).toHaveText(MSG.loaded('Weekly'));
    await expect(panel(page)).toBeHidden();
    await h.expectRows(page, START);
    await expect(page.locator('#list li.done')).toHaveCount(1);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
    await page.reload();
    await h.expectRows(page, START);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
    await openLists(page);
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
  });

  test('L5: current list differs from every saved list: Load needs Confirm', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.add(page, 'Tea');
    await openLists(page);
    await h.freezeClock(page);
    await loadButton(page, 'Weekly').click();
    await expect(loadButton(page, 'Weekly')).toHaveText('Confirm (5)');
    await expect(h.rows(page)).toHaveCount(7);
    await page.clock.runFor(5000);
    await expect(loadButton(page, 'Weekly')).toHaveText('Load');
    await expect(h.rows(page)).toHaveCount(7);
    await expect(panel(page)).toBeVisible();
    await expect(h.message(page)).toHaveText('');
    await loadButton(page, 'Weekly').click();
    await page.clock.runFor(1000);
    await loadButton(page, 'Weekly').click();
    await expect(h.message(page)).toHaveText(MSG.loaded('Weekly'));
    await h.expectRows(page, START);
  });

  test('L5: current list equals a saved list except for ticks: Load is immediate and restores ticks', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.untick(page, 'Eggs');
    await h.tick(page, 'Milk');
    await openLists(page);
    await h.freezeClock(page);
    await loadButton(page, 'Weekly').click();
    await expect(h.message(page)).toHaveText(MSG.loaded('Weekly'));
    await h.expectRows(page, START);
    await expect(h.row(page, 'Eggs')).toHaveClass(/done/);
    await expect(h.row(page, 'Milk')).not.toHaveClass(/done/);
  });

  test('L5: current list equals another saved list: Load is immediate', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.add(page, 'Tea');
    await openLists(page);
    await saveAs(page, 'Party');
    await h.freezeClock(page);
    await loadButton(page, 'Weekly').click();
    await expect(h.message(page)).toHaveText(MSG.loaded('Weekly'));
    await h.expectRows(page, START);
  });

  test('a double click on Load loads once and triggers nothing in the action row', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await closeLists(page);
    await h.tick(page, 'Milk');
    await openLists(page);
    await h.freezeClock(page);
    const [x, y] = await center(loadButton(page, 'Weekly'));
    await page.mouse.dblclick(x, y);
    await expect(h.message(page)).toHaveText(MSG.loaded('Weekly'));
    await expect(panel(page)).toBeHidden();
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
    await h.expectRows(page, START);
  });
});

// ===================================================================
test.describe('Clear list', () => {
  test('greyed out when the current list is empty', async ({ page }) => {
    await openLists(page);
    await expect(clearList(page)).toBeDisabled();
  });

  test('needs Confirm; without it nothing is cleared; Confirm clears only the current list', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await h.freezeClock(page);
    await clearList(page).click();
    await expect(clearList(page)).toHaveText('Confirm (5)');
    await page.clock.runFor(5000);
    await expect(clearList(page)).toHaveText('Clear list');
    await h.expectRows(page, START);
    await clearList(page).click();
    await page.clock.runFor(1000);
    await clearList(page).click();
    await expect(h.message(page)).toHaveText(MSG.cleared);
    await expect(h.rows(page)).toHaveCount(0);
    await expect(page.getByText('Your list is empty.')).toBeVisible();
    await expect(panel(page)).toBeHidden();
    await page.reload();
    await expect(h.rows(page)).toHaveCount(0);
    await openLists(page);
    await expect(savedNames(page)).toHaveText(['Weekly · 6 items']);
  });

  test('done when: make a list, save it, clear it, load it by its name', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await saveAs(page, 'Weekly');
    await h.freezeClock(page);
    await clearList(page).click();
    await page.clock.runFor(1000);
    await clearList(page).click();
    await expect(h.rows(page)).toHaveCount(0);
    await page.clock.runFor(900);
    await openLists(page);
    await loadButton(page, 'Weekly').click();
    await h.expectRows(page, START);
  });
});

// ===================================================================
test.describe('L2 – bottom-part guard', () => {
  test('a double click on edit Cancel does not open Lists', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    const [x, y] = await center(h.cancelButton(page));
    await page.mouse.dblclick(x, y);
    await expect(page.locator('#actions')).toBeVisible();
    await expect(panel(page)).toBeHidden();
    await page.clock.runFor(900);
    await listsButton(page).click();
    await expect(panel(page)).toBeVisible();
  });

  test('a double click on Lists triggers no panel button', async ({ page }) => {
    await seed(page);
    await h.freezeClock(page);
    const [x, y] = await center(listsButton(page));
    await page.mouse.dblclick(x, y);
    await expect(panel(page)).toBeVisible();
    await expect(clearList(page)).toHaveText('Clear list');
    await expect(h.message(page)).toHaveText('');
    await h.expectRows(page, START);
  });

  test('a double tap (touch) on Lists triggers no panel button', async ({ page }) => {
    await seed(page);
    await h.freezeClock(page);
    const [x, y] = await center(listsButton(page));
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(panel(page)).toBeVisible();
    await expect(clearList(page)).toHaveText('Clear list');
  });

  test('a double click on Close triggers nothing in the action row', async ({ page }) => {
    await seed(page);
    await openLists(page);
    await h.freezeClock(page);
    const [x, y] = await center(closeButton(page));
    await page.mouse.dblclick(x, y);
    await expect(panel(page)).toBeHidden();
    await expect(page.locator('#actions')).toBeVisible();
    await expect(h.clearTicked(page)).toHaveText('Clear ticked');
  });

  test('Save in the input bar (a tap) starts the guard; it ends after 0.5 s', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.qtyField(page).fill('2');
    await h.freezeClock(page);
    await h.saveButton(page).click();
    await listsButton(page).click();
    await expect(panel(page)).toBeHidden();
    await page.clock.runFor(900);
    await listsButton(page).click();
    await expect(panel(page)).toBeVisible();
  });

  test('tapping an item name does not start the guard', async ({ page }) => {
    await seed(page);
    await h.freezeClock(page);
    await h.edit(page, 'Milk');
    await h.cancelButton(page).click();
    await expect(page.getByText(/^Editing: /)).toHaveCount(0);
    await expect(h.addButton(page)).toBeVisible();
  });

  test('the guard never blocks the input bar or the list rows', async ({ page }) => {
    await seed(page);
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await h.cancelButton(page).click(); // starts the guard
    await h.tick(page, 'Rice');
    await expect(h.row(page, 'Rice')).toHaveClass(/done/);
    await h.add(page, 'Salt');
    await expect(h.rows(page)).toHaveCount(7);
    await h.edit(page, 'Flour');
    await expect(page.getByText('Editing: Flour', { exact: true })).toBeVisible();
  });
});

// ===================================================================
test.describe('Storage of saved lists', () => {
  const item = (name, qty, unit, ticked = false) => ({ name, qty, unit, ticked });
  const GOOD_CURRENT = [item('Milk', 1, 'pcs'), item('Rice', 500, 'g', true)];

  test('old data without "saved" and with saved: [] still loads and can be saved to', async ({ page }) => {
    for (const data of [
      { version: 1, current: GOOD_CURRENT },
      { version: 1, current: GOOD_CURRENT, saved: [] },
    ]) {
      await h.writeStorage(page, 'ShopTicker', JSON.stringify(data));
      await page.reload();
      await h.expectRows(page, ['Milk — 1 pcs', 'Rice — 500 g']); // Rice is ticked
      await expect(h.row(page, 'Rice')).toHaveClass(/done/);
      await expect(h.message(page)).toHaveText('');
      await openLists(page);
      await expect(noSaved(page)).toBeVisible();
      await saveAs(page, 'Old');
      await expect(savedNames(page)).toHaveText(['Old · 2 items']);
      await page.reload();
      await openLists(page);
      await expect(savedNames(page)).toHaveText(['Old · 2 items']);
    }
  });

  test('unreadable saved lists keep the good current list and make a backup', async ({ page }) => {
    const badSaved = [
      'oops',
      [{ name: 'Weekly', items: [item('Rice', 9999, 'g')] }],
      [{ name: '', items: [] }],
      [{ name: 'This name is far too long', items: [] }],
      [{ name: 'A', items: [] }, { name: 'a', items: [] }],
      [{ name: 'A', items: [] }, { name: 'B', items: [] }, { name: 'C', items: [] }, { name: 'D', items: [] }],
    ];
    for (const saved of badSaved) {
      const text = JSON.stringify({ version: 1, current: GOOD_CURRENT, saved });
      await h.writeStorage(page, 'ShopTicker', text);
      await h.writeStorage(page, 'ShopTicker-backup', 'old');
      await page.reload();
      await h.expectRows(page, ['Milk — 1 pcs', 'Rice — 500 g']); // Rice is ticked
      await expect(h.message(page)).toHaveText(MSG.savedUnreadable);
      expect(await h.readStorage(page, 'ShopTicker-backup')).toBe(text);
      expect(await h.readStorage(page, 'ShopTicker')).toBe(text);
      await openLists(page);
      await expect(noSaved(page)).toBeVisible();
      await closeLists(page);
    }
    // The next change writes good data and removes the message.
    await h.tick(page, 'Milk');
    await expect(h.message(page)).toHaveText('');
    const stored = JSON.parse(await h.readStorage(page, 'ShopTicker'));
    expect(stored.saved).toEqual([]);
    expect(stored.current.length).toBe(2);
  });

  test('an unreadable current list still counts as unreadable (SPEC 15)', async ({ page }) => {
    const text = JSON.stringify({ version: 1, current: [item('Rice', 9999, 'g')],
      saved: [{ name: 'Weekly', items: GOOD_CURRENT }] });
    await h.writeStorage(page, 'ShopTicker', text);
    await page.reload();
    await expect(h.message(page)).toHaveText(h.MSG.unreadable);
    await expect(h.rows(page)).toHaveCount(0);
    expect(await h.readStorage(page, 'ShopTicker-backup')).toBe(text);
  });
});

// ===================================================================
test.describe('L4 – panel fits 365 px with the keyboard open', () => {
  test('3 saved lists with 20-character names: name field, Save, Close and a list row visible', async ({ page }) => {
    const VISIBLE = 365;
    await page.addInitScript(kb => {
      const vv = new EventTarget();
      let open = false;
      Object.defineProperties(vv, {
        width: { get: () => window.innerWidth },
        height: { get: () => (open ? window.innerHeight - kb : window.innerHeight) },
        offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 },
        pageTop: { get: () => window.scrollY }, pageLeft: { get: () => window.scrollX },
        scale: { get: () => 1 },
      });
      Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
      const isField = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT');
      const keepsOpen = el => isField(el) || (!!el && el.tagName === 'BUTTON');
      const set = v => { if (open !== v) { open = v; vv.dispatchEvent(new Event('resize')); } };
      document.addEventListener('focusin', e => { if (isField(e.target)) set(true); });
      document.addEventListener('focusout', e => { if (!keepsOpen(e.relatedTarget)) set(false); });
    }, 852 - VISIBLE);
    await page.reload();
    await seed(page);
    await openLists(page);
    for (const n of ['Weekly shop list 001', 'Weekly shop list 002', 'Weekly shop list 003']) {
      expect(n.length).toBe(20);
      await saveAs(page, n);
    }
    await expect(savedNames(page)).toHaveCount(3);
    await listName(page).click(); // keyboard opens
    await expect.poll(() => page.evaluate(() => window.visualViewport.height)).toBe(VISIBLE);
    const inside = async loc => {
      const b = await loc.boundingBox();
      return b && b.y >= -0.5 && b.y + b.height <= VISIBLE + 0.5;
    };
    await expect.poll(() => inside(listName(page))).toBe(true);
    expect(await inside(panelSave(page))).toBe(true);
    expect(await inside(closeButton(page))).toBe(true);
    const firstLoad = loadButton(page, 'Weekly shop list 001');
    expect(await inside(firstLoad)).toBe(true);
    const loadBox = await firstLoad.boundingBox();
    const closeBox = await closeButton(page).boundingBox();
    expect(loadBox.y + loadBox.height).toBeLessThanOrEqual(closeBox.y + 0.5);
    for (const loc of [firstLoad, clearList(page), closeButton(page), panelSave(page)]) {
      await expectSize44(loc);
    }
  });
});
