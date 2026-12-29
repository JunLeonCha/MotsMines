import { test, expect, type Page } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client, type Room } from '@colyseus/sdk';
const data = JSON.parse(
  readFileSync(new URL('../../data/generated/lexicon-v1.json', import.meta.url), 'utf8'),
) as { words: string[]; common: string[] };
// Tests see the lexicon on disk, never through a browser or public game endpoint.
const screenshots = new URL('../../docs/screenshots/', import.meta.url);
async function capture(page: Page, name: string): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: fileURLToPath(new URL(name, screenshots)), fullPage: true });
}
async function ready(page: Page) {
  await page.getByRole('button', { name: 'Je suis prêt', exact: true }).click();
}
async function profile(page: Page, name: string) {
  await page.goto('/');
  await page.getByLabel('Ton pseudo', { exact: false }).fill(name);
}
async function expectGameFitsViewport(page: Page): Promise<void> {
  const layout = await page.evaluate(() => {
    const selectors = [
      '.site-header',
      '.room-toolbar',
      '.party-heading',
      '.party-controls',
      '.party-prompt',
      '.party-submission',
      '.secret-info',
      '.party-rules',
      '.last-word',
      '.game-error',
      '.site-footer',
      '.party-seat',
    ];
    return {
      width: innerWidth,
      height: innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      elements: selectors.flatMap((selector) =>
        Array.from(document.querySelectorAll(selector), (element) => {
          const box = element.getBoundingClientRect();
          return { selector, top: box.top, bottom: box.bottom, left: box.left, right: box.right };
        }),
      ),
    };
  });
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width);
  expect(layout.scrollHeight).toBeLessThanOrEqual(layout.height + 1);
  for (const element of layout.elements) {
    const label = `${element.selector} at ${layout.width}×${layout.height}`;
    expect(element.top, label).toBeGreaterThanOrEqual(-1);
    expect(element.bottom, label).toBeLessThanOrEqual(layout.height + 1);
    expect(element.left, label).toBeGreaterThanOrEqual(-1);
    expect(element.right, label).toBeLessThanOrEqual(layout.width + 1);
  }
}
test('two independent players: invitation, secret traps, valid word, timeout, results, rematch and reload', async ({
  browser,
}) => {
  mkdirSync(screenshots, { recursive: true });
  const ca = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
      reducedMotion: 'reduce',
    }),
    cb = await browser.newContext({
      viewport: { width: 1280, height: 1000 },
      reducedMotion: 'reduce',
    });
  const a = await ca.newPage(),
    b = await cb.newPage();
  const errors: string[] = [];
  a.on('pageerror', (e) => errors.push(e.message));
  b.on('pageerror', (e) => errors.push(e.message));
  await profile(a, 'Alice');
  await capture(a, '01-accueil.png');
  await a.getByRole('button', { name: 'Créer mon salon' }).click();
  await expect(a.getByTestId('room-code')).toBeVisible();
  const code = await a.getByTestId('room-code').innerText();
  await expect(a.getByRole('slider')).toHaveCount(0);
  // Invitation opens the join form without exposing a reconnection token.
  await b.goto('/salon/' + code);
  await b.getByLabel('Ton pseudo', { exact: false }).fill('Basile');
  await expect(b.getByLabel('Code du salon')).toHaveValue(code);
  await b.getByRole('button', { name: /Rejoindre le salon/ }).click();
  await expect(a.locator('.lobby-player')).toHaveCount(2);
  await a.getByLabel('Vies par personne').selectOption('1');
  await ready(a);
  await ready(b);
  await expect(a.getByRole('button', { name: 'Lancer la partie' })).toBeEnabled();
  await capture(a, '02-salon.png');
  await a.getByRole('button', { name: 'Lancer la partie' }).click();
  await expect(a.getByLabel('Ton mot', { exact: true })).toBeFocused();
  await capture(a, '03-partie.png');
  const fragment = (await a.getByTestId('fragment').innerText()).toLowerCase();
  await expect(a.locator('.table-bomb')).toHaveText('');
  await expect(
    a.locator('[role=timer], [role=progressbar], .table-bomb-ring, .global-clock'),
  ).toHaveCount(0);
  await expect(a.locator('.party-table')).not.toHaveAttribute('data-bomb-deadline');
  await expect(a.locator('.secret-count')).toHaveText('8');
  await expect(a.locator('.secret-markers span')).toHaveCount(8);
  await expect(b.locator('.secret-count')).toHaveText('8');
  // A malformed answer keeps the same turn open and gives a useful error.
  await a.getByLabel('Ton mot', { exact: true }).fill('deux mots');
  await a.getByRole('button', { name: 'Envoyer le mot' }).click();
  await expect(a.getByRole('alert')).toContainText('Un seul mot');
  await a.setViewportSize({ width: 1280, height: 720 });
  await expectGameFitsViewport(a);
  const word = data.words.find((w) => w.includes(fragment) && !data.common.includes(w))!;
  await a.getByLabel('Ton mot', { exact: true }).fill(word);
  await a.getByRole('button', { name: 'Envoyer le mot' }).click();
  await expect(b.getByLabel('Ton mot', { exact: true })).toBeFocused();
  await expect(a.locator('.last-word')).toBeVisible();
  await expectGameFitsViewport(a);
  await b.setViewportSize({ width: 390, height: 844 });
  await expectGameFitsViewport(b);

  await b.reload();
  await expect(b.getByLabel('Ton mot', { exact: true })).toBeFocused();

  // The browser cannot read secret traps. Let the second player's clock expire.
  await expect(a.locator('.winner-sticker')).toHaveText('DERNIER DEBOUT !', { timeout: 20_000 });
  await expect(a.locator('.champion')).toContainText('Alice');
  await capture(a, '04-resultats.png');
  await a.getByRole('button', { name: 'Prêt pour la revanche', exact: true }).click();
  await b.getByRole('button', { name: 'Prêt pour la revanche', exact: true }).click();
  await a.getByRole('button', { name: 'C’est reparti !' }).click();
  await expect(a.getByLabel('Ton mot', { exact: true })).toBeVisible();
  await expect(a.locator('.party-seat').first()).toContainText('0 mot');
  expect(errors).toEqual([]);
  await a.getByRole('button', { name: 'Quitter', exact: false }).click();
  await b.getByRole('button', { name: 'Quitter', exact: false }).click();
  await ca.close();
  await cb.close();
});
test('mobile, keyboard, preferences, reduced motion and unavailable storage', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await profile(page, 'Chloé');
  await page.getByRole('button', { name: 'Avatar 4 🐸' }).click();
  await page.getByRole('button', { name: '♫ Son activé' }).click();
  await page.getByLabel('Animations réduites').check();
  await page.getByRole('button', { name: 'Créer mon salon' }).click();
  await expect(page.getByTestId('room-code')).toBeVisible();
  mkdirSync(screenshots, { recursive: true });
  await capture(page, '05-mobile.png');
  await page.reload();
  await expect(page.getByTestId('room-code')).toBeVisible();
  await expect(page.getByLabel('Animations réduites')).toBeChecked();
  await expect(page.getByRole('button', { name: '♫ Son coupé' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Quitter', exact: false }).click();
  await expect(page.getByLabel('Ton pseudo', { exact: false })).toHaveValue('Chloé');
  await page.getByRole('button', { name: 'Réinitialiser mes préférences' }).click();
  await expect(page.getByLabel('Ton pseudo', { exact: false })).toHaveValue('');
  await page.reload();
  await expect(page.getByLabel('Ton pseudo', { exact: false })).toHaveValue('');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Denied', 'SecurityError');
      },
    });
  });
  await page.reload();
  await page.getByLabel('Ton pseudo', { exact: false }).fill('Sans stockage');
  await page.getByRole('button', { name: 'Créer mon salon' }).click();
  await expect(page.getByTestId('room-code')).toBeVisible();
});
test('rules dialog works with keyboard focus and Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Comment jouer' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fermer les règles' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /Compris, on joue/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Comment jouer' })).toBeFocused();
});

