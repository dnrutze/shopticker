// Step 6: manifest, icons, head tags, safe areas, 44 × 44 (SPEC 25, 89-92).
// Only what a browser can check; installing on the iPhone is Step 7.
const { test, expect } = require('@playwright/test');
const zlib = require('zlib');
const h = require('./helpers');

const GREEN = [0x2e, 0x7d, 0x32];
const ICONS = [['icon-180.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]];
const KEYBOARD_PX = 336;

// ----- PNG reading (no libraries) -----
function pngInfo(buf) {
  const sig = '89504e470d0a1a0a';
  if (buf.subarray(0, 8).toString('hex') !== sig) throw new Error('not a PNG');
  return {
    width: buf.readUInt32BE(16), height: buf.readUInt32BE(20),
    bitDepth: buf[24], colorType: buf[25],
  };
}

// Decodes an 8-bit RGB or RGBA PNG into rows of [r, g, b] pixels.
function pngPixels(buf) {
  const info = pngInfo(buf);
  const channels = info.colorType === 6 ? 4 : 3;
  const idat = [];
  for (let pos = 8; pos < buf.length;) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    if (type === 'IDAT') idat.push(buf.subarray(pos + 8, pos + 8 + len));
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = info.width * channels;
  const rows = [];
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < info.height; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let add = 0;
      if (f === 1) add = a;
      else if (f === 2) add = b;
      else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 255;
    }
    const row = [];
    for (let x = 0; x < info.width; x++) {
      row.push([line[x * channels], line[x * channels + 1], line[x * channels + 2]]);
    }
    rows.push(row);
    prev = line;
  }
  return rows;
}

const isGreen = p => p.every((v, i) => Math.abs(v - GREEN[i]) <= 4);
const isWhite = p => p.every(v => v >= 250);

async function fetchFile(page, path) {
  const res = await page.request.get(path);
  expect(res.status(), path).toBe(200);
  return res;
}

async function readManifest(page) {
  const res = await fetchFile(page, '/manifest.json');
  return JSON.parse(await res.text());
}

// ----- Fake iOS keyboard and installed-app mode -----
async function fakeKeyboard(page) {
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
  }, KEYBOARD_PX);
}

async function fakeInstalled(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, get: () => true });
  });
}

// Pretends the phone has a 34 px home-indicator inset (env() is always 0 here).
async function fakeInset(page) {
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-bottom', '34px'));
}

// Space between the input bar (or the panel's name field) and the bottom of the visible area.
async function gapBelow(page, locator) {
  const b = await locator.boundingBox();
  const visible = await page.evaluate(() => window.visualViewport.height);
  return Math.round(visible - (b.y + b.height));
}

async function expectAll44(page) {
  const controls = page.locator('button:visible, input:visible, select:visible');
  const n = await controls.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const c = controls.nth(i);
    const b = await c.boundingBox();
    const what = await c.evaluate(el => el.id || el.className || el.textContent);
    expect(b.width, what + ' width').toBeGreaterThanOrEqual(44);
    expect(b.height, what + ' height').toBeGreaterThanOrEqual(44);
  }
}

// ===================================================================
test.describe('Manifest and icon files', () => {
  test('manifest.json has name, short_name, start_url, scope, display and colours', async ({ page }) => {
    const m = await readManifest(page);
    expect(m.name).toBe('ShopTicker');
    expect(m.short_name).toBe('ShopTicker');
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    expect(m.display).toBe('standalone');
    expect(m.background_color).toBe('#f4f4f4');
    expect(m.theme_color).toBe('#f4f4f4');
  });

  test('manifest icons are icon-192.png and icon-512.png, PNG files of exactly that size', async ({ page }) => {
    const m = await readManifest(page);
    expect(m.icons).toEqual([
      { src: './icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ]);
    for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512]]) {
      const info = pngInfo(await (await fetchFile(page, '/' + file)).body());
      expect([info.width, info.height], file).toEqual([size, size]);
    }
  });

  test('icon-180.png is 180 × 180 and is the apple-touch-icon', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('head link[rel="apple-touch-icon"]')).toHaveAttribute('href', './icon-180.png');
    const info = pngInfo(await (await fetchFile(page, '/icon-180.png')).body());
    expect([info.width, info.height]).toEqual([180, 180]);
  });

  test('all 3 icons are opaque 8-bit RGB (no alpha channel)', async ({ page }) => {
    for (const [file] of ICONS) {
      const info = pngInfo(await (await fetchFile(page, '/' + file)).body());
      expect([info.bitDepth, info.colorType], file).toEqual([8, 2]);
    }
  });

  test('each icon is a white cog with 8 teeth and a green hole on green, clear of the corners', async ({ page }) => {
    for (const [file, size] of ICONS) {
      const px = pngPixels(await (await fetchFile(page, '/' + file)).body());
      const at = (fx, fy) => px[Math.round(fy * (size - 1))][Math.round(fx * (size - 1))];
      // Background and the centre hole are green; the ring around the hole is white.
      expect(isGreen(at(0.5, 0.5)), file + ' hole').toBe(true);
      expect(isGreen(at(0.03, 0.03)), file + ' corner').toBe(true);
      expect(isWhite(at(0.5, 0.5 + 0.19)), file + ' ring').toBe(true);
      // Around a circle through the teeth there are exactly 8 white runs.
      const r = 0.305 * size;
      const samples = 720;
      const white = [];
      for (let i = 0; i < samples; i++) {
        const a = (2 * Math.PI * i) / samples;
        const x = Math.round(size / 2 + r * Math.cos(a));
        const y = Math.round(size / 2 + r * Math.sin(a));
        white.push(isWhite(px[y][x]));
      }
      let runs = 0;
      for (let i = 0; i < samples; i++) if (white[i] && !white[(i + samples - 1) % samples]) runs++;
      expect(runs, file + ' teeth').toBe(8);
      // Nothing white in the outer 15 % band, where iOS rounds the corners.
      let whiteNearEdge = 0;
      const band = Math.floor(0.15 * size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const inBand = x < band || y < band || x >= size - band || y >= size - band;
          if (inBand && !isGreen(px[y][x])) whiteNearEdge++;
        }
      }
      expect(whiteNearEdge, file + ' pixels near the edge').toBe(0);
    }
  });
});

