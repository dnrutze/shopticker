// Step 1: add, sort, store (SPEC "My decisions" and Build decisions 9, 10, 12, 13, 15,
// 23, 29-38).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test.beforeEach(async ({ page }) => {
  await h.openApp(page);
});

test.describe('Step 1 – add, sort, storage', () => {
  test('empty list shows "Your list is empty."', async ({ page }) => {
    await expect(page.getByText('Your list is empty.')).toBeVisible();
    await expect(h.rows(page)).toHaveCount(0);
  });

  test('adding a name with defaults gives 1 pcs', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.expectRows(page, ['Milk — 1 pcs']);
    await expect(page.getByText('Your list is empty.')).toBeHidden();
  });

  test('duplicate with other spaces and case is rejected and the row highlighted', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.add(page, '  milk  ');
    await expect(h.message(page)).toHaveText(h.MSG.duplicate('Milk'));
    await expect(h.row(page, 'Milk')).toHaveClass(/highlight/);
    await h.expectRows(page, ['Milk — 1 pcs']);
    await h.add(page, 'MILK');
    await expect(h.message(page)).toHaveText(h.MSG.duplicate('Milk'));
    await h.expectRows(page, ['Milk — 1 pcs']);
  });

  test('highlight ends after 1.5 s', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.freezeClock(page);
    await h.add(page, 'milk');
    await expect(h.row(page, 'Milk')).toHaveClass(/highlight/);
    await page.clock.runFor(1400);
    await expect(h.row(page, 'Milk')).toHaveClass(/highlight/);
    await page.clock.runFor(200);
    await expect(h.row(page, 'Milk')).not.toHaveClass(/highlight/);
  });

  test('empty name and only spaces are rejected', async ({ page }) => {
    await h.add(page, '');
    await expect(h.message(page)).toHaveText(h.MSG.emptyName);
    await h.add(page, '    ');
    await expect(h.message(page)).toHaveText(h.MSG.emptyName);
    await expect(h.rows(page)).toHaveCount(0);
  });

  test('sort: highest number first, unit ignored, ties A–Z ignoring case', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.add(page, 'Flour', 500, 'g');
    await h.add(page, 'Eggs', 6, 'pcs');
    await h.add(page, 'apple', 6, 'pcs');
    await h.expectRows(page, ['Flour — 500 g', 'apple — 6 pcs', 'Eggs — 6 pcs', 'Milk — 1 pcs']);
  });

  test('quantities 0, 5001 and 2.5 are rejected, the typed value stays; 5000 is accepted', async ({ page }) => {
    await h.add(page, 'Milk');
    for (const bad of ['0', '5001', '2.5', 'abc']) {
      await h.add(page, 'Rice', bad, 'g');
      await expect(h.message(page)).toHaveText(h.MSG.badQty);
      await expect(h.nameField(page)).toHaveValue('Rice');
      await expect(h.qtyField(page)).toHaveValue(bad);
      await h.expectRows(page, ['Milk — 1 pcs']);
    }
    await h.add(page, 'Rice', 5000, 'g');
    await h.expectRows(page, ['Rice — 5000 g', 'Milk — 1 pcs']);
  });

  test('after an Add: name and quantity empty (placeholder 1), unit kept', async ({ page }) => {
    await expect(h.qtyField(page)).toHaveValue('');
    await expect(h.qtyField(page)).toHaveAttribute('placeholder', '1');
    await expect(h.unitField(page)).toHaveValue('pcs');
    await h.add(page, 'Rice', 5000, 'g');
    await expect(h.nameField(page)).toHaveValue('');
    await expect(h.qtyField(page)).toHaveValue('');
    await expect(h.unitField(page)).toHaveValue('g');
    await expect(h.nameField(page)).toBeFocused();
    await h.add(page, 'Bread   rolls');
    await h.expectRows(page, ['Rice — 5000 g', 'Bread rolls — 1 g']);
  });

  test('unit is pcs again after a reload', async ({ page }) => {
    await h.add(page, 'Rice', 5000, 'g');
    await page.reload();
    await expect(h.unitField(page)).toHaveValue('pcs');
  });

  test('names are trimmed and double spaces become one', async ({ page }) => {
    await h.add(page, '  Bread   rolls  ');
    await h.expectRows(page, ['Bread rolls — 1 pcs']);
    await h.add(page, 'bread rolls');
    await expect(h.message(page)).toHaveText(h.MSG.duplicate('Bread rolls'));
  });

  test('Enter key adds the item', async ({ page }) => {
    await h.nameField(page).fill('Salt');
    await h.nameField(page).press('Enter');
    await h.expectRows(page, ['Salt — 1 pcs']);
    await h.nameField(page).fill('Tea');
    await h.qtyField(page).fill('3');
    await h.qtyField(page).press('Enter');
    await h.expectRows(page, ['Tea — 3 pcs', 'Salt — 1 pcs']);
  });

  test('pasting 45 characters keeps 40', async ({ page }) => {
    const text45 = '1234567890123456789012345678901234567890ABCDE';
    await h.nameField(page).focus();
    await page.keyboard.insertText(text45);
    await expect(h.nameField(page)).toHaveValue(text45.slice(0, 40));
    await h.addButton(page).click();
    await h.expectRows(page, [text45.slice(0, 40) + ' — 1 pcs']);
  });

  test('HTML in a name is shown literally', async ({ page }) => {
    await h.add(page, '<b>Tea</b>');
    await h.expectRows(page, ['<b>Tea</b> — 1 pcs']);
    await expect(page.locator('#list b')).toHaveCount(0);
  });

  test('list and order survive a reload', async ({ page }) => {
    await h.add(page, 'Milk');
    await h.add(page, 'Flour', 500, 'g');
    await h.add(page, 'Eggs', 6, 'pcs');
    await h.add(page, 'apple', 6, 'pcs');
    await h.add(page, 'Rice', 5000, 'g');
    await h.add(page, 'Bread   rolls', 1, 'pcs');
    const expected = ['Rice — 5000 g', 'Flour — 500 g', 'apple — 6 pcs', 'Eggs — 6 pcs',
      'Bread rolls — 1 pcs', 'Milk — 1 pcs'];
    await h.expectRows(page, expected);
    await page.reload();
    await h.expectRows(page, expected);
  });

  test('a normal message disappears after 3 s', async ({ page }) => {
    await h.freezeClock(page);
    await h.add(page, '');
    await expect(h.message(page)).toHaveText(h.MSG.emptyName);
    await page.clock.runFor(2900);
    await expect(h.message(page)).toHaveText(h.MSG.emptyName);
    await page.clock.runFor(200);
    await expect(h.message(page)).toHaveText('');
  });
});

