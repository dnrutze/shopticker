// Step 5b: deleting saved lists, no 4th list, bottom-part guard 0.5 s
// (SPEC 80, 83, 86-88). Every check that something did NOT happen runs on a
// frozen clock, so it cannot pass just because a message or Confirm ran out.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const RED = 'rgb(198, 40, 40)';
const WHITE = 'rgb(255, 255, 255)';
const FULL = 'You already have 3 saved lists. Delete one, or use an existing name to replace it.';
// The current list after threeLists(): 8 items, Eggs ticked.
const CURRENT = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs', 'Bread rolls — 1 pcs',
  'Milk — 1 pcs', 'Salt — 1 pcs', 'Tea — 1 pcs', 'Eggs — 6 pcs'];
const THREE = ['Camping · 8 items', 'Party · 7 items', 'Weekly · 6 items'];

// ----- Locators -----
const panel = page => page.locator('#panel');
const listsButton = page => page.locator('#actions').getByRole('button', { name: 'Lists', exact: true });
const listName = page => page.getByLabel('List name');
const panelSave = page => panel(page).getByRole('button', { name: /^(Save|Confirm \(\d\))$/ });
const closeButton = page => panel(page).getByRole('button', { name: 'Close', exact: true });
const clearList = page => page.locator('#clearListBtn');
const savedNames = page => panel(page).locator('#savedLists li .savedName');
const confirms = page => page.locator('#bottom button.confirming');

function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
const savedRow = (page, name) => panel(page).locator('#savedLists li')
  .filter({ has: page.locator('.savedName', { hasText: new RegExp('^' + escapeRegExp(name) + ' · ') }) });
const loadButton = (page, name) => savedRow(page, name).locator('.loadBtn');
const deleteButton = (page, name) => savedRow(page, name).locator('.deleteBtn');

// ----- Actions -----
async function openLists(page) {
  await page.clock.runFor(900); // past any running guard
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

// Weekly (6 items), Party (7), Camping (8); the panel is left open on a frozen
// clock, and the current list equals Camping.
async function threeLists(page) {
  await h.add(page, 'Rice', 5000, 'g');
  await h.add(page, 'Flour', 500, 'g');
  await h.add(page, 'apple', 6, 'pcs');
  await h.add(page, 'Eggs', 6, 'pcs');
  await h.add(page, 'Bread rolls', 1, 'pcs');
  await h.add(page, 'Milk', 1, 'pcs');
  await h.tick(page, 'Eggs');
  await openLists(page);
  await saveAs(page, 'Weekly');
  await closeLists(page);
  await h.add(page, 'Tea');
  await openLists(page);
  await saveAs(page, 'Party');
  await closeLists(page);
  await h.add(page, 'Salt');
  await openLists(page);
  await saveAs(page, 'Camping');
  await expect(savedNames(page)).toHaveText(THREE);
  await h.expectRows(page, CURRENT);
  await h.freezeClock(page);
}

// Starts the Delete Confirm of a list and moves past its 0.8 s guard.
async function startDelete(page, name) {
  await deleteButton(page, name).click();
  await expect(deleteButton(page, name)).toHaveText('Confirm (5)');
  await page.clock.runFor(1000);
}

async function storedSavedNames(page) {
  return JSON.parse(await h.readStorage(page, 'ShopTicker')).saved.map(l => l.name).sort();
}

async function center(locator) {
  const b = await locator.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}

async function expectSize44(locator) {
  const b = await locator.boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
}

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
});

