// The bar keeps the text-keyboard height while any keyboard is open, so
// switching between the text and number keyboards never moves it (SPEC 76, 93).
// The text-keyboard height is stored under its own key, per orientation.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const KEY = 'ShopTicker-keyboard';
const TEXT_KB = 336;   // text keyboard (name field), portrait
const NUM_KB = 310;    // number keyboard (quantity field), portrait: 26 px lower
const FULL = 852;
const PAD = 8;         // space between the bar and the keyboard in a Safari tab
const TEXT_BAR_BOTTOM = FULL - TEXT_KB - PAD; // 508

// Fake iOS keyboard whose height depends on the focused field. Text fields get
// window.__kb.text, the quantity field and the unit picker get window.__kb.num.
// window.__turn() swaps width and height. With installed = true, innerHeight
// shrinks with the keyboard, as in the installed app.
async function fakeKeyboards(page, { installed = false } = {}) {
  await page.addInitScript(([text, num, w0, h0, inst]) => {
    if (inst) Object.defineProperty(window.navigator, 'standalone', { configurable: true, get: () => true });
    window.__kb = { text, num, landscapeText: 200, landscapeNum: 180 };
    let width = w0, height = h0, kb = 0;
    const vv = new EventTarget();
    const visible = () => height - kb;
    Object.defineProperties(vv, {
      width: { get: () => width },
      height: { get: visible },
      offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 },
      pageTop: { get: () => 0 }, pageLeft: { get: () => 0 },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    if (inst) Object.defineProperty(window, 'innerHeight', { configurable: true, get: visible });
    const fire = () => vv.dispatchEvent(new Event('resize'));
    const landscape = () => width > height;
    const heightFor = el => {
      const numeric = el.tagName === 'SELECT' || el.inputMode === 'numeric';
      if (landscape()) return numeric ? window.__kb.landscapeNum : window.__kb.landscapeText;
      return numeric ? window.__kb.num : window.__kb.text;
    };
    const isField = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT');
    const keepsOpen = el => isField(el) || (!!el && el.tagName === 'BUTTON');
    window.__setKb = v => { if (kb !== v) { kb = v; fire(); } };
    document.addEventListener('focusin', e => { if (isField(e.target)) window.__setKb(heightFor(e.target)); });
    document.addEventListener('focusout', e => { if (!keepsOpen(e.relatedTarget)) window.__setKb(0); });
    window.__turn = () => { [width, height] = [height, width]; fire(); };
  }, [TEXT_KB, NUM_KB, 393, FULL, installed]);
}

const barBottom = async page => {
  const b = await page.locator('#addForm').boundingBox();
  return Math.round(b.y + b.height);
};
const keyboardTop = page => page.evaluate(() => Math.round(window.visualViewport.height));
const stored = page => h.readStorage(page, KEY);

// Opens the text keyboard and waits until its height is stored.
async function learnTextKeyboard(page) {
  await h.nameField(page).click();
  await page.clock.runFor(1000);
  await expect.poll(() => stored(page)).not.toBeNull();
  expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
}

async function start(page, opts) {
  await fakeKeyboards(page, opts);
  await h.openApp(page);
  await h.freezeClock(page);
}

async function seedMilk(page) {
  await h.add(page, 'Milk', 2);
  await h.nameField(page).blur();
  await expect.poll(() => keyboardTop(page)).toBe(FULL);
}

// ===================================================================
test.describe('Bar height while switching keyboards', () => {
  test('name → quantity → name → quantity: the bar does not move; 26 px gap above the number keyboard', async ({ page }) => {
    await start(page);
    await learnTextKeyboard(page);
    for (const field of [h.qtyField, h.nameField, h.qtyField]) {
      await field(page).click();
      await page.clock.runFor(1000);
      expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
    }
    expect(await keyboardTop(page)).toBe(FULL - NUM_KB);
    expect((await keyboardTop(page)) - (await barBottom(page))).toBe(26 + PAD);
  });

  test('test 3 after a reload: tap an item first (number keyboard), then the name: the bar does not move', async ({ page }) => {
    await start(page);
    await seedMilk(page);
    await learnTextKeyboard(page);
    await h.nameField(page).blur();
    await page.reload(); // the fake clock stays stopped
    await h.edit(page, 'Milk');
    await expect(h.qtyField(page)).toBeFocused();
    await expect.poll(() => keyboardTop(page)).toBe(FULL - NUM_KB);
    expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
    await h.nameField(page).click();
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
  });

  test('installed app (innerHeight shrinks too): the bar keeps the text-keyboard height', async ({ page }) => {
    await start(page, { installed: true });
    await page.evaluate(() => document.documentElement.style.setProperty('--safe-bottom', '34px'));
    await learnTextKeyboard(page);
    await h.qtyField(page).click();
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
  });

  test('with no keyboard open the layout does not change', async ({ page }) => {
    await start(page);
    await learnTextKeyboard(page);
    await h.nameField(page).blur();
    await expect.poll(() => keyboardTop(page)).toBe(FULL);
    expect(await barBottom(page)).toBe(FULL - PAD);
    expect(await page.evaluate(() => document.body.getBoundingClientRect().height)).toBe(FULL);
  });
});

// ===================================================================
test.describe('Storing the text-keyboard height', () => {
  test('stored only after it has settled, only for text fields, under its own key', async ({ page }) => {
    await start(page);
    await seedMilk(page);
    const listBefore = await h.readStorage(page, 'ShopTicker');
    await h.edit(page, 'Milk'); // number keyboard only
    await page.clock.runFor(2000);
    expect(await stored(page)).toBeNull();
    await h.nameField(page).click();
    await page.clock.runFor(100);
    expect(await stored(page)).toBeNull(); // not settled yet
    await page.clock.runFor(1000);
    expect(JSON.parse(await stored(page))).toEqual({ portrait: TEXT_KB });
    expect(await h.readStorage(page, 'ShopTicker')).toBe(listBefore);
  });

  test('the latest height is used, not the smallest ever seen', async ({ page }) => {
    await start(page);
    await learnTextKeyboard(page);
    await h.nameField(page).blur();
    await page.evaluate(() => { window.__kb.text = 300; window.__kb.num = 274; });
    await h.nameField(page).click();
    await page.clock.runFor(1000);
    expect(JSON.parse(await stored(page))).toEqual({ portrait: 300 });
    await h.qtyField(page).click();
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(FULL - 300 - PAD);
  });

  test('kept separately per orientation', async ({ page }) => {
    await start(page);
    await seedMilk(page); // an empty list does not fit a landscape keyboard (reported separately)
    await learnTextKeyboard(page);
    await h.nameField(page).blur();
    await page.evaluate(() => window.__turn()); // landscape 852 × 393
    await expect.poll(() => keyboardTop(page)).toBe(393);
    await h.qtyField(page).click(); // no landscape value yet: bar sits on the number keyboard
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(393 - 180 - PAD);
    await h.nameField(page).click();
    await page.clock.runFor(1000);
    expect(JSON.parse(await stored(page))).toEqual({ portrait: TEXT_KB, landscape: 200 });
    await h.qtyField(page).click();
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(393 - 200 - PAD);
  });
});

// ===================================================================
test.describe('Wrong, unreadable or blocked storage', () => {
  test('a wrong stored value never puts the bar behind the keyboard, and is replaced', async ({ page }) => {
    await start(page);
    await seedMilk(page);
    await h.writeStorage(page, KEY, JSON.stringify({ portrait: 150 })); // too small but possible
    await page.reload();
    await h.edit(page, 'Milk'); // number keyboard
    await expect.poll(() => keyboardTop(page)).toBe(FULL - NUM_KB);
    expect(await barBottom(page)).toBe(FULL - NUM_KB - PAD);
    await h.nameField(page).click(); // text keyboard, taller than the stored value
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
    expect(JSON.parse(await stored(page))).toEqual({ portrait: TEXT_KB });
  });

  for (const [label, value] of [
    ['broken JSON', '{oops'],
    ['a text instead of a number', '{"portrait":"336"}'],
    ['too large', '{"portrait":700}'],
    ['too small', '{"portrait":50}'],
    ['negative', '{"portrait":-336}'],
    ['null', 'null'],
    ['a list', '[336]'],
  ]) {
    test(`an impossible or unreadable stored value is ignored: ${label}`, async ({ page }) => {
      await start(page);
      await seedMilk(page);
      await h.writeStorage(page, KEY, value);
      await page.reload();
      await h.edit(page, 'Milk'); // number keyboard: bar sits directly on it
      await expect.poll(() => keyboardTop(page)).toBe(FULL - NUM_KB);
      expect(await barBottom(page)).toBe(FULL - NUM_KB - PAD);
      await expect(h.message(page)).toHaveText('');
      await h.expectRows(page, ['Milk — 2 pcs']);
    });
  }

  test('blocked storage for the keyboard key: the app keeps working, no message', async ({ page }) => {
    await page.addInitScript(key => {
      const realGet = Storage.prototype.getItem, realSet = Storage.prototype.setItem;
      const blocked = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
      Storage.prototype.getItem = function (k) { return k === key ? blocked() : realGet.call(this, k); };
      Storage.prototype.setItem = function (k, v) { return k === key ? blocked() : realSet.call(this, k, v); };
    }, KEY);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await start(page);
    await h.nameField(page).click();
    await page.clock.runFor(1000);
    await h.qtyField(page).click(); // the value is still known in this session
    await page.clock.runFor(1000);
    expect(await barBottom(page)).toBe(TEXT_BAR_BOTTOM);
    await h.add(page, 'Tea');
    await h.expectRows(page, ['Tea — 1 pcs']);
    await expect(h.message(page)).toHaveText('');
    expect(errors).toEqual([]);
  });
});
