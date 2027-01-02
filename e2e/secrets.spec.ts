import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { secretFields } from '../lib/secret-fields';

// Each person gets their own browser context: separate cookies, storage and history, like a
// different device. The sender's network traffic is recorded to check the core promises:
// the plaintext never leaves the sender's browser, and the key in the link never reaches
// the server.

type Person = { context: BrowserContext; page: Page; traffic: string[]; errors: string[] };

async function person(browser: Browser): Promise<Person> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const traffic: string[] = [];
  const errors: string[] = [];
  context.on('request', (request) => {
    traffic.push([request.url(), request.postData() ?? '', JSON.stringify(request.headers())].join('\n'));
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Expected API errors (404, 410, 403) are logged by Chrome as failed resource loads.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(message.text());
    }
  });
  return { context, page, traffic, errors };
}

const people: Person[] = [];
async function newPerson(browser: Browser) {
  const p = await person(browser);
  people.push(p);
  return p;
}

test.afterEach(async () => {
  for (const p of people.splice(0)) {
    // Script errors and CSP violations show up here.
    expect(p.errors, 'browser console errors').toEqual([]);
    await p.context.close();
  }
});

// The suite creates more secrets than the site allows from one address in a minute (10). When
// the site says to slow down, wait and press the button again, as a person would.
async function submitCreate(page: Page, form: Locator) {
  for (let attempt = 0; ; attempt++) {
    await form.getByRole('button', { name: 'Create secret link' }).click();
    const outcome = await Promise.race([
      // Once made, the link replaces the form ("Your link is ready").
      page.locator('.link-ready .code').waitFor({ timeout: 30_000 }).then(() => 'created', () => 'timeout'),
      form.getByText('Too many requests. Please slow down.').waitFor({ timeout: 30_000 }).then(() => 'limited', () => 'timeout'),
    ]);
    if (outcome === 'created') return;
    if (outcome !== 'limited' || attempt >= 4) throw new Error(`Could not create the link (${outcome})`);
    await page.waitForTimeout(15_000);
  }
}

// Optional fields sit under "More options" in each form; open it if it is still folded.
async function openOptions(page: Page, submitName: string) {
  const form = page.locator('form', { has: page.getByRole('button', { name: submitName }) });
  const more = form.getByRole('button', { name: 'More options' });
  if ((await more.getAttribute('aria-expanded')) === 'false') await more.click();
}

async function askForOne(page: Page) {
  await page.getByRole('tab', { name: 'Ask for one' }).click();
}

async function createSecret(page: Page, options: { message: string; title?: string; passphrase?: string }) {
  await page.goto('/');
  await page.getByLabel('Your secret').fill(options.message);
  if (options.passphrase || options.title) await openOptions(page, 'Create secret link');
  if (options.passphrase) await page.getByLabel('Extra password (optional)').fill(options.passphrase);
  if (options.title) await page.getByLabel('Title (optional)').fill(options.title);
  await submitCreate(page, page.locator('form', { has: page.getByRole('button', { name: 'Create secret link' }) }));
  const link = page.locator('form', { has: page.getByRole('button', { name: 'Copy link' }) }).locator('.code');
  await expect(link).toContainText('/secret/');
  return (await link.textContent())!.trim();
}

// The reveal takes two deliberate clicks, so chat-app link previews cannot burn a secret.
async function reveal(page: Page) {
  await page.getByRole('button', { name: 'Show the message' }).click();
  await page.getByRole('button', { name: /Tap again to open/ }).click();
}

// "Label: value" lines arrive as separate rows, each with its own Copy button; anything else
// as one block.
async function expectRevealed(page: Page, message: string) {
  const fields = secretFields(message);
  if (!fields.length) {
    await expect(page.locator('.output .code')).toHaveText(message);
    return;
  }
  await expect(page.locator('.field-row')).toHaveCount(fields.length);
  for (const [index, field] of fields.entries()) {
    const row = page.locator('.field-row').nth(index);
    await expect(row.locator('.field-label')).toHaveText(field.label);
    await expect(row.locator('.field-value')).toHaveText(field.value);
  }
}