// ===================================================================
test.describe('M1 – Delete button in each saved-list row', () => {
  test('order name · Delete · Load, Load at the right, at least 24 px between Delete and Load', async ({ page }) => {
    await threeLists(page);
    const panelBox = await panel(page).boundingBox();
    for (const n of ['Camping', 'Party', 'Weekly']) {
      await expect(deleteButton(page, n)).toHaveText('Delete');
      await expect(loadButton(page, n)).toHaveText('Load');
      const name = await savedRow(page, n).locator('.savedName').boundingBox();
      const del = await deleteButton(page, n).boundingBox();
      const load = await loadButton(page, n).boundingBox();
      expect(name.x + name.width).toBeLessThanOrEqual(del.x + 0.5);
      expect(load.x - (del.x + del.width)).toBeGreaterThanOrEqual(24 - 0.5);
      expect(panelBox.x + panelBox.width - (load.x + load.width)).toBeLessThanOrEqual(1);
      await expectSize44(deleteButton(page, n));
      await expectSize44(loadButton(page, n));
    }
  });

  test('the Delete Confirm is red with white text and keeps the row layout', async ({ page }) => {
    await threeLists(page);
    const before = await loadButton(page, 'Party').boundingBox();
    await deleteButton(page, 'Party').click();
    await expect(deleteButton(page, 'Party')).toHaveText('Confirm (5)');
    await expect(deleteButton(page, 'Party')).toHaveCSS('background-color', RED);
    await expect(deleteButton(page, 'Party')).toHaveCSS('color', WHITE);
    expect(await loadButton(page, 'Party').boundingBox()).toEqual(before);
  });
});

// ===================================================================
test.describe('M2 – Delete with Confirm', () => {
  test('without Confirm within 5 s nothing is deleted', async ({ page }) => {
    await threeLists(page);
    await deleteButton(page, 'Party').click();
    await page.clock.runFor(5000);
    await expect(deleteButton(page, 'Party')).toHaveText('Delete');
    await expect(confirms(page)).toHaveCount(0);
    await expect(savedNames(page)).toHaveText(THREE);
    expect(await storedSavedNames(page)).toEqual(['Camping', 'Party', 'Weekly']);
    await expect(h.message(page)).toHaveText('');
  });

  test('Confirm deletes only that list, saves, keeps the panel open and the current list', async ({ page }) => {
    await threeLists(page);
    const storedBefore = JSON.parse(await h.readStorage(page, 'ShopTicker'));
    await startDelete(page, 'Party');
    await deleteButton(page, 'Party').click();
    await expect(h.message(page)).toHaveText('Party deleted.');
    await expect(savedNames(page)).toHaveText(['Camping · 8 items', 'Weekly · 6 items']);
    await expect(panel(page)).toBeVisible();
    await h.expectRows(page, CURRENT);
    const stored = JSON.parse(await h.readStorage(page, 'ShopTicker'));
    expect(stored.current).toEqual(storedBefore.current);
    expect(stored.saved).toEqual(storedBefore.saved.filter(l => l.name !== 'Party'));
    await page.reload();
    await h.expectRows(page, CURRENT);
    await openLists(page);
    await expect(savedNames(page)).toHaveText(['Camping · 8 items', 'Weekly · 6 items']);
  });

  test('the message uses the stored spelling; deleting the last list shows "No saved lists."', async ({ page }) => {
    await h.add(page, 'Milk');
    await openLists(page);
    await saveAs(page, 'apple RUN');
    await h.freezeClock(page);
    await startDelete(page, 'apple RUN');
    await deleteButton(page, 'apple RUN').click();
    await expect(h.message(page)).toHaveText('apple RUN deleted.');
    await expect(panel(page).getByText('No saved lists.', { exact: true })).toBeVisible();
    await h.expectRows(page, ['Milk — 1 pcs']);
  });
});

