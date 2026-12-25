// Installed app (home screen): there window.innerHeight shrinks together with
// window.visualViewport when the keyboard opens, so the keyboard rule must not
// depend on window.innerHeight (SPEC 91, 92).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const KEYBOARD_PX = 336;
const PORTRAIT = [393, 852];

// Fake installed app: navigator.standalone, and a keyboard that shrinks BOTH
// visualViewport.height and window.innerHeight. window.__turn() swaps width and
// height, like turning the phone.
async function fakeInstalledPhone(page) {
  await page.addInitScript(([kb, w0, h0]) => {
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, get: () => true });
    let width = w0, height = h0, open = false;
    const visible = () => (open ? height - kb : height);
    const vv = new EventTarget();
    Object.defineProperties(vv, {
      width: { get: () => width },
      height: { get: visible },
      offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 },
      pageTop: { get: () => 0 }, pageLeft: { get: () => 0 },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    Object.defineProperty(window, 'innerHeight', { configurable: true, get: visible });
    const fire = () => vv.dispatchEvent(new Event('resize'));
    const isField = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT');
    const keepsOpen = el => isField(el) || (!!el && el.tagName === 'BUTTON');
    document.addEventListener('focusin', e => { if (isField(e.target) && !open) { open = true; fire(); } });
    document.addEventListener('focusout', e => { if (!keepsOpen(e.relatedTarget) && open) { open = false; fire(); } });
    window.__turn = () => { [width, height] = [height, width]; fire(); };
  }, [KEYBOARD_PX, ...PORTRAIT]);
}

async function fakeInset(page) {
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-bottom', '34px'));
}

async function gapBelowBar(page) {
  const b = await h.nameField(page).boundingBox();
  const visible = await page.evaluate(() => window.visualViewport.height);
  return Math.round(visible - (b.y + b.height));
}

test.beforeEach(async ({ page }) => {
  await fakeInstalledPhone(page);
  await h.openApp(page);
  await fakeInset(page);
  await expect(page.locator('html')).toHaveClass(/standalone/);
});

test('installed app, innerHeight shrinks too: keyboard open gives 8 px, closed gives 34 px', async ({ page }) => {
  expect(await gapBelowBar(page)).toBe(34);
  await h.nameField(page).click();
  await expect.poll(() => page.evaluate(() => [window.visualViewport.height, window.innerHeight]))
    .toEqual([852 - KEYBOARD_PX, 852 - KEYBOARD_PX]);
  await expect.poll(() => gapBelowBar(page)).toBe(8);
  await h.qtyField(page).click(); // switching fields keeps the keyboard open
  await expect.poll(() => gapBelowBar(page)).toBe(8);
  await h.qtyField(page).blur(); // keyboard closes
  await expect.poll(() => gapBelowBar(page)).toBe(34);
});

test('turning the phone starts a new largest height: landscape without keyboard keeps 34 px', async ({ page }) => {
  await page.evaluate(() => window.__turn()); // landscape: 852 wide, 393 high
  await expect.poll(() => page.evaluate(() => window.visualViewport.height)).toBe(393);
  await expect.poll(() => gapBelowBar(page)).toBe(34);
  await page.evaluate(() => window.__turn()); // back to portrait
  await expect.poll(() => gapBelowBar(page)).toBe(34);
  await h.nameField(page).click();
  await expect.poll(() => gapBelowBar(page)).toBe(8);
});