// ===================================================================
test.describe('Page head', () => {
  test('links manifest, apple-touch-icon and icon with ./ paths that load with the right type', async ({ page }) => {
    await page.goto('/');
    const expected = [
      ['manifest', './manifest.json', /json/],
      ['apple-touch-icon', './icon-180.png', /^image\/png/],
      ['icon', './icon-192.png', /^image\/png/],
    ];
    for (const [rel, href, type] of expected) {
      const link = page.locator(`head link[rel="${rel}"]`);
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('href', href);
      const res = await fetchFile(page, href.replace('./', '/'));
      expect(res.headers()['content-type'], href).toMatch(type);
    }
  });

  test('no path in index.html or manifest.json starts with / or http', async ({ page }) => {
    const html = await (await fetchFile(page, '/')).text();
    const paths = [...html.matchAll(/\b(?:href|src)="([^"]*)"/g)].map(m => m[1]);
    expect(paths.length).toBeGreaterThanOrEqual(3);
    for (const p of paths) expect(p, p).toMatch(/^\.\//);
    const m = await readManifest(page);
    for (const p of [m.start_url, m.scope, ...m.icons.map(i => i.src)]) expect(p, p).toMatch(/^\.\//);
  });

  test('iOS meta tags, theme colour and viewport-fit=cover are present', async ({ page }) => {
    await page.goto('/');
    const meta = name => page.locator(`head meta[name="${name}"]`);
    await expect(meta('apple-mobile-web-app-capable')).toHaveAttribute('content', 'yes');
    await expect(meta('mobile-web-app-capable')).toHaveAttribute('content', 'yes');
    await expect(meta('apple-mobile-web-app-title')).toHaveAttribute('content', 'ShopTicker');
    await expect(meta('apple-mobile-web-app-status-bar-style')).toHaveAttribute('content', 'default');
    await expect(meta('theme-color')).toHaveAttribute('content', '#f4f4f4');
    const viewport = await meta('viewport').getAttribute('content');
    expect(viewport.split(',').map(s => s.trim())).toContain('viewport-fit=cover');
  });
});

// ===================================================================
test.describe('Safe areas', () => {
  test('normal Safari tab: layout unchanged even with a 34 px inset (8 px below the bar)', async ({ page }) => {
    await fakeKeyboard(page);
    await h.openApp(page);
    await fakeInset(page);
    await expect(page.locator('html')).not.toHaveClass(/standalone/);
    expect(await gapBelow(page, h.nameField(page))).toBe(8);
  });

  test('installed app, keyboard closed: 34 px below the input bar and below the panel', async ({ page }) => {
    await fakeKeyboard(page);
    await fakeInstalled(page);
    await h.openApp(page);
    await fakeInset(page);
    await expect(page.locator('html')).toHaveClass(/standalone/);
    expect(await gapBelow(page, h.nameField(page))).toBe(34);
    await h.add(page, 'Milk');
    await page.locator('#listsBtn').click();
    expect(await gapBelow(page, page.getByLabel('List name'))).toBe(34);
  });

  test('installed app, keyboard open: 8 px between the bar and the keyboard', async ({ page }) => {
    await fakeKeyboard(page);
    await fakeInstalled(page);
    await h.openApp(page);
    await fakeInset(page);
    await h.nameField(page).click();
    await expect.poll(() => page.evaluate(() => window.visualViewport.height)).toBe(852 - KEYBOARD_PX);
    await expect.poll(() => gapBelow(page, h.nameField(page))).toBe(8);
    await h.nameField(page).blur();
    await expect.poll(() => gapBelow(page, h.nameField(page))).toBe(34);
  });

  test('installed app without an inset (desktop, old phones): 8 px below the bar', async ({ page }) => {
    await fakeInstalled(page);
    await h.openApp(page);
    const b = await h.nameField(page).boundingBox();
    expect(Math.round(852 - (b.y + b.height))).toBe(8);
  });
});

// ===================================================================
test.describe('Tap targets', () => {
  test('every visible button, input and select is at least 44 × 44 in all three modes', async ({ page }) => {
    await h.openApp(page);
    await h.add(page, 'Milk');
    await h.add(page, 'Eggs', 6);
    await h.tick(page, 'Eggs');
    await expectAll44(page); // action row
    await h.edit(page, 'Milk');
    await expectAll44(page); // edit row
    await h.cancelButton(page).click();
    await page.clock.runFor(900);
    await page.locator('#listsBtn').click();
    await page.clock.runFor(900);
    await page.getByLabel('List name').fill('Weekly');
    await page.locator('#saveListBtn').click();
    await expect(page.locator('#savedLists li')).toHaveCount(1);
    await expectAll44(page); // panel with one saved list
  });
});