// ===================================================================
test.describe('M3 – only one Confirm; what cancels a Delete Confirm', () => {
  // After the cancel, a new tap on Weekly's Delete must start a new Confirm,
  // not delete: that proves the old Confirm is really gone.
  async function expectCancelled(page) {
    await expect(deleteButton(page, 'Weekly')).toHaveText('Delete');
    await page.clock.runFor(1000);
    await deleteButton(page, 'Weekly').click();
    await expect(deleteButton(page, 'Weekly')).toHaveText('Confirm (5)');
    await expect(savedNames(page)).toHaveText(THREE);
    expect(await storedSavedNames(page)).toEqual(['Camping', 'Party', 'Weekly']);
  }

  test('Load of another list cancels it', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await loadButton(page, 'Camping').click(); // current equals Camping: loads at once
    await expect(h.message(page)).toHaveText('Camping loaded.');
    await openLists(page);
    await expectCancelled(page);
  });

  test('Save cancels it (also when the Save is refused)', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await saveAs(page, 'Fourth');
    await expect(h.message(page)).toHaveText(FULL);
    await expectCancelled(page);
  });

  test('Clear list cancels it, and Delete cancels a Clear list Confirm', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await clearList(page).click();
    await expect(clearList(page)).toHaveText('Confirm (5)');
    await expectCancelled(page);
    await expect(clearList(page)).toHaveText('Clear list');
    await h.expectRows(page, CURRENT);
  });

  test('Delete on another list cancels it', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await deleteButton(page, 'Party').click();
    await expect(deleteButton(page, 'Party')).toHaveText('Confirm (5)');
    await expect(confirms(page)).toHaveCount(1);
    await expectCancelled(page);
    await expect(deleteButton(page, 'Party')).toHaveText('Delete');
  });

  test('Close cancels it', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await closeLists(page);
    await openLists(page);
    await expectCancelled(page);
  });

  test('typing in the list-name field cancels it', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await listName(page).focus();
    await page.keyboard.type('x');
    await expect(listName(page)).toHaveValue('x');
    await expectCancelled(page);
  });

  test('a reload cancels it', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Weekly');
    await page.reload(); // the fake clock stays stopped
    await expect(panel(page)).toBeHidden();
    await openLists(page);
    await expectCancelled(page);
  });

  test('Delete cancels a pending Load Confirm', async ({ page }) => {
    await threeLists(page);
    await closeLists(page);
    await h.add(page, 'Jam'); // now differs from every saved list
    await openLists(page);
    await loadButton(page, 'Party').click();
    await expect(loadButton(page, 'Party')).toHaveText('Confirm (5)');
    await page.clock.runFor(1000);
    await deleteButton(page, 'Weekly').click();
    await expect(loadButton(page, 'Party')).toHaveText('Load');
    await expect(confirms(page)).toHaveCount(1);
    await expect(h.rows(page)).toHaveCount(9);
  });
});

// ===================================================================
test.describe('M4 – double taps never delete a second list or load', () => {
  test('a double click on Delete only starts the Confirm', async ({ page }) => {
    await threeLists(page);
    const [x, y] = await center(deleteButton(page, 'Party'));
    await page.mouse.dblclick(x, y);
    await expect(deleteButton(page, 'Party')).toHaveText('Confirm (5)');
    await expect(savedNames(page)).toHaveText(THREE);
  });

  for (const target of ['Camping', 'Party', 'Weekly']) {
    for (const how of ['double click', 'double tap']) {
      test(`a ${how} on the Confirm of ${target} deletes one list and triggers nothing else`, async ({ page }) => {
        await threeLists(page);
        const listBefore = await page.locator('#list').boundingBox();
        await startDelete(page, target);
        const [x, y] = await center(deleteButton(page, target));
        if (how === 'double click') {
          await page.mouse.dblclick(x, y);
        } else {
          await page.touchscreen.tap(x, y);
          await page.touchscreen.tap(x, y);
        }
        await expect(h.message(page)).toHaveText(target + ' deleted.');
        await expect(savedNames(page)).toHaveText(THREE.filter(t => !t.startsWith(target + ' ')));
        await expect(confirms(page)).toHaveCount(0);
        await expect(panel(page)).toBeVisible();
        await expect(page.locator('#editRow')).toBeHidden();
        await h.expectRows(page, CURRENT);
        // The item list does not move, so the second tap cannot reach an item.
        expect(await page.locator('#list').boundingBox()).toEqual(listBefore);
        if (target !== 'Weekly') {
          // The next row has moved up: its Delete is now under the finger.
          const under = await page.evaluate(([px, py]) => {
            const el = document.elementFromPoint(px, py);
            return el && el.classList.contains('deleteBtn');
          }, [x, y]);
          expect(under).toBe(true);
        }
      });
    }
  }

  test('a fast double tap reaching the next row is ignored, but the row works after the guard', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Camping');
    const [x, y] = await center(deleteButton(page, 'Camping'));
    await page.mouse.click(x, y);
    await expect(h.message(page)).toHaveText('Camping deleted.');
    await page.mouse.click(x, y); // Party's Delete is here now
    await expect(deleteButton(page, 'Party')).toHaveText('Delete');
    await page.clock.runFor(600);
    await page.mouse.click(x, y);
    await expect(deleteButton(page, 'Party')).toHaveText('Confirm (5)');
  });
});

