// E2E testy nástroje Slepá mapa ČR: nastavení, průběh kola (klik / Další / klávesnice), vrstvy podkladu,
// ochrana před prozrazením řešení a šířka 320 px.
import { test, expect } from '@playwright/test';
import { watchErrors, expectNoHorizontalScroll } from './helpers.js';

const URL = '/vyklad/slepa-mapa/';
const kat = (page, id) => page.locator(`input[name="kategorie"][value="${id}"]`);

async function zacni(page, query = '?kat=mesta-krajska&podklad=kraje&n=5&poradi=abeceda') {
  await page.goto(URL + query);
  await page.getByRole('button', { name: /Začít/ }).click();
  await expect(page.locator('#task-nazev')).toBeVisible();
}

test('stránka se načte bez chyb a nastavení se předvyplní z adresy @smoke', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL + '?kat=reky,pohori&podklad=reky&n=10&poradi=abeceda');
  await expect(page.getByRole('heading', { level: 1, name: 'Slepá mapa ČR' })).toBeVisible();
  await expect(kat(page, 'reky')).toBeChecked();
  await expect(kat(page, 'pohori')).toBeChecked();
  await expect(kat(page, 'mesta-krajska')).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'S řekami' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#pocet')).toHaveValue('10');
  expect(errors).toEqual([]);
});

test('zaškrtávátka kategorií a předvolby se chovají správně', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('button', { name: 'Vše', exact: true }).click();
  for (const id of ['mesta-krajska', 'mesta-okresni', 'reky', 'pohori', 'kraje']) await expect(kat(page, id)).toBeChecked();
  await page.getByRole('button', { name: 'Jen krajská města' }).click();
  await expect(kat(page, 'mesta-okresni')).not.toBeChecked();
  await expect(kat(page, 'mesta-krajska')).toBeChecked();
  await page.getByRole('button', { name: 'Podrobná' }).click();
  await expect(page.locator('input[name="vrstva"][value="pohori"]')).toBeChecked();
});

test('Další nejdřív ukáže polohu, pak přejde na další objekt; Zpět se vrátí', async ({ page }) => {
  const errors = watchErrors(page);
  await zacni(page);
  await expect(page.locator('#task-nazev')).toHaveText('Brno');           // abecedně: Brno, České Budějovice, …
  await expect(page.locator('#progress')).toContainText('1 z 5');
  await expect(page.locator('#vysledek')).toBeHidden();
  await page.locator('#btn-dalsi').click();
  await expect(page.locator('#vysledek')).toBeVisible();
  await expect(page.locator('#vysledek')).toHaveAttribute('data-h', 'ukazano');
  await expect(page.locator('#mapa .spravne')).toBeVisible();
  await page.locator('#btn-dalsi').click();
  await expect(page.locator('#task-nazev')).not.toHaveText('Brno');
  await expect(page.locator('#progress')).toContainText('2 z 5');
  await expect(page.locator('#vysledek')).toBeHidden();
  await page.locator('#btn-zpet').click();
  await expect(page.locator('#task-nazev')).toHaveText('Brno');
  await expect(page.locator('#vysledek')).toBeVisible();   // už odhaleno, odpověď zůstává
  expect(errors).toEqual([]);
});

test('klik do mapy odhalí vzdálenost a hodnocení', async ({ page }) => {
  await zacni(page);
  const box = await page.locator('#mapa').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#vysledek')).toBeVisible();
  await expect(page.locator('#v-km')).toContainText('km');
  await expect(page.locator('#mapa .klik')).toBeVisible();
  await expect(page.locator('#mapa .spojnice')).toHaveCount(1);
  // druhý klik na stejný objekt už nic nepřepíše
  const km = await page.locator('#v-km').textContent();
  await page.mouse.click(box.x + 20, box.y + 20);
  await expect(page.locator('#v-km')).toHaveText(km);
});

test('klávesnice: šipka vpravo = Další, vlevo = Zpět; konec kola ukáže shrnutí', async ({ page }) => {
  await zacni(page, '?kat=mesta-krajska&podklad=slepa&n=5&poradi=abeceda');
  await page.keyboard.press('ArrowRight');                     // ukázat polohu
  await expect(page.locator('#vysledek')).toBeVisible();
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'Kolo hotovo' })).toBeVisible();
  await expect(page.locator('#konec-stats')).toContainText('Jen ukázáno');
  await expect(page.locator('#konec-stats .stat').last().locator('b')).toHaveText('5');
});

