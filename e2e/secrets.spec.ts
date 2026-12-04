import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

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

async function createSecret(page: Page, options: { message: string; title?: string; passphrase?: string }) {
  await page.goto('/');
  await page.getByLabel('Your secret').fill(options.message);
  if (options.passphrase) await page.getByLabel('Extra password (optional)').fill(options.passphrase);
  if (options.title) await page.getByLabel('Title (optional)').fill(options.title);
  await page.getByRole('button', { name: 'Create secret link' }).click();
  const link = page.locator('form', { has: page.getByRole('button', { name: 'Copy link' }) }).locator('.code');
  await expect(link).toContainText('/secret/');
  return (await link.textContent())!.trim();
}

// The reveal takes two deliberate clicks, so chat-app link previews cannot burn a secret.
async function reveal(page: Page) {
  await page.getByRole('button', { name: 'Show the message' }).click();
  await page.getByRole('button', { name: /Tap again to open/ }).click();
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
  await expect(recipient.page.locator('.output .code')).toHaveText(message);
  await expect(recipient.page.getByText(/this link won't work again/)).toBeVisible();
  // Every recipient is invited to send their own.
  await expect(recipient.page.getByRole('link', { name: 'create your own one-time link' })).toHaveAttribute('href', '/');
  expect(recipient.traffic.some((entry) => entry.includes(new URL(link).pathname.replace('/secret/', '/api/retrieve/')))).toBe(true);
  expectNeverSent(recipient.traffic, keyOf(link), 'the key in the link');

  // Anyone opening it afterwards, including the recipient again, finds it gone.
  const later = await newPerson(browser);
  await later.page.goto(link);
  await expect(later.page.getByText('Secret already opened or destroyed')).toBeVisible();
  await expect(later.page.getByRole('button', { name: 'Show the message' })).toBeDisabled();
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
  await expect(recipient.page.getByText('Incorrect passphrase. 4 attempts remaining.')).toBeVisible();

  await passphrase.fill('correct horse');
  await reveal(recipient.page);
  await expect(recipient.page.locator('.output .code')).toHaveText('door code 4821');
  expectNeverSent(recipient.traffic, 'correct horse', 'the passphrase');
  expectNeverSent(recipient.traffic, keyOf(link), 'the key in the link');
});

test('the sender can delete a secret before it is opened', async ({ browser }) => {
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message: 'sent to the wrong person' });
  await sender.page.getByRole('button', { name: 'Delete message' }).click();
  await expect(sender.page.getByText('Message deleted. The link no longer works.')).toBeVisible();

  const recipient = await newPerson(browser);
  await recipient.page.goto(link);
  await expect(recipient.page.getByText('Secret already opened or destroyed')).toBeVisible();
  await expect(recipient.page.getByRole('button', { name: 'Show the message' })).toBeDisabled();
});

test('someone answers a request link, and only the requester reads the answer', async ({ browser }) => {
  const requester = await newPerson(browser);
  await requester.page.goto('/');
  await requester.page.getByLabel('What are you asking for?').fill('Gate code');
  await requester.page.getByLabel('Note to them (optional)').fill('Thanks!');
  await requester.page.getByRole('button', { name: 'Create request link' }).click();
  const requestCode = requester.page.locator('form', { has: requester.page.getByRole('button', { name: 'Create request link' }) }).locator('.code');
  await expect(requestCode).toContainText('/request/');
  const requestLink = (await requestCode.textContent())!.trim();

  const responder = await newPerson(browser);
  await responder.page.goto(requestLink);
  await expect(responder.page.getByRole('heading', { name: 'Someone asked you for a secret' })).toBeVisible();
  await expect(responder.page.getByText('Gate code', { exact: true })).toBeVisible();
  await expect(responder.page.getByText('Thanks!', { exact: true })).toBeVisible();
  await responder.page.getByLabel('Your answer').fill('1234#');
  await responder.page.getByRole('button', { name: 'Send privately' }).click();
  const answerCode = responder.page.locator('.output .code');
  await expect(answerCode).toContainText('/secret/');
  const answerLink = (await answerCode.textContent())!.trim();
  expectNeverSent(responder.traffic, '1234#', 'the answer');

  await requester.page.goto(answerLink);
  await reveal(requester.page);
  await expect(requester.page.locator('.output .code')).toHaveText('1234#');
  await expect(requester.page.locator('.output .badge')).toHaveText('Gate code');

  // The request accepted one answer; once read, the request link is closed too.
  await responder.page.goto(requestLink);
  await expect(responder.page.getByRole('heading', { name: 'Link closed' })).toBeVisible();
});

test('a link with a damaged key is refused without burning the secret', async ({ browser }) => {
  const sender = await newPerson(browser);
  const link = await createSecret(sender.page, { message: 'still here' });

  const recipient = await newPerson(browser);
  await recipient.page.goto(link.replace(/#k=.*/, '#k=damaged'));
  await reveal(recipient.page);
  await expect(recipient.page.getByText(/passphrase or decryption link is incorrect/)).toBeVisible();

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
  await sender.page.getByLabel('Avoid look-alikes (l, 1, O, 0)').check();
  await expect(generated).not.toHaveText(/[Il1O0o|]/);
  const password = (await generated.textContent())!;

  await sender.page.getByRole('button', { name: /Send it as a one-time link/ }).click();
  await expect(sender.page.getByLabel('Your secret')).toHaveValue(password);
  await sender.page.getByRole('button', { name: 'Create secret link' }).click();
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
    const box = sender.page.getByLabel('Your secret');
    await expect(box).not.toHaveValue('');
    await box.fill(`${await box.inputValue()}4821`);
    const message = await box.inputValue();
    await sender.page.getByRole('button', { name: 'Create secret link' }).click();
    const code = sender.page.locator('#send .output .code');
    await expect(code).toContainText('/secret/');

    const recipient = await newPerson(browser);
    await recipient.page.goto((await code.textContent())!.trim());
    await reveal(recipient.page);
    await expect(recipient.page.locator('.output .code')).toHaveText(message);
  });
}