const keyOf = (link: string) => decodeURIComponent(new URL(link).hash.replace(/^#k=/, ''));

function expectNeverSent(traffic: string[], value: string, what: string) {
  // Guard against a vacuous pass: the recorder must have seen the API calls themselves.
  expect(traffic.some((entry) => entry.includes('/api/')), 'API traffic was recorded').toBe(true);
  for (const entry of traffic) expect(entry, `${what} must never be sent`).not.toContain(value);
}

test('a secret is created, read once by someone else, then gone', async ({ browser }) => {
  const message = 'Wi-Fi: Café Ünïcode 🔑\nPassword: p@ss w0rd! <b>not html</b>';
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message, title: 'Wi-Fi' });

  expect(link).toMatch(/\/secret\/[A-Za-z0-9_-]+#k=/);
  // What did go to the server is ciphertext: the create call carried an encrypted payload.
  expect(sender.traffic.some((entry) => entry.includes('/api/secrets') && entry.includes('"ciphertext"'))).toBe(true);
  expectNeverSent(sender.traffic, 'p@ss w0rd!', 'the plaintext');

  const recipient = await newPerson(browser);
  await recipient.page.goto(link);
  await expect(recipient.page.getByText('Wi-Fi', { exact: true })).toBeVisible(); // title shown before opening
  await reveal(recipient.page);
  await expectRevealed(recipient.page, message);
  await expect(recipient.page.getByText(/this link won.t work again/)).toBeVisible();
  // Every recipient is invited to send their own.
  await expect(recipient.page.getByRole('link', { name: 'create your own one-time link' })).toHaveAttribute('href', '/');
  expect(recipient.traffic.some((entry) => entry.includes(new URL(link).pathname.replace('/secret/', '/api/retrieve/')))).toBe(true);
  expectNeverSent(recipient.traffic, keyOf(link), 'the key in the link');

  // Anyone opening it afterwards, including the recipient again, finds it gone.
  const later = await newPerson(browser);
  await later.page.goto(link);
  await expect(later.page.getByText('Secret already opened or destroyed')).toBeVisible();
  await expect(later.page.getByText(/Ask the sender for a new link/)).toBeVisible();
  await expect(later.page.getByRole('button', { name: 'Show the message' })).toHaveCount(0);
});

test('a passphrase is required, wrong guesses are counted, the right one opens it', async ({ browser }) => {
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message: 'door code 4821', passphrase: 'correct horse' });
  expectNeverSent(sender.traffic, 'correct horse', 'the passphrase');

  const recipient = await newPerson(browser);
  await recipient.page.goto(link);
  const passphrase = recipient.page.getByLabel('Enter the password they gave you');

  await passphrase.fill('wrong guess');
  await reveal(recipient.page);
  await expect(recipient.page.getByText('Wrong password. 4 attempts remaining.')).toBeVisible();

  await passphrase.fill('correct horse');
  await reveal(recipient.page);
  await expect(recipient.page.locator('.output .code')).toHaveText('door code 4821');
  expectNeverSent(recipient.traffic, 'correct horse', 'the passphrase');
  expectNeverSent(recipient.traffic, keyOf(link), 'the key in the link');
});

test('the sender can delete a secret before it is opened', async ({ browser }) => {
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message: 'sent to the wrong person' });
  await sender.page.getByRole('button', { name: 'Delete this link' }).click();
  await expect(sender.page.getByText('Message deleted. The link no longer works.')).toBeVisible();

  const recipient = await newPerson(browser);
  await recipient.page.goto(link);
  await expect(recipient.page.getByText('Secret already opened or destroyed')).toBeVisible();
  await expect(recipient.page.getByRole('button', { name: 'Show the message' })).toHaveCount(0);
});