test('křížek z klávesnice: W/A/S/D a Enter vyhodnotí klik', async ({ page }) => {
  await zacni(page);
  await page.locator('#mapa').focus();
  await page.keyboard.press('d'); await page.keyboard.press('s');
  await page.keyboard.press('Enter');
  await expect(page.locator('#vysledek')).toBeVisible();
  await expect(page.locator('#v-km')).toContainText('km');
});

test('podklad: přepínání předvoleb mění viditelné vrstvy', async ({ page }) => {
  await zacni(page, '?kat=mesta-krajska&podklad=slepa&n=5&poradi=abeceda');
  const kraje = page.locator('#mapa .l-kraje'), reky = page.locator('#mapa .l-reky');
  await expect(kraje).toBeHidden();
  await page.locator('#podklad-seg').getByRole('button', { name: 'S kraji' }).click();
  await expect(kraje).toBeVisible();
  await expect(reky).toBeHidden();
  await page.locator('#podklad-seg').getByRole('button', { name: 'S řekami' }).click();
  await expect(reky).toBeVisible();
  await page.locator('#vrstvy-menu summary').click();
  await page.locator('#vrstvy-hra').getByLabel('Řeky').uncheck();
  await expect(reky).toBeHidden();
  await expect(page.locator('#podklad-seg button[aria-pressed="true"]')).toHaveText('S kraji');   // shoduje se s předvolbou
  await page.locator('#vrstvy-hra').getByLabel('Řeky').check();
  await page.locator('#vrstvy-hra').getByLabel('Hranice krajů').uncheck();
  await expect(page.locator('#podklad-seg button[aria-pressed="true"]')).toHaveCount(0);        // vlastní kombinace
  // obrys ČR nejde vypnout, takže mapa nikdy není prázdná
  await expect(page.locator('#vrstvy-hra input[value="obrys"]')).toBeDisabled();
  await expect(page.locator('#vrstvy-hra input[value="obrys"]')).toBeChecked();
  await expect(page.locator('#mapa path.l-obrys')).toBeVisible();
});

test('při hádání řeky se vrstva řek skryje, po odhalení vrátí', async ({ page }) => {
  await zacni(page, '?kat=reky&podklad=reky&n=5&poradi=abeceda');
  await expect(page.locator('#mapa .l-reky')).toBeHidden();
  await expect(page.locator('#skryto')).toBeVisible();
  await page.locator('#btn-dalsi').click();
  await expect(page.locator('#mapa .l-reky')).toBeVisible();
  await expect(page.locator('#mapa .odhaleni path.hl-cara').first()).toBeVisible();
  await expect(page.locator('#skryto')).toBeHidden();
});

test('při hádání města se hádané město nezobrazí jako orientační bod', async ({ page }) => {
  await zacni(page, '?kat=mesta-krajska&podklad=podrobna&n=5&poradi=abeceda');
  await expect(page.locator('#mapa .l-mesta text', { hasText: /^Brno$/ })).toBeHidden();
  await expect(page.locator('#mapa .l-mesta text', { hasText: /^Plzeň$/ })).toBeVisible();
  await page.locator('#btn-dalsi').click();
  await expect(page.locator('#mapa .l-mesta text', { hasText: /^Brno$/ })).toBeVisible();
});

test('nastavení se pamatuje a odkaz s nastavením jde zkopírovat', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.goto(URL);
  await page.getByRole('button', { name: 'Příroda' }).click();
  await page.reload();
  await expect(kat(page, 'reky')).toBeChecked();
  await page.getByRole('button', { name: /Zkopírovat odkaz/ }).click();
  await expect(page.locator('#odkaz-stav')).not.toBeEmpty();
});

test('na mobilu 320 px bez vodorovného posuvníku @mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(URL);
  await expect(page.locator('h1')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: /Začít/ }).click();
  await expect(page.locator('#task-nazev')).toBeVisible();
  await expectNoHorizontalScroll(page);
});
