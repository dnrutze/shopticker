// Shared helpers. They act through the page like a user (labels, button names,
// visible text) and never call the app's own functions.
const { expect } = require('@playwright/test');

const MSG = {
  emptyName: 'Please enter a name.',
  duplicate: name => `${name} is already on the list.`,
  badQty: 'Quantity must be a whole number from 1 to 5000.',
  storageFailed: 'Storage failed — changes will not be kept.',
  unreadable: 'Saved list could not be read — starting empty.',
  cleared: n => (n === 1 ? '1 ticked item cleared.' : `${n} ticked items cleared.`),
};

// Fake clock: installed before the page loads; tests that check timing call
// freezeClock() and then move time on with page.clock.runFor(ms).
async function openApp(page) {
  await page.clock.install();
  await page.goto('/');
}

async function freezeClock(page) {
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
}

const nameField = page => page.getByLabel('Item name');
const qtyField = page => page.getByLabel('Quantity');
const unitField = page => page.getByLabel('Unit');
const addButton = page => page.getByRole('button', { name: 'Add', exact: true });
const saveButton = page => page.getByRole('button', { name: 'Save', exact: true });
const cancelButton = page => page.getByRole('button', { name: 'Cancel', exact: true });
const message = page => page.getByRole('status');
const rowNames = page => page.locator('#list li .name');
const rows = page => page.locator('#list li');
// "Clear ticked" changes its text to "Confirm (n)" while it waits, so it is
// found by its place in the action row.
const clearTicked = page => page.locator('#actions').getByRole('button', { name: /^(Clear ticked|Confirm \(\d\))$/ });

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The row whose visible text starts with "<name> — " (case-sensitive).
function row(page, name) {
  return rows(page).filter({
    has: page.locator('.name', { hasText: new RegExp('^' + escapeRegExp(name) + ' — ') }),
  });
}

async function add(page, name, qty, unit) {
  await nameField(page).fill(name);
  if (qty !== undefined) await qtyField(page).fill(String(qty));
  if (unit !== undefined) await unitField(page).selectOption(unit);
  await addButton(page).click();
}

async function tick(page, name) {
  await page.getByRole('button', { name: `Tick ${name}`, exact: true }).click();
}

async function untick(page, name) {
  await page.getByRole('button', { name: `Untick ${name}`, exact: true }).click();
}

async function edit(page, name) {
  await page.getByRole('button', { name: `Edit ${name}`, exact: true }).click();
}

// Exact list check: names, quantities, units, order and row count.
async function expectRows(page, texts) {
  await expect(rowNames(page)).toHaveText(texts);
}

async function readStorage(page, key) {
  return page.evaluate(k => localStorage.getItem(k), key);
}

async function writeStorage(page, key, value) {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
}

module.exports = {
  MSG, openApp, freezeClock,
  nameField, qtyField, unitField, addButton, saveButton, cancelButton, message,
  rowNames, rows, row, clearTicked,
  add, tick, untick, edit, expectRows, readStorage, writeStorage,
};