test('someone answers a request link, and the answer comes back to the requester only', async ({ browser }) => {
  const requester = await newPerson(browser);
  await requester.page.goto('/');
  await askForOne(requester.page);
  await requester.page.getByLabel('What are you asking for?').fill('Gate code');
  await openOptions(requester.page, 'Create request link');
  await requester.page.getByLabel('Note to them (optional)').fill('Thanks!');
  await requester.page.getByRole('button', { name: 'Create request link' }).click();
  const requestCode = requester.page.locator('form', { has: requester.page.getByRole('button', { name: 'Create request link' }) }).locator('.code');
  await expect(requestCode).toContainText('/request/');
  const requestLink = (await requestCode.textContent())!.trim();
  expect(requestLink).toMatch(/#pk=/);
  await expect(requester.page.getByTestId('outbox-request')).toContainText('Waiting for their answer');

  const responder = await newPerson(browser);
  await responder.page.goto(requestLink);
  await expect(responder.page.getByRole('heading', { name: 'Someone asked you for a secret' })).toBeVisible();
  await expect(responder.page.getByText('Gate code', { exact: true })).toBeVisible();
  await expect(responder.page.getByText('Thanks!', { exact: true })).toBeVisible();
  await responder.page.getByLabel('Your answer').fill('1234#');
  await responder.page.getByRole('button', { name: 'Send privately' }).click();
  await expect(responder.page.getByText(/went straight back to the person who asked/)).toBeVisible();
  expectNeverSent(responder.traffic, '1234#', 'the answer');
  // The requester's public key is in the fragment, which the browser never sends.
  expectNeverSent(responder.traffic, new URL(requestLink).hash.slice(4), 'the public key in the link');

  // The answer turns up on the requester's own page.
  await requester.page.reload();
  const entry = requester.page.getByTestId('outbox-request');
  await expect(entry).toContainText('Answer received');
  await entry.getByRole('button', { name: 'Show answer' }).click();
  await expect(entry.locator('.code')).toHaveText('1234#');
  expectNeverSent(requester.traffic, '1234#', 'the answer');

  // Answered and opened: the request link is closed. (Same address, so reload.)
  await responder.page.reload();
  await expect(responder.page.getByRole('heading', { name: 'Link closed' })).toBeVisible();
});

test('a request link cut short before the # is refused', async ({ browser }) => {
  const requester = await newPerson(browser);
  await requester.page.goto('/');
  await askForOne(requester.page);
  await requester.page.getByLabel('What are you asking for?').fill('Alarm code');
  await requester.page.getByRole('button', { name: 'Create request link' }).click();
  const requestCode = requester.page.locator('form', { has: requester.page.getByRole('button', { name: 'Create request link' }) }).locator('.code');
  await expect(requestCode).toContainText('/request/');
  const cut = (await requestCode.textContent())!.trim().replace(/#.*/, '');

  const responder = await newPerson(browser);
  await responder.page.goto(cut);
  await expect(responder.page.getByRole('heading', { name: 'This link is incomplete' })).toBeVisible();
  await requester.page.getByTestId('outbox-request').getByRole('button', { name: 'Cancel request' }).click();
  await expect(requester.page.getByTestId('outbox-request')).toContainText('Cancelled by you');
  await requester.page.getByTestId('outbox-request').getByRole('button', { name: 'Remove from list' }).click();
});

test('the requester can cancel a request before it is answered', async ({ browser }) => {
  const requester = await newPerson(browser);
  await requester.page.goto('/');
  await askForOne(requester.page);
  await requester.page.getByLabel('What are you asking for?').fill('Wi-Fi password');
  await requester.page.getByRole('button', { name: 'Create request link' }).click();
  const requestForm = requester.page.locator('form', { has: requester.page.getByRole('button', { name: 'Create request link' }) });
  const requestCode = requestForm.locator('.code');
  await expect(requestCode).toContainText('/request/');
  const requestLink = (await requestCode.textContent())!.trim();

  await requestForm.getByRole('button', { name: 'Cancel request' }).click();
  await expect(requestForm.getByText('Request cancelled. The link no longer works.')).toBeVisible();
  await expect(requester.page.getByTestId('outbox-request')).toContainText('Cancelled by you');

  const responder = await newPerson(browser);
  await responder.page.goto(requestLink);
  await expect(responder.page.getByRole('heading', { name: 'Link closed' })).toBeVisible();
});

test('the sender sees wrong passphrase tries, then when the secret was opened', async ({ browser }) => {
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message: 'safe combo 31-7-12', title: 'Safe', passphrase: 'blue whale' });
  const entry = sender.page.getByTestId('outbox-secret').filter({ hasText: 'Safe' });
  await expect(entry).toContainText('Not opened yet');

  const recipient = await newPerson(browser);
  await recipient.page.goto(link);
  await recipient.page.getByLabel('Enter the password they gave you').fill('red whale');
  await reveal(recipient.page);
  await expect(recipient.page.getByText('Wrong password. 4 attempts remaining.')).toBeVisible();

  await sender.page.reload();
  await expect(entry).toContainText('1 wrong password try');

  await recipient.page.getByLabel('Enter the password they gave you').fill('blue whale');
  await reveal(recipient.page);
  await expect(recipient.page.locator('.output .code')).toHaveText('safe combo 31-7-12');

  await sender.page.reload();
  await expect(entry).toContainText('Opened');
  expectNeverSent(sender.traffic, keyOf(link), 'the key in the link');
});