test.describe('Step 1 – storage problems', () => {
  test('blocked storage: message on start, items still shown, message stays', async ({ page }) => {
    await page.addInitScript(() => {
      const blocked = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
      Storage.prototype.getItem = blocked;
      Storage.prototype.setItem = blocked;
    });
    await page.reload();
    await expect(h.message(page)).toHaveText(h.MSG.storageFailed);
    await expect(page.getByText('Your list is empty.')).toBeVisible();
    await h.add(page, 'Tea');
    await h.expectRows(page, ['Tea — 1 pcs']);
    await expect(h.message(page)).toHaveText(h.MSG.storageFailed);
  });

  test('failed save shows the message until the next successful save', async ({ page }) => {
    await page.addInitScript(() => {
      const realSetItem = Storage.prototype.setItem;
      let calls = 0;
      Storage.prototype.setItem = function (k, v) {
        calls += 1;
        if (calls === 1) throw new DOMException('Quota exceeded', 'QuotaExceededError');
        return realSetItem.call(this, k, v);
      };
    });
    await page.reload();
    await h.add(page, 'Tea');
    await expect(h.message(page)).toHaveText(h.MSG.storageFailed);
    await h.add(page, 'Milk');
    await expect(h.message(page)).toHaveText('');
    await page.reload();
    await h.expectRows(page, ['Milk — 1 pcs', 'Tea — 1 pcs']);
  });

  test('unreadable data: message, empty list, backup copy, not overwritten until a change', async ({ page }) => {
    await h.writeStorage(page, 'ShopTicker', '{broken');
    await page.reload();
    await expect(h.message(page)).toHaveText(h.MSG.unreadable);
    await expect(page.getByText('Your list is empty.')).toBeVisible();
    expect(await h.readStorage(page, 'ShopTicker-backup')).toBe('{broken');
    expect(await h.readStorage(page, 'ShopTicker')).toBe('{broken');
    await h.add(page, 'Milk');
    await expect(h.message(page)).toHaveText('');
    expect(await h.readStorage(page, 'ShopTicker')).toMatch(/^\{"version":1/);
    expect(await h.readStorage(page, 'ShopTicker-backup')).toBe('{broken');
  });

  test('one invalid item makes the whole stored list unreadable', async ({ page }) => {
    const data = JSON.stringify({
      version: 1,
      current: [
        { name: 'Milk', qty: 1, unit: 'pcs', ticked: false },
        { name: 'Rice', qty: 9999, unit: 'g', ticked: false },
      ],
      saved: [],
    });
    await h.writeStorage(page, 'ShopTicker', data);
    await page.reload();
    await expect(h.message(page)).toHaveText(h.MSG.unreadable);
    await expect(h.rows(page)).toHaveCount(0);
    expect(await h.readStorage(page, 'ShopTicker-backup')).toBe(data);
  });

  test('a new backup overwrites the old one', async ({ page }) => {
    await h.writeStorage(page, 'ShopTicker-backup', 'old backup');
    await h.writeStorage(page, 'ShopTicker', '{broken');
    await page.reload();
    expect(await h.readStorage(page, 'ShopTicker-backup')).toBe('{broken');
  });
});

test.describe('Step 1 – layout at 393 × 852', () => {
  test('input bar at the bottom edge, Add at the right end', async ({ page }) => {
    const bottom = await page.locator('#bottom').boundingBox();
    expect(Math.round(bottom.y + bottom.height)).toBe(852);
    const add = await h.addButton(page).boundingBox();
    const unit = await h.unitField(page).boundingBox();
    const qty = await h.qtyField(page).boundingBox();
    const name = await h.nameField(page).boundingBox();
    expect(add.x).toBeGreaterThan(unit.x);
    expect(unit.x).toBeGreaterThan(qty.x);
    expect(qty.x).toBeGreaterThan(name.x);
    expect(add.x + add.width).toBeGreaterThan(393 - 16);
  });

  test('input bar controls are at least 44 × 44', async ({ page }) => {
    for (const loc of [h.nameField(page), h.qtyField(page), h.unitField(page), h.addButton(page)]) {
      const box = await loc.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
});
