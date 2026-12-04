// Renders scripts/og-image.html to public/og.jpg (1200x630), the image chat apps and social
// networks show for Cinderpass links. Run after editing the HTML: node scripts/make-og-image.mts
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(pathToFileURL('scripts/og-image.html').href);
await page.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 88 });
await browser.close();
console.log('Wrote public/og.jpg');
