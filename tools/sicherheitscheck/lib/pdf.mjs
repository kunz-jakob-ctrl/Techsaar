// HTML -> PDF über das mitgelieferte Chromium von Playwright.
// Der Druck läuft ohne Netz: das HTML bringt Schriften und Bilder selbst mit.
import { chromium } from 'playwright';

export async function druckePdf(html, zielPfad) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const ueberlauf = await page.evaluate(() => {
      const seite = document.querySelector('.seite');
      return seite ? seite.scrollHeight > seite.clientHeight + 1 : false;
    });
    await page.pdf({
      path: zielPfad,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    });
    return { ueberlauf };
  } finally {
    await browser.close();
  }
}