// ===================================================================
test.describe('M5 – no 4th list', () => {
  test('a 4th new name is refused; after deleting one, a new list can be saved', async ({ page }) => {
    await threeLists(page);
    await saveAs(page, 'Fourth');
    await expect(h.message(page)).toHaveText(FULL);
    await expect(savedNames(page)).toHaveText(THREE);
    await expect(page.getByRole('button', { name: /^Cancel$/ })).toHaveCount(0);
    await startDelete(page, 'Weekly');
    await deleteButton(page, 'Weekly').click();
    await page.clock.runFor(600);
    await saveAs(page, 'Fourth');
    await expect(h.message(page)).toHaveText('Saved as Fourth.');
    await expect(savedNames(page)).toHaveText(['Camping · 8 items', 'Fourth · 8 items', 'Party · 7 items']);
  });
});

// ===================================================================
test.describe('M7 – bottom-part guard 0.5 s, Confirm guard 0.8 s', () => {
  test('after edit Cancel: a Lists tap after 0.4 s is ignored', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await h.cancelButton(page).click();
    await page.clock.runFor(400);
    await listsButton(page).click();
    await expect(panel(page)).toBeHidden();
  });

  test('after edit Cancel: a Lists tap after 0.6 s works', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.edit(page, 'Milk');
    await h.freezeClock(page);
    await h.cancelButton(page).click();
    await page.clock.runFor(600);
    await listsButton(page).click();
    await expect(panel(page)).toBeVisible();
  });

  test('after Lists: a Close tap after 0.4 s is ignored', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.freezeClock(page);
    await listsButton(page).click();
    await page.clock.runFor(400);
    await closeButton(page).click();
    await expect(panel(page)).toBeVisible();
  });

  test('after Lists: a Close tap after 0.6 s works', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.freezeClock(page);
    await listsButton(page).click();
    await page.clock.runFor(600);
    await closeButton(page).click();
    await expect(panel(page)).toBeHidden();
  });

  test('after deleting a saved list: a Delete tap after 0.4 s is ignored, after 0.6 s it works', async ({ page }) => {
    await threeLists(page);
    await startDelete(page, 'Camping');
    await deleteButton(page, 'Camping').click();
    await page.clock.runFor(400);
    await deleteButton(page, 'Weekly').click();
    await expect(deleteButton(page, 'Weekly')).toHaveText('Delete');
    await page.clock.runFor(200);
    await deleteButton(page, 'Weekly').click();
    await expect(deleteButton(page, 'Weekly')).toHaveText('Confirm (5)');
  });

  test('the Confirm guard stays 0.8 s: a Confirm tap after 0.6 s is ignored, after 0.9 s it works', async ({ page }) => {
    await threeLists(page);
    await deleteButton(page, 'Party').click();
    await page.clock.runFor(600);
    await deleteButton(page, 'Party').click();
    await expect(deleteButton(page, 'Party')).toHaveText('Confirm (5)');
    await expect(savedNames(page)).toHaveText(THREE);
    await page.clock.runFor(300);
    await deleteButton(page, 'Party').click();
    await expect(h.message(page)).toHaveText('Party deleted.');
  });
});

// ===================================================================
test.describe('M6 – panel fits 365 px with the keyboard open', () => {
  test('3 lists with 20-character names: everything fits and all buttons are at least 44 × 44', async ({ page }) => {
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
    await h.add(page, 'Milk');
    await openLists(page);
    const names = ['Weekly shop list 001', 'Weekly shop list 002', 'Weekly shop list 003'];
    for (const n of names) {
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
    const buttons = [panelSave(page), closeButton(page), clearList(page)];
    for (const n of names) buttons.push(deleteButton(page, n), loadButton(page, n));
    for (const b of buttons) {
      expect(await inside(b)).toBe(true);
      await expectSize44(b);
    }
    // At least one item row is still visible above the panel.
    const row = await h.rows(page).first().boundingBox();
    const panelBox = await panel(page).boundingBox();
    expect(row.y).toBeGreaterThanOrEqual(-0.5);
    expect(row.y + row.height).toBeLessThanOrEqual(panelBox.y + 0.5);
    // Each name stays left of its Delete button.
    for (const n of names) {
      const nameBox = await savedRow(page, n).locator('.savedName').boundingBox();
      const del = await deleteButton(page, n).boundingBox();
      expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(del.x + 0.5);
    }
  });
});