test('four players share clockwise targets, changing syllables and room-wide duplicate protection', async ({
  browser,
}) => {
  const contexts = await Promise.all(
    Array.from({ length: 4 }, () =>
      browser.newContext({ viewport: { width: 1440, height: 1200 }, reducedMotion: 'reduce' }),
    ),
  );
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const names = ['Alice', 'Basile', 'Chloé', 'Diego'];
  const avatars = ['Avatar 2 🦊', 'Avatar 4 🐸', 'Avatar 3 👾', 'Avatar 6 🤖'];
  for (let index = 0; index < 4; index++) {
    await profile(pages[index]!, names[index]!);
    await pages[index]!.getByRole('button', { name: avatars[index]! }).click();
  }
  const a = pages[0]!;
  await a.getByRole('button', { name: 'Créer mon salon' }).click();
  const code = await a.getByTestId('room-code').innerText();
  for (let index = 1; index < 4; index++) {
    const page = pages[index]!;
    await page.getByRole('button', { name: 'J’ai un code', exact: true }).click();
    await page.getByLabel('Code du salon').fill(code);
    await page.getByRole('button', { name: /Rejoindre le salon/ }).click();
    await expect(a.locator('.lobby-player')).toHaveCount(index + 1);
  }
  await Promise.all(pages.map(ready));
  await a.getByRole('button', { name: 'Lancer la partie' }).click();
  await expect(a.getByLabel('Ton mot', { exact: true })).toBeFocused();
  await expect(a.locator('.party-table')).toHaveAttribute('data-player-count', '4');
  await expect(a.locator('.seat-name')).toHaveText(names);
  await capture(a, '06-arene-circulaire.png');
  await a.setViewportSize({ width: 390, height: 844 });
  expect(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await capture(a, '07-arene-mobile.png');
  await a.setViewportSize({ width: 1440, height: 1200 });
  const submitted = new Set<string>();
  let previousFragment = '';
  let firstWord = '';
  for (let index = 0; index < 4; index++) {
    const active = pages[index]!;
    await expect(active.getByLabel('Ton mot', { exact: true })).toBeFocused();
    const fragment = (await active.getByTestId('fragment').innerText()).toLowerCase();
    expect(fragment).not.toBe(previousFragment);
    previousFragment = fragment;
    for (const page of pages) {
      await expect(page.locator('.party-table')).toHaveAttribute('data-bomb-number', '1');
      await expect(page.locator('.party-seat[data-active=true] .seat-name')).toHaveText(
        names[index]!,
      );
      await expect(page.getByTestId('fragment')).toHaveText(fragment.toUpperCase());
      await expect(page.locator('.party-pointer')).toHaveAttribute(
        'data-angle',
        String(index * 90),
      );
    }
    if (index === 1) {
      await active.getByLabel('Ton mot', { exact: true }).fill(firstWord.toUpperCase());
      await active.getByLabel('Ton mot', { exact: true }).press('Enter');
      await expect(active.getByRole('alert')).toContainText('déjà été proposé');
    }
    const word = data.words.find(
      (w) => w.includes(fragment) && !data.common.includes(w) && !submitted.has(w),
    )!;
    if (index === 0) firstWord = word;
    submitted.add(word);
    await active.getByLabel('Ton mot', { exact: true }).fill(word);
    await active.getByLabel('Ton mot', { exact: true }).press('Enter');
  }
  await expect(a.getByLabel('Ton mot', { exact: true })).toBeFocused();
  await expect(a.locator('.party-pointer')).toHaveAttribute('data-angle', '360');

  // Keep the departed player's seat and point past it, still clockwise.
  await a.getByLabel('Ton mot', { exact: true }).fill('brouillon');
  await pages[1]!.getByRole('button', { name: /Quitter/ }).click();
  await expect(a.locator('.party-seat').nth(1)).toHaveAttribute('data-eliminated', 'true');
  await expect(a.getByLabel('Ton mot', { exact: true })).toHaveValue('brouillon');
  const fragment = (await a.getByTestId('fragment').innerText()).toLowerCase();
  expect(fragment).not.toBe(previousFragment);
  const word = data.words.find(
    (w) => w.includes(fragment) && !data.common.includes(w) && !submitted.has(w),
  )!;
  await a.getByLabel('Ton mot', { exact: true }).fill(word);
  await a.getByLabel('Ton mot', { exact: true }).press('Enter');
  await expect(pages[2]!.getByLabel('Ton mot', { exact: true })).toBeFocused();
  await expect(a.locator('.party-pointer')).toHaveAttribute('data-angle', '540');

  await expect(a.locator('.party-seat')).toHaveCount(4);
  await Promise.all(contexts.map((context) => context.close()));
});

test('ten live players fit the same circular arena on desktop and small phones', async ({
  page,
}) => {
  const peers: Room[] = [];
  try {
    await page.setViewportSize({ width: 1440, height: 1200 });
    await profile(page, 'Alice');
    await page.getByRole('button', { name: 'Créer mon salon' }).click();
    const code = await page.getByTestId('room-code').innerText();
    const client = new Client('http://127.0.0.1:2567');
    for (let index = 1; index < 10; index++) {
      const room = await client.joinById(code, {
        nickname: 'Joueur ' + (index + 1),
        avatar: index % 8,
      });
      room.onMessage('game:state', () => {});
      room.onMessage('command:error', () => {});
      peers.push(room);
    }
    await expect(page.locator('.lobby-player')).toHaveCount(10);
    for (const room of peers) room.send('lobby:ready', { ready: true });
    await ready(page);
    await page.getByRole('button', { name: 'Lancer la partie' }).click();
    await expect(page.locator('.party-arena')).toBeVisible();
    await expectGameFitsViewport(page);
    await expect(page.getByLabel('Ton mot', { exact: true })).toBeVisible();
    await expect(page.locator('.party-seat')).toHaveCount(10);
    await capture(page, '08-arene-dix-joueurs.png');
    for (const viewport of [
      { width: 1734, height: 974 },
      { width: 1366, height: 768 },
      { width: 1280, height: 720 },
      { width: 1024, height: 600 },
      { width: 960, height: 844 },
      { width: 760, height: 844 },
      { width: 390, height: 844 },
      { width: 320, height: 844 },
    ]) {
      const { width } = viewport;
      await page.setViewportSize(viewport);
      await expectGameFitsViewport(page);
      if (width === 1366) await capture(page, '11-partie-100vh.png');
      const boxes = await page.locator('.party-seat').evaluateAll((seats) =>
        seats.map((seat) => {
          const r = seat.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w).toBeLessThanOrEqual(width);
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!,
            b = boxes[j]!;
          const overlaps =
            a.x < b.x + b.w - 0.5 &&
            b.x < a.x + a.w - 0.5 &&
            a.y < b.y + b.h - 0.5 &&
            b.y < a.y + a.h - 0.5;
          expect(
            overlaps,
            `seats ${i} and ${j} overlap at ${width}px: ${JSON.stringify({ a, b })}`,
          ).toBe(false);
        }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await capture(page, '09-arene-dix-mobile.png');
    await page.getByRole('button', { name: /Quitter/ }).click();
  } finally {
    await Promise.all(peers.map((room) => room.leave().catch(() => {})));
  }
});

test('the bomb has no text or clock, accelerates its red animation and respects reduced motion', async ({
  page,
}) => {
  let peer: Room | undefined;
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await profile(page, 'Alice');
    await expect(page.locator('body')).not.toContainText(/\+\s*3\s*(?:s\b|secondes)/);
    await page.getByRole('button', { name: 'Créer mon salon' }).click();
    const code = await page.getByTestId('room-code').innerText();
    await expect(page.locator('.bomb-brief')).toContainText('Fie-toi à la bombe');
    await expect(page.locator('body')).not.toContainText(/\d+\s*(?:s\b|secondes)/);
    peer = await new Client('http://127.0.0.1:2567').joinById(code, {
      nickname: 'Basile',
      avatar: 3,
    });
    peer.onMessage('game:state', () => {});
    peer.onMessage('command:error', () => {});
    peer.send('lobby:ready', { ready: true });
    await ready(page);
    await page.getByRole('button', { name: 'Lancer la partie' }).click();
    await expect(page.getByLabel('Ton mot', { exact: true })).toBeVisible();
    await expect(page.locator('.table-bomb')).toHaveText('');
    await expect(
      page.locator(
        '[role=timer], [role=progressbar], .table-bomb-ring, .table-time, .global-clock, [style*="--progress"]',
      ),
    ).toHaveCount(0);
    await expect(page.locator('.party-table')).not.toHaveAttribute('data-bomb-deadline');
    expect(
      await page
        .getByTestId('fragment')
        .evaluate((el) => !document.querySelector('.table-bomb')!.contains(el)),
    ).toBe(true);
    await expect(page.locator('body')).not.toContainText(/\d+\s*(?:s\b|secondes)/);
    const timing = () =>
      page.locator('.table-bomb').evaluate((el) => ({
        shake: parseFloat(getComputedStyle(el).animationDuration),
        blink: parseFloat(
          getComputedStyle(el.querySelector('.bomb-skin')!, '::after').animationDuration,
        ),
      }));
    const calm = await timing();
    expect(calm.shake).toBeGreaterThan(0);
    expect(calm.blink).toBeGreaterThan(0);
    await expect(page.locator('.bomb-visual')).toHaveAttribute('data-urgency', 'danger');
    const danger = await timing();
    expect(danger.shake).toBeLessThan(calm.shake);
    expect(danger.blink).toBeLessThan(calm.blink);
    await expect(page.locator('.bomb-visual')).toHaveAttribute('data-urgency', 'critical');
    const critical = await timing();
    expect(critical.shake).toBeLessThan(danger.shake);
    expect(critical.blink).toBeLessThan(danger.blink);
    expect(critical.blink).toBeGreaterThanOrEqual(0.65);
    await expect
      .poll(
        () =>
          page
            .locator('.bomb-skin')
            .evaluate((el) => parseFloat(getComputedStyle(el, '::after').opacity)),
        { intervals: [50], timeout: 2000 },
      )
      .toBeGreaterThan(0.5);
    await capture(page, '10-bombe-en-danger.png');
    await page.getByLabel('Animations réduites').check();
    await expect
      .poll(() => page.locator('.table-bomb').evaluate((el) => getComputedStyle(el).animationName))
      .toBe('none');
    await expect
      .poll(() =>
        page.locator('.bomb-skin').evaluate((el) => getComputedStyle(el, '::after').animationName),
      )
      .toBe('none');
    await page.getByLabel('Animations réduites').uncheck();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect
      .poll(() => page.locator('.table-bomb').evaluate((el) => getComputedStyle(el).animationName))
      .toBe('none');
    await expect
      .poll(() =>
        page.locator('.bomb-skin').evaluate((el) => getComputedStyle(el, '::after').animationName),
      )
      .toBe('none');
    await page.getByRole('link', { name: 'Mots Minés, accueil' }).click();
    await expect(page.locator('.app')).not.toHaveClass(/in-game/);
    await expect(page.getByLabel('Ton pseudo', { exact: false })).toBeVisible();
    await page.goBack();
    await expect(page.locator('.app')).toHaveClass(/in-game/);
    await expectGameFitsViewport(page);
    await page.getByRole('button', { name: /Quitter/ }).click();
  } finally {
    await peer?.leave().catch(() => {});
  }
});
