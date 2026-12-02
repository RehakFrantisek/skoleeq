// E2E testy nástroje Ohebná slovesa – ruština: výběr sady, hod kostkami, řešení, vlastní infinitivy a 320 px.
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

test('hod kostkami vytvoří větu s mezerou, řešení doplní tvar @smoke', async ({ page }) => {
  const errors = watchErrors(page);
  await page.getByRole('button', { name: 'Začít házet' }).click();
  await expect(page.locator('#game')).toBeVisible();
  await page.getByRole('button', { name: 'Hodit kostkami' }).click();

  const person = (await page.locator('#word-person').textContent()).trim();
  const action = (await page.locator('#word-action').textContent()).trim();
  expect(PRONOUNS).toContain(person);
  expect(['читать', 'писать', 'учиться', 'работать', 'спать', 'отдыхать']).toContain(action);
  await expect(page.locator('#sentence .gap')).toBeVisible();
  await expect(page.locator('#sentence')).toContainText(`${action}.`);

  await page.getByRole('button', { name: 'Ukázat řešení' }).click();
  await expect(page.locator('#sentence .gap')).toHaveText(/долж/);

  // mezerník hodí znovu
  await page.locator('#game-h').click();
  await page.keyboard.press('Space');
  await expect(page.locator('#announce')).toContainText('Padlo:');
  expect(errors).toEqual([]);
});

test('vlastní infinitivy se uloží a objeví v tabulce', async ({ page }) => {
  await page.getByText('мочь').click();
  await page.locator('#words-box summary').click();
  await page.locator('#words').fill('играть, гулять, петь, a, b, c, d');
  await expect(page.locator('#words-help')).toContainText('prvních 6');
  await page.reload();
  await expect(page.getByRole('radio', { name: /мочь/ })).toBeChecked();
  await page.getByRole('button', { name: 'Začít házet' }).click();
  await expect(page.locator('#game-verb')).toHaveText('мочь');
  await expect(page.locator('#dice-table')).toContainText('гулять');
  await expect(page.locator('#dice-table tr')).toHaveCount(6);
});

test('na šířce 320 px bez vodorovného scrollu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: 'Začít házet' }).click();
  await page.getByRole('button', { name: 'Hodit kostkami' }).click();
  await expectNoHorizontalScroll(page);
});