test('a link with a damaged key is refused without burning the secret', async ({ browser }) => {
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message: 'still here' });

  const recipient = await newPerson(browser);
  await recipient.page.goto(link.replace(/#.*/, ''));
  await expect(recipient.page.getByText('This link is incomplete')).toBeVisible();

  await recipient.page.goto(link.replace(/#k=.*/, '#k=damaged'));
  await reveal(recipient.page);
  await expect(recipient.page.getByText(/password or the link is incorrect/)).toBeVisible();

  // The intact link still works: a malformed key is rejected before the burn.
  const intact = await newPerson(browser);
  await intact.page.goto(link);
  await reveal(intact.page);
  await expect(intact.page.locator('.output .code')).toHaveText('still here');
});

test('a pasted secret link shows a branded preview card, without revealing anything', async ({ request }) => {
  // What chat apps and social networks fetch to build their link preview.
  const page = await request.get('/secret/preview-check');
  const html = await page.text();
  const meta = (property: string) => new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`).exec(html)?.[1];
  expect(meta('og:title')).toBe('Someone sent you a secret — Cinderpass');
  expect(meta('twitter:card')).toBe('summary_large_image');
  expect(meta('robots')).toBe('noindex, nofollow');
  const image = await request.get(new URL(meta('og:image')!).pathname);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/jpeg');
});

test('a generated password is sent as a one-time link and arrives intact', async ({ browser }) => {
  const sender = await newPerson(browser);
  await sender.page.goto('/password-generator');
  const generated = sender.page.getByTestId('generated-password');
  await expect(generated).toHaveText(/^\S{20}$/);
  const first = (await generated.textContent())!;
  await sender.page.getByLabel('Avoid look-alikes (l, 1, O, 0)').check();
  // Changing an option makes a new password; wait for it before reading it.
  await expect(generated).not.toHaveText(first);
  await expect(generated).not.toHaveText(/[Il1O0o|]/);
  const password = (await generated.textContent())!;

  await sender.page.getByRole('button', { name: /Send it as a one-time link/ }).click();
  await expect(sender.page.getByLabel('Your secret')).toHaveValue(password);
  await submitCreate(sender.page, sender.page.locator('#send'));
  const code = sender.page.locator('#send .output .code');
  await expect(code).toContainText('/secret/');
  const link = (await code.textContent())!.trim();
  expectNeverSent(sender.traffic, password, 'the generated password');

  const recipient = await newPerson(browser);
  await recipient.page.goto(link);
  await reveal(recipient.page);
  await expect(recipient.page.locator('.output .code')).toHaveText(password);
});

for (const path of ['/share-door-code', '/share-wifi-password', '/send-password-to-employee']) {
  test(`the form on ${path} starts from a template and sends a working link`, async ({ browser }) => {
    const sender = await newPerson(browser);
    await sender.page.goto(path);
    if (path === '/share-door-code') {
      // The pre-filled title opens "More options" by itself.
      await expect(sender.page.getByLabel('Title (optional)')).toBeVisible();
      await expect(sender.page.getByLabel('Title (optional)')).toHaveValue('Door code');
    }
    const box = sender.page.getByLabel('Your secret');
    await expect(box).not.toHaveValue('');
    await box.fill(`${await box.inputValue()}4821`);
    const message = await box.inputValue();
    await submitCreate(sender.page, sender.page.locator('#send'));
    const code = sender.page.locator('#send .output .code');
    await expect(code).toContainText('/secret/');

    const recipient = await newPerson(browser);
    await recipient.page.goto((await code.textContent())!.trim());
    await reveal(recipient.page);
    await expectRevealed(recipient.page, message);
  });
}

test('five wrong guesses lock a secret, and the sender sees it and can delete another from the list', async ({ browser }) => {
  const sender = await newPerson(browser);
  const locked = await createSecret(sender.page, { message: 'never shown', title: 'Alarm', passphrase: 'right one' });
  await createSecret(sender.page, { message: 'sent by mistake', title: 'Wrong person' });

  const guesser = await newPerson(browser);
  await guesser.page.goto(locked);
  const passphrase = guesser.page.getByLabel('Enter the password they gave you');
  for (let left = 4; left >= 0; left--) {
    await passphrase.fill(`guess ${left}`);
    await reveal(guesser.page);
    await expect(guesser.page.getByText(left ? `Wrong password. ${left} attempt${left === 1 ? '' : 's'} remaining.` : 'Wrong password. This secret is now locked.')).toBeVisible();
  }

  await sender.page.reload();
  const alarm = sender.page.getByTestId('outbox-secret').filter({ hasText: 'Alarm' });
  await expect(alarm).toContainText('Locked after 5 wrong passwords');

  // Delete the other one from the list; its link then no longer works.
  const mistake = sender.page.getByTestId('outbox-secret').filter({ hasText: 'Wrong person' });
  await mistake.getByRole('button', { name: 'Delete' }).click();
  await expect(mistake).toContainText('Deleted by you');
  await alarm.getByRole('button', { name: 'Delete' }).click();
  await expect(alarm).toContainText('Deleted by you');
  expectNeverSent(sender.traffic, 'sent by mistake', 'the plaintext');
});

test('the theme switch flips the colours and survives a reload without a flash', async ({ page }) => {
  await page.goto('/');
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const before = await theme();
  expect(before === 'light' || before === 'dark').toBe(true);
  const colourBefore = await background();

  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
  const chosen = before === 'light' ? 'dark' : 'light';
  expect(await theme()).toBe(chosen);
  expect(await background()).not.toBe(colourBefore);

  // Set before the page draws: already right when the HTML has only just been parsed.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  expect(await theme()).toBe(chosen);
});

const PHONE_PATHS = [
  '/', '/faq', '/architecture', '/secret-sharing-tools', '/password-generator', '/share-door-code',
  '/share-wifi-password', '/send-password-to-employee', '/secure-password-sharing', '/one-time-link',
  '/send-secret-message', '/blog', '/blog/share-a-password-with-a-qr-code', '/secret/preview-check', '/request/preview-check',
];

// Wide content (the comparison table) may scroll inside its own box; the page itself must not.
test('no page scrolls sideways on phones', async ({ browser }) => {
  for (const width of [390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 800 } });
    const page = await context.newPage();
    for (const path of PHONE_PATHS) {
      await page.goto(path);
      await page.locator('footer').waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
    await context.close();
  }
});

test('the old comparison page address redirects to the new one', async ({ request }) => {
  const res = await request.get('/one-time-secret-alternatives', { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(new URL(res.headers()['location']).pathname).toBe('/secret-sharing-tools');
});

test('a secret link can be shared via the native share sheet or scanned from its QR code', async ({ browser }) => {
  const sender = await newPerson(browser);
  await sender.context.addInitScript(() => {
    (window as unknown as { __shared?: unknown[] }).__shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: unknown) => {
        (window as unknown as { __shared: unknown[] }).__shared.push(data);
      },
    });
  });

  const link = await createSecret(sender.page, { message: 'qr-and-share-secret', title: 'Lobby Wi-Fi' });
  await sender.page.getByRole('button', { name: 'Share link' }).click();
  const shared = await sender.page.evaluate(() => (window as unknown as { __shared: { title: string; url: string }[] }).__shared);
  expect(shared).toEqual([{ title: 'Lobby Wi-Fi', url: link }]);

  await sender.page.getByRole('button', { name: 'QR code' }).click();
  const svg = sender.page.getByRole('img', { name: 'QR code for this link' });
  await expect(svg).toBeVisible();

  // Rasterize the live SVG rendered by Chromium and decode its pixels with jsQR, like a phone camera.
  const raster = await svg.evaluate(async (el) => {
    const xml = new XMLSerializer().serializeToString(el);
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    await img.decode();
    const dim = 320;
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.drawImage(img, 0, 0, dim, dim);
    const { data } = ctx.getImageData(0, 0, dim, dim);
    return { dim, pixels: Array.from(data) };
  });
  const decoded = jsQR(new Uint8ClampedArray(raster.pixels), raster.dim, raster.dim);
  expect(decoded?.data).toBe(link);
  expectNeverSent(sender.traffic, keyOf(link), 'the key in the link');

  const recipient = await newPerson(browser);
  await recipient.page.goto(decoded!.data);
  await reveal(recipient.page);
  await expect(recipient.page.locator('.output .code')).toHaveText('qr-and-share-secret');
});

// Right after a deploy, a Cloudflare location still on the old version answers the new
// version's scripts with the 404 page. The page reloads itself once and comes back working.
test('a script answered with the 404 page during a deploy makes the page reload once and work', async ({ page }) => {
  let broken = '';
  await page.route('**/_next/static/chunks/*.js', (route) => {
    if (broken) return route.continue();
    broken = route.request().url();
    return route.fulfill({ status: 404, contentType: 'text/html', body: '<!DOCTYPE html><title>Not found</title>' });
  });
  // Counted as page requests: the reload cuts the first page off before its load event.
  let loads = 0;
  page.on('request', (request) => { if (request.resourceType() === 'document') loads++; });

  await page.goto('/');
  // The theme switch only responds once React is running, so this proves the scripts loaded.
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);

  expect(broken, 'a script was broken').not.toBe('');
  expect(loads, 'page loads').toBe(2);
});
