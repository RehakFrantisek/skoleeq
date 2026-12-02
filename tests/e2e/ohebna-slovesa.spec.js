// E2E testy nástroje Ohebná slovesa – ruština: hod kostkami, věta s mezerou, změna infinitivů a 320 px.
import { test, expect } from '@playwright/test';
import { watchErrors, expectNoHorizontalScroll } from './helpers.js';

const URL = '/vyklad/ohebna-slovesa/';
const KEY = 'vyukovy-portal:ohebna-slovesa:v1';
const PRONOUNS = ['я', 'ты', 'он', 'она', 'мы', 'они'];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL);
  await page.evaluate(k => localStorage.removeItem(k), KEY);
  await page.reload();
});

test('hod kostkami vytvoří větu s mezerou, nic se nekontroluje @smoke', async ({ page }) => {
  const errors = watchErrors(page);
  await page.getByRole('button', { name: 'Hodit kostkami' }).click();

  const person = (await page.locator('#word-person').textContent()).trim();
  const action = (await page.locator('#word-action').textContent()).trim();
  expect(PRONOUNS).toContain(person);
  expect(['читать', 'писать', 'учиться', 'работать', 'спать', 'отдыхать']).toContain(action);
  await expect(page.locator('#sentence .gap')).toBeVisible();
  await expect(page.locator('#sentence')).toContainText(`${action}.`);
  await expect(page.getByRole('button', { name: /řešení/ })).toHaveCount(0);
  await expect(page.locator('input, select')).toHaveCount(0);

  // mezerník hodí znovu
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(page.locator('#announce')).toContainText('Padlo:');
  expect(errors).toEqual([]);
});

test('změněné infinitivy padají na kostce a zůstanou uložené', async ({ page }) => {
  await page.locator('#words-box summary').click();
  await page.locator('#words').fill('играть\nгулять, петь, a, b, c, d');
  await expect(page.locator('#words-help')).toContainText('prvních 6');
  await page.getByRole('button', { name: 'Hodit kostkami' }).click();
  expect(['играть', 'гулять', 'петь', 'a', 'b', 'c']).toContain((await page.locator('#word-action').textContent()).trim());

  await page.reload();
  await expect(page.locator('#words-count')).toContainText('гулять');
  await page.locator('#words-box summary').click();
  await page.getByRole('button', { name: 'Vrátit výchozí infinitivy' }).click();
  await expect(page.locator('#words')).toHaveValue(/^читать\nписать/);
});

test('na šířce 320 px bez vodorovného scrollu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole('button', { name: 'Hodit kostkami' }).click();
  await expectNoHorizontalScroll(page);
});
