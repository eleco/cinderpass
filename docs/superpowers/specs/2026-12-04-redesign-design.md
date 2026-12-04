# Cinderpass redesign: calm single column, light and dark, flame-keyhole logo

Date: 2026-12-04 · Status: awaiting approval

## Why

The site works but looks busy and unattractive. The home page's first screen holds about ten
rounded, shadowed, tinted boxes (hero card, four feature cards, a form showing five idea chips and
every optional field), then a dark "How it works" panel, a second form, and two rows of links.
Nothing leads the eye. The owner wants it simpler and more attractive, and pointed to
[scrt.link](https://scrt.link) as the layout they like, open to improving on it.

Success: a first-time visitor sees one headline, one sentence and one box to type in, and can
create a link without reading anything else. Recipients see one clear card. The site looks like a
product someone would trust and want to share, ahead of the Phase 2 listings that will send
people to it.

## Goals

- Every page restyled in one consistent look: warm paper (light) with a dark mode.
- Home: one column, one box with two tabs, options folded away, everything else lower and quieter.
- A visitor can switch light/dark; the default follows the device.
- A logo: a flame with a keyhole cut out, used in the top bar, as the browser-tab icon, and on the
  link-preview image.

## Non-goals

- No change to how secrets, receipts or requests work (encryption, API, storage, rate limits).
- No new features, no new pages, no change to page copy beyond what the new layout needs
  (shorter hero text, labels for tabs and "More options").
- No design toolkit (Tailwind, component libraries); no new runtime dependencies.

## Anti-goals (a failure even if it "works")

- Any browser test or security property regressing: the plaintext, passphrase or key in the link
  ever leaving the browser; the two-click reveal; the 5-try lock.
- A flash of the wrong theme on load, or the theme switch needing JavaScript from anywhere but
  this site (the CSP allows only `'self'`).
- Options so hidden that people can't find the extra password or expiry.
- Contrast below WCAG AA in either mode.

## Approaches considered

1. **Restyle in place (chosen).** New design tokens with light and dark values, a rewritten
   `app/globals.css`, and restructured page layouts; components keep their logic and tests.
   Chosen: the whole look changes while nothing tested is rewritten.
2. Rebuild with Tailwind and ready-made components. Polished primitives and long-term consistency,
   but rewrites every page and form, adds a large toolchain, and re-risks working flows; about
   twice the work for a look option 1 also reaches.
3. Home page only, rest later. Fastest, but recipient pages would look different from the home
   page for a while, and the complaint covers every screen.

## Decided with the owner

- **Look:** mockup A, "warm paper". Background `#f7f4ee`, ink text `#1b2233`, white surfaces with a
  1px `#e6e1d8` border and a soft shadow, a dark ink primary button, one ember accent (`#e5483b`,
  gradient to `#ff7a45`) used sparingly: logo, links, small highlights, step numbers.
- **Dark mode:** mockup B, "ink and ember". Background `#12151f` with a faint ember glow at the
  top, surfaces `#1a1e2b`, borders `#2a3042`, text `#eef0f5`, muted `#a9b0bf`; the primary button
  becomes the ember gradient.
- **Switch:** a round ☀︎/☾ button in the top bar of every page. Default follows
  `prefers-color-scheme`; a choice is remembered in localStorage. Applied before first paint.
- **Logo:** the flame with a keyhole (mockup "3"). Next to the word "Cinderpass" in the top bar;
  also the favicon and on the link-preview image (`public/og.jpg`).
- **Home layout** (mockup A, top to bottom): top bar (logo left; "How it works", "Compare",
  "GitHub", theme switch right) · headline "Tell someone a secret. Then it's gone." · one sentence
  with one accent phrase · the box: tabs "Send a secret" / "Ask for one", a large textarea,
  "More options" (extra password, expiry, title) folded, primary button · a line of three small
  trust points ("Encrypted on your device", "Opens once", "See when it's read") · "Your links"
  (only when the browser has made links) · "How it works" as three numbered plain steps ·
  a short question list · a one-line footer.
- **Top bar on the content column:** the bar is limited to the same centre column as the page
  (about 584px on home and recipient pages, matching wider reading pages), so the logo lines up
  with the headline instead of sitting at the window's far left.
- **Phones (390px wide, mockup "mobile-and-bar"):** one column; the top bar keeps the logo, the
  theme switch and a ☰ button whose panel lists How it works, Compare tools, Password generator,
  FAQ and GitHub (✕ closes it); the two tabs split the box width evenly and never wrap; the main
  button is full width under "More options"; the options stack in one column; the three trust
  points wrap onto two lines.
- **Recipient pages** (mockup "recipient pages"): one card per page, the secret's title or the
  request label as a small tag, the main button full width, a one-line hint under it. After
  opening: the message in a code block, Copy, then the "make your own link" line. "How is this
  secure?" becomes a quiet link at the bottom. Footer: one line.

## Builder's calls (made by Claude, open to correction)

- **Tokens:** CSS custom properties on `:root` and `[data-theme="dark"]` (with
  `@media (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])`). Components use
  only tokens, never raw colours.
- **No flash:** a tiny inline script in `<head>` (allowed by the current CSP's `'unsafe-inline'`)
  sets `data-theme` from localStorage before paint. The switch is a client component.
- **Fonts:** keep the two self-hosted Google fonts already loaded at build time (Plus Jakarta Sans
  for text, Space Grotesk for headlines), so nothing new is fetched and the CSP is unchanged.
- **Width:** content column 560px for home and recipient pages, 720px for reading pages, wider
  (980px) only for the comparison table.
- **Idea chips** (Where the key is, Door code…): dropped from the home box to cut noise; the
  use-case pages keep their pre-filled templates, which do the same job.
- **"Ask for one" tab:** shows the request form (what you're asking for; note and link lifetime
  under "More options"). The tab choice is not remembered.
- **"More options":** opens automatically when a use-case page pre-fills a title; it folds back up
  when clicked again, keeping what was typed (changed after launch at the owner's request).
- **Feature cards on landing pages:** become a plain two-column list without boxes; FAQs become
  a simple divider list (as on scrt.link).
- **Architecture page diagram and the FAQ accordion:** restyled with the tokens, structure kept.
- **Footer:** one line of plain links (Architecture, FAQ, Compare, Password generator, GitHub,
  build hash), identical on every page.
- **Logo files:** one SVG component (`components/Logo.tsx`), `app/icon.svg` for the favicon, and
  the OG image regenerated with `scripts/make-og-image.mts` using the new logo and palette.
- **Mobile checks:** screenshots at 390px of every page; no horizontal scroll; tap targets at least
  44px high.

## Contrast (checked while building, WCAG AA)

Light: text/bg 14.5, muted/bg 5.4, muted/surface 5.9, button text 15.9, accent text `#c93d30` on bg 4.6
(the mockup's `#e5483b` measured 3.6, so text uses the deeper ember; the logo keeps its gradient),
accent-ink `#b8362b` 5.3, danger 5.8, success 5.3.
Dark: text/bg 16.0, muted/bg 8.4, muted/surface 7.6, accent/bg 7.8; the ember button carries dark ink
text `#12151f` (4.6–7.1 across the gradient) instead of white (2.6–4.0).

## Testing

- The 13 browser tests and 167 unit tests must pass unchanged in intent. Locators that depend on
  layout (labels, button names) stay the same; where "More options" hides a field, tests open it.
- Add: a browser test that the theme switch flips the theme and survives a reload, and that the
  first paint already has the stored theme (no flash); a check that no page scrolls sideways at
  390px.
- Screenshots of every page in both modes, looked at before shipping.
- Contrast of text and buttons checked against AA in both palettes.

## Left to the builder

Exact spacing, radii, shadow values, icon glyphs for the trust points, and the copy of the
one-line hints, within the look above.
