// Phone usability (SPEC 64-68: F1-F5). 30 items, 393 × 852 screen, simulated
// iOS keyboard.
//
// How the keyboard is simulated: like iOS Safari, the page (layout viewport)
// keeps its full height; only window.visualViewport gets smaller (by
// KEYBOARD_PX) and may be shifted down (offsetTop) when Safari pans the page.
// The fake opens when an input or select gets focus and closes when focus
// leaves them for nothing (not for another field or a button), and fires
// visualViewport "resize" and "scroll" events.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const KEYBOARD_PX = 336; // iPhone 14 Pro portrait keyboard with suggestion bar
const SCREEN_H = 852;

async function installFakeKeyboard(page, { offsetTop = 0 } = {}) {
  await page.addInitScript(([kb, panned]) => {
    const vv = new EventTarget();
    let open = false;
    const height = () => (open ? window.innerHeight - kb : window.innerHeight);
    const top = () => (open ? panned : 0);
    Object.defineProperties(vv, {
      width: { get: () => window.innerWidth },
      height: { get: height },
      offsetTop: { get: top },
      offsetLeft: { get: () => 0 },
      pageTop: { get: () => window.scrollY + top() },
      pageLeft: { get: () => window.scrollX },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    const isField = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT');
    // iOS Safari does not move focus to a tapped button, so the keyboard stays
    // open; desktop browsers do. Focus going to a button keeps the fake open.
    const keepsOpen = el => isField(el) || (!!el && el.tagName === 'BUTTON');
    const set = value => {
      if (open === value) return;
      open = value;
      vv.dispatchEvent(new Event('resize'));
      vv.dispatchEvent(new Event('scroll'));
    };
    document.addEventListener('focusin', e => { if (isField(e.target)) set(true); });
    document.addEventListener('focusout', e => { if (!keepsOpen(e.relatedTarget)) set(false); });
    window.__keyboardOpen = () => open;
  }, [KEYBOARD_PX, offsetTop]);
}

const keyboardOpen = page => page.evaluate(() => window.__keyboardOpen());
const visualViewport = page => page.evaluate(() => ({
  top: window.visualViewport.offsetTop, height: window.visualViewport.height,
}));
const box = (page, selector) => page.locator(selector).boundingBox();

// "Item 30" (qty 30) is the first row, "Item 01" (qty 1) the last.
const itemName = i => `Item ${String(i).padStart(2, '0')}`;
async function seed30(page) {
  for (let i = 1; i <= 30; i++) await h.add(page, itemName(i), i, 'pcs');
  await expect(h.rows(page)).toHaveCount(30);
  await expect(h.rowNames(page).first()).toHaveText('Item 30 — 30 pcs');
  await expect(h.rowNames(page).last()).toHaveText('Item 01 — 1 pcs');
}

async function scrollList(page, where) {
  const list = await box(page, '#list');
  await page.mouse.move(list.x + list.width / 2, list.y + list.height / 2);
  await page.mouse.wheel(0, where === 'top' ? -100000 : 100000);
  // Wheel scrolling finishes asynchronously (WebKit): wait until it is done.
  await expect.poll(() => page.locator('#list').evaluate((el, w) => (w === 'top'
    ? el.scrollTop === 0
    : Math.abs(el.scrollTop - (el.scrollHeight - el.clientHeight)) < 1), where)).toBe(true);
}

// True when the whole row is inside the list area and inside the visible screen.
async function rowFullyVisible(page, name) {
  const r = await h.row(page, name).boundingBox();
  const list = await box(page, '#list');
  const vv = await visualViewport(page);
  if (!r || !list) return false;
  const top = Math.max(list.y, vv.top);
  const bottom = Math.min(list.y + list.height, vv.top + vv.height);
  return r.y >= top - 0.5 && r.y + r.height <= bottom + 0.5;
}

// The bottom part sits on the bottom edge of the visible screen, the list
// area ends where the bottom part begins, and nothing moved the page.
async function expectLayoutFits(page) {
  const vv = await visualViewport(page);
  const bottom = await box(page, '#bottom');
  const list = await box(page, '#list');
  expect(Math.round(bottom.y + bottom.height)).toBe(Math.round(vv.top + vv.height));
  expect(list.y).toBeGreaterThanOrEqual(vv.top - 0.5);
  expect(list.y + list.height).toBeLessThanOrEqual(bottom.y + 0.5);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

test.describe('F1 – the page does not scroll, the bottom part stays visible', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeKeyboard(page);
    await h.openApp(page);
    await seed30(page);
    await h.nameField(page).blur();
  });

  test('with 30 items the page is no taller than the screen', async ({ page }) => {
    const size = await page.evaluate(() => ({
      doc: document.documentElement.scrollHeight, body: document.body.scrollHeight,
    }));
    expect(size.doc).toBeLessThanOrEqual(SCREEN_H);
    expect(size.body).toBeLessThanOrEqual(SCREEN_H);
    await expectLayoutFits(page);
  });

  test('scrolling over the list scrolls only the list', async ({ page }) => {
    const before = await box(page, '#bottom');
    await scrollList(page, 'bottom');
    await expect.poll(() => rowFullyVisible(page, 'Item 01')).toBe(true);
    expect(await rowFullyVisible(page, 'Item 30')).toBe(false);
    expect(await box(page, '#bottom')).toEqual(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('scrolling over the bottom part does not move the page', async ({ page }) => {
    const before = await box(page, '#bottom');
    const actions = await box(page, '#actions');
    await page.mouse.move(actions.x + 5, actions.y + 5);
    await page.mouse.wheel(0, 100000);
    expect(await box(page, '#bottom')).toEqual(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('action row and input bar are on screen with 30 items', async ({ page }) => {
    for (const loc of [h.clearTicked(page), h.nameField(page), h.qtyField(page),
      h.unitField(page), h.addButton(page)]) {
      const b = await loc.boundingBox();
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(SCREEN_H);
    }
  });

  test('edit row, Cancel and Save are on screen when editing the last of 30 items', async ({ page }) => {
    await h.edit(page, 'Item 01');
    await h.qtyField(page).blur(); // close the keyboard
    expect(await keyboardOpen(page)).toBe(false);
    for (const loc of [page.getByText('Editing: Item 01', { exact: true }), h.cancelButton(page),
      h.saveButton(page)]) {
      const b = await loc.boundingBox();
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(SCREEN_H);
    }
    await expectLayoutFits(page);
  });
});

test.describe('F2 – the bottom part sits directly above the keyboard', () => {
  test('keyboard open: bottom part on the keyboard edge, list area shrinks', async ({ page }) => {
    await installFakeKeyboard(page);
    await h.openApp(page);
    await seed30(page);
    await h.nameField(page).blur();
    const listClosed = await box(page, '#list');
    await h.nameField(page).click();
    expect(await keyboardOpen(page)).toBe(true);
    await expect.poll(async () => Math.round((await box(page, '#bottom')).y +
      (await box(page, '#bottom')).height)).toBe(SCREEN_H - KEYBOARD_PX);
    await expectLayoutFits(page);
    const listOpen = await box(page, '#list');
    expect(Math.round(listClosed.height - listOpen.height)).toBe(KEYBOARD_PX);
  });

  test('keyboard open while Safari pans the page: bottom part still on the keyboard edge', async ({ page }) => {
    await installFakeKeyboard(page, { offsetTop: 120 });
    await h.openApp(page);
    await seed30(page);
    await h.nameField(page).blur();
    await h.qtyField(page).click();
    expect(await keyboardOpen(page)).toBe(true);
    await expect.poll(async () => Math.round((await box(page, '#list')).y)).toBe(120);
    await expectLayoutFits(page);
    const bottom = await box(page, '#bottom');
    expect(Math.round(bottom.y + bottom.height)).toBe(120 + SCREEN_H - KEYBOARD_PX);
  });

  test('keyboard closes after Cancel: layout returns to normal', async ({ page }) => {
    await installFakeKeyboard(page);
    await h.openApp(page);
    await seed30(page);
    await h.edit(page, 'Item 15');
    expect(await keyboardOpen(page)).toBe(true);
    await expectLayoutFits(page);
    await h.cancelButton(page).click();
    expect(await keyboardOpen(page)).toBe(false);
    await expect.poll(async () => Math.round((await box(page, '#bottom')).y +
      (await box(page, '#bottom')).height)).toBe(SCREEN_H);
    await expectLayoutFits(page);
  });
});

test.describe('F3 – the added or saved row is visible', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeKeyboard(page);
    await h.openApp(page);
  });

  test('first Add to an empty list: the row is visible', async ({ page }) => {
    await h.add(page, 'Milk');
    expect(await keyboardOpen(page)).toBe(true);
    await expect.poll(() => rowFullyVisible(page, 'Milk')).toBe(true);
  });

  test('Add with the keyboard open: a row that sorts to the end is scrolled into view', async ({ page }) => {
    await seed30(page);
    await scrollList(page, 'top');
    await h.add(page, 'Zucchini', 1, 'pcs');
    expect(await keyboardOpen(page)).toBe(true);
    await expect(h.rowNames(page).last()).toHaveText('Zucchini — 1 pcs');
    await expect.poll(() => rowFullyVisible(page, 'Zucchini')).toBe(true);
    await expectLayoutFits(page);
  });

  test('Add with the keyboard open: a row that sorts to the top is scrolled into view', async ({ page }) => {
    await seed30(page);
    await scrollList(page, 'bottom');
    await h.add(page, 'Apples', 5000, 'g');
    expect(await keyboardOpen(page)).toBe(true);
    await expect(h.rowNames(page).first()).toHaveText('Apples — 5000 g');
    await expect.poll(() => rowFullyVisible(page, 'Apples')).toBe(true);
  });

  test('Save: a row that moves from the top to the end is visible', async ({ page }) => {
    await seed30(page);
    await scrollList(page, 'top');
    await h.edit(page, 'Item 30');
    await h.qtyField(page).fill('1');
    await h.saveButton(page).click();
    await expect(h.rowNames(page).last()).toHaveText('Item 30 — 1 pcs');
    await expect.poll(() => rowFullyVisible(page, 'Item 30')).toBe(true);
  });

  test('Save with Enter: a row that moves from the end to the top is visible', async ({ page }) => {
    await seed30(page);
    await scrollList(page, 'bottom');
    await h.edit(page, 'Item 01');
    await h.qtyField(page).fill('4000');
    await h.qtyField(page).press('Enter');
    await expect(h.rowNames(page).first()).toHaveText('Item 01 — 4000 pcs');
    await expect.poll(() => rowFullyVisible(page, 'Item 01')).toBe(true);
  });

  test('Save without changes: the row is visible', async ({ page }) => {
    await seed30(page);
    await scrollList(page, 'bottom');
    await h.edit(page, 'Item 05');
    await scrollList(page, 'top');
    await h.saveButton(page).click();
    await expect.poll(() => rowFullyVisible(page, 'Item 05')).toBe(true);
  });
});

test.describe('F4 – tapping the quantity field selects its value', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeKeyboard(page);
    await h.openApp(page);
  });

  const selection = page => h.qtyField(page).evaluate(el => [el.selectionStart, el.selectionEnd]);

  test('touch tap selects the whole value and typing replaces it', async ({ page }) => {
    await h.qtyField(page).fill('250');
    await h.nameField(page).tap();
    await h.qtyField(page).tap();
    await expect.poll(() => selection(page)).toEqual([0, 3]);
    await page.keyboard.type('7');
    await expect(h.qtyField(page)).toHaveValue('7');
  });

  test('mouse click selects the whole value and typing replaces it', async ({ page }) => {
    await h.qtyField(page).fill('250');
    await h.nameField(page).click();
    await h.qtyField(page).click();
    await expect.poll(() => selection(page)).toEqual([0, 3]);
    await page.keyboard.type('12');
    await expect(h.qtyField(page)).toHaveValue('12');
  });

  test('tapping the quantity field while editing selects the value', async ({ page }) => {
    await h.add(page, 'Rice', 500, 'g');
    await h.edit(page, 'Rice');
    await h.nameField(page).tap();
    await h.qtyField(page).tap();
    await expect.poll(() => selection(page)).toEqual([0, 3]);
    await page.keyboard.type('9');
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 9 g']);
  });
});

test.describe('F5 – starting an edit puts the cursor in the quantity field', () => {
  test('quantity field focused with the whole value selected; typing replaces it', async ({ page }) => {
    await installFakeKeyboard(page);
    await h.openApp(page);
    await h.add(page, 'Rice', 5000, 'g');
    await h.add(page, 'Milk', 1, 'pcs');
    await h.edit(page, 'Rice');
    await expect(h.qtyField(page)).toBeFocused();
    await expect.poll(() => h.qtyField(page).evaluate(el => [el.selectionStart, el.selectionEnd]))
      .toEqual([0, 4]);
    expect(await keyboardOpen(page)).toBe(true);
    await page.keyboard.type('3');
    await h.saveButton(page).click();
    await h.expectRows(page, ['Rice — 3 g', 'Milk — 1 pcs']);
  });
});
