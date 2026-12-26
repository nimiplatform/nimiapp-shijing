import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

async function withFixture(query, run) {
  const server = await createServer({
    configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
    root: fileURLToPath(new URL('../../', import.meta.url)),
    cacheDir: '.nimi/local/audit-surfaces-vite-cache',
    server: { host: '127.0.0.1', port: 0 },
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-09-30T00:30:00Z'));
    await page.goto(`${server.resolvedUrls.local[0]}test/browser/audit-surfaces.html${query}`);
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server.close();
  }
}

async function assertMainFits(page) {
  const dimensions = await page.locator('.shijing-shell__main').evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }));
  assert.ok(dimensions.scroll <= dimensions.client + 1, JSON.stringify(dimensions));
}

async function openPersonEditor(page) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('menuitem', { name: '档案', exact: true }).click();
  const people = page.locator('.sjp-card').filter({
    has: page.getByRole('heading', { name: '关系人物', exact: true }),
  });
  await people.getByRole('button', { name: '添加', exact: true }).click();
  return page.getByRole('dialog', { name: '添加关系人物', exact: true });
}

test('lunar Escape preserves the real person editor and its unsaved draft', () => withFixture('', async (page) => {
  const editor = await openPersonEditor(page);
  const name = editor.getByRole('textbox', { name: '称呼', exact: true });
  await name.fill('Unsaved person');
  await editor.getByRole('combobox', { name: '出生日期类型', exact: true }).click();
  await page.getByRole('option', { name: '农历', exact: true }).click();
  const trigger = editor.getByRole('button', { name: '选择农历日期', exact: true });
  const previousDate = await trigger.textContent();
  await trigger.focus();
  await trigger.press('Enter');
  const year = page.getByRole('listbox', { name: '农历年份', exact: true });
  await year.waitFor();
  await year.press('ArrowUp');
  await page.keyboard.press('Escape');
  assert.equal(await editor.isVisible(), true);
  assert.equal(await name.inputValue(), 'Unsaved person');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await trigger.textContent(), previousDate);
  assert.equal(await trigger.evaluate((el) => el === document.activeElement), true);
  assert.equal(await page.evaluate(() => window.auditTest.peek().persons.length), 1);

  await page.keyboard.press('Escape');
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await page.getByRole('dialog', { name: '档案', exact: true }).isVisible(), true);
}));

test('unknown birth time disables keyboard entry and closes an open time panel', () => withFixture('', async (page) => {
  const editor = await openPersonEditor(page);
  const unknown = editor.getByRole('checkbox', { name: '我不知道确切时间', exact: true });
  const time = editor.getByRole('textbox', { name: '出生时间', exact: true });
  const hour = page.getByRole('listbox', { name: '小时', exact: true });
  await unknown.check();
  assert.equal(await time.evaluate((el) => el.disabled), true);
  await unknown.focus();
  await unknown.press('Shift+Tab');
  assert.equal(await time.evaluate((el) => el === document.activeElement), false);
  assert.equal(await unknown.isChecked(), true);
  assert.equal(await time.inputValue(), '');
  assert.equal(await hour.count(), 0);

  await unknown.uncheck();
  assert.equal(await time.isEnabled(), true);
  await time.focus();
  await time.press('Enter');
  await hour.waitFor();
  await hour.press('ArrowDown');
  assert.equal(await time.inputValue(), '13:00');
  await unknown.check();
  assert.equal(await time.evaluate((el) => el.disabled), true);
  assert.equal(await time.inputValue(), '');
  assert.equal(await hour.count(), 0);

  await unknown.uncheck();
  await time.focus();
  await time.press('Enter');
  await hour.waitFor();
  assert.equal(await hour.isVisible(), true);
}));

test('lunar birth date supports keyboard selection, commit, Escape and focus return inside a parent dialog', () => withFixture('?surface=keyboard', async (page) => {
  const trigger = page.getByRole('button', { name: '选择农历日期', exact: true });
  await trigger.focus();
  await trigger.press('Enter');
  await page.getByRole('dialog', { name: '农历出生日期', exact: true }).waitFor();
  const year = page.getByRole('listbox', { name: '农历年份', exact: true });
  assert.equal(await year.evaluate((el) => el === document.activeElement), true);
  await year.press('ArrowDown');
  await year.press('Tab');
  const month = page.getByRole('listbox', { name: '农历月份', exact: true });
  assert.equal(await month.evaluate((el) => el === document.activeElement), true);
  await month.press('Tab');
  await page.getByRole('listbox', { name: '农历日期', exact: true }).press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: '确定', exact: true }).press('Enter');
  const selected = JSON.parse(await page.getByTestId('lunar-selection').textContent());
  assert.deepEqual(selected, {
    local_date_text: '1988-02-18', lunar_year: '1988', lunar_month: '1', lunar_day: '2', lunar_is_leap_month: 'normal',
  });
  assert.equal(await trigger.evaluate((el) => el === document.activeElement), true);
  await trigger.press('Space');
  await page.getByRole('dialog', { name: '农历出生日期', exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 620 });
  await page.waitForFunction(() => {
    const panel = document.querySelector('.sjp-birth-wheel-panel--lunar');
    return panel && panel.getBoundingClientRect().right <= innerWidth - 8;
  });
  await page.keyboard.press('Escape');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await trigger.evaluate((el) => el === document.activeElement), true);
  assert.equal(await page.getByRole('dialog', { name: 'Birth details', exact: true }).isVisible(), true);
}));

test('Settings exposes all saved Plans across periods as a read-only archive', () => withFixture('', async (page) => {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('menuitem', { name: '发生过的事', exact: true }).click();
  const archive = page.getByRole('region', { name: '计划档案', exact: true });
  await archive.waitFor();
  assert.deepEqual(await archive.locator('.sjp-record__body').allTextContents(), ['Future intention', 'Current intention', 'Past intention']);
  assert.equal(await archive.getByRole('button').count(), 0);
  assert.equal(await archive.getByRole('textbox').count(), 0);
  assert.equal(await page.evaluate(() => window.auditTest.peek().plan_items.length), 3);
  await page.getByRole('dialog', { name: '发生过的事', exact: true }).getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('radio', { name: 'English', exact: true }).check();
  await page.getByRole('button', { name: 'Life records', exact: true }).click();
  await page.getByRole('region', { name: 'Plan archive', exact: true }).waitFor();
}));

test('leaving the empty HeJing view restores the normal top bar on other mirrors', () => withFixture('?no-persons', async (page) => {
  const topbar = page.locator('.shijing-topbar');
  async function topbarColors() {
    await page.mouse.move(0, 0);
    return topbar.evaluate(async (bar) => {
      await Promise.all(bar.getAnimations({ subtree: true }).map((animation) => animation.finished));
      const active = bar.querySelector('nav [aria-current="page"]');
      return {
        wordmark: getComputedStyle(bar.querySelector('.shijing-topbar__wordmark')).color,
        active: getComputedStyle(active).color,
        underline: getComputedStyle(active, '::after').backgroundColor,
        inactive: getComputedStyle(bar.querySelector('nav button:not([aria-current])')).color,
        method: getComputedStyle(bar.querySelector('.shijing-topbar__method-select')).backgroundColor,
        settings: getComputedStyle(bar.querySelector('.shijing-topbar__avatar-button')).backgroundColor,
      };
    });
  }

  await page.locator('.shijing-rijing').waitFor();
  const normal = await topbarColors();
  const hero = page.locator('.shijing-intake-hero[data-mirror-kind="hejing"]');
  // Hold the first monthly visit at the loading screen until its top bar is checked.
  const monthly = Promise.withResolvers();
  await page.route('**/yuejing-tab.tsx*', (route) => monthly.promise.then(() => route.continue()), { times: 1 });
  for (const name of ['日镜', '月镜', '年镜', '命镜', '问镜']) {
    await topbar.getByRole('button', { name: '合镜', exact: true }).click();
    await hero.waitFor();
    assert.notEqual((await topbarColors()).active, normal.active);
    await topbar.getByRole('button', { name, exact: true }).click();
    await hero.waitFor({ state: 'hidden' });
    if (name === '月镜') {
      await page.locator('.shijing-shell__loading').waitFor();
      assert.deepEqual(await topbarColors(), normal, '月镜加载中');
      monthly.resolve();
    }
    await page.locator('.shijing-shell__main .shijing-tab:visible').waitFor();
    assert.deepEqual(await topbarColors(), normal, name);
  }
}));

test('English switches monthly, yearly, relationship and Ziwei UI copy without changing saved natal inputs', () => withFixture('', async (page) => {
  const natal = await page.evaluate(() => window.auditTest.peek().self_subject.natal_inputs);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('menuitem', { name: '设置', exact: true }).click();
  await page.getByRole('radio', { name: 'English', exact: true }).check();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  assert.equal(await page.getByRole('combobox', { name: 'Astrology algorithm', exact: true }).textContent(), 'BaZi (Ziping)');
  await page.setViewportSize({ width: 390, height: 620 });
  await page.getByRole('button', { name: 'Monthly Mirror', exact: true }).click();
  const calendar = page.getByRole('grid', { name: '30-day calendar grid', exact: true });
  await calendar.waitFor();
  assert.equal(await calendar.getByRole('gridcell').count(), 30);
  await assertMainFits(page);
  await calendar.getByRole('button', { name: /^2026-10-01/ }).click();
  await page.getByRole('heading', { name: 'Record an intention', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Yearly Mirror', exact: true }).click();
  await page.getByRole('heading', { name: 'Annual rhythm · phase guide', exact: true }).waitFor();
  await assertMainFits(page);
  await page.getByRole('button', { name: 'Relationship Mirror', exact: true }).click();
  await page.getByRole('button', { name: 'Record an experience', exact: true }).waitFor();
  await assertMainFits(page);
  await page.getByRole('button', { name: 'Record an experience', exact: true }).click();
  await page.getByRole('dialog', { name: 'Record an experience', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('combobox', { name: 'Astrology algorithm', exact: true }).click();
  await page.getByRole('option', { name: 'Ziwei (Sanhe)', exact: true }).click();
  await page.getByRole('button', { name: 'Destiny Mirror', exact: true }).click();
  await page.getByRole('heading', { name: 'Palace interpretation', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'My natal chart', exact: true }).waitFor();
  await page.getByText('Self · life direction', { exact: true }).waitFor();
  await assertMainFits(page);
  await page.getByRole('button', { name: 'Consultation Mirror', exact: true }).click();
  await page.locator('.shijing-ask').waitFor();
  await assertMainFits(page);
  assert.deepEqual(await page.evaluate(() => window.auditTest.peek().self_subject.natal_inputs), natal);
  assert.equal(await page.evaluate(() => window.auditTest.peek().settings.ui_language), 'en');
}));

test('the admitted consultation view retains its editable draft while the connection is replaced', () => withFixture('?surface=web-recovery', async page => {
  const input = page.getByRole('textbox', { name: '你的问题', exact: true });
  const send = page.locator('.shijing-ask__submit');
  await input.fill(Array.from({ length: 20 }, (_, i) => `草稿第${i + 1}行`).join('\n'));
  await page.waitForFunction(() => !document.querySelector('.shijing-ask__submit')?.disabled);
  const before = await input.evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return { text: el.value, scroll: el.scrollTop };
  });
  assert.ok(before.scroll > 0);
  await page.evaluate(() => document.querySelector('nimi-shell').dispatchEvent(
    new CustomEvent('nimi:slot-change', { detail: { slotId: 'main' } }),
  ));
  await page.waitForFunction(() => document.querySelector('[data-testid="slot-version"]').textContent === '1');
  assert.equal(await input.inputValue(), before.text);
  assert.equal(await input.evaluate(el => el.scrollTop), before.scroll);
  await page.getByRole('button', { name: 'Pause test connection' }).click();
  await page.getByText('连接恢复后可以发送，草稿保留在此页。').waitFor();
  assert.equal(await send.isDisabled(), true);
  assert.equal(await input.inputValue(), before.text);
  assert.equal(await input.evaluate(el => el.scrollTop), before.scroll);
  await input.fill(before.text + '，补充一句');
  await input.press('Enter');
  assert.equal(await send.isDisabled(), true);
  await page.getByRole('button', { name: 'Restore test connection' }).click();
  await page.waitForFunction(() => !document.querySelector('.shijing-ask__submit')?.disabled);
  assert.equal(await input.inputValue(), before.text + '，补充一句');
}));

test('Settings Back button and subnav stay clickable when disconnected while mutating actions are paused', () => withFixture('?surface=web-recovery-shell', async (page) => {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('menuitem', { name: '设置', exact: true }).click();
  const settingsDialog = page.getByRole('dialog', { name: '设置', exact: true });
  await settingsDialog.waitFor();

  await page.getByRole('button', { name: 'Pause test connection', exact: true }).click();
  const backButton = settingsDialog.locator('.shijing-settings-page__back');
  const profileSubnav = settingsDialog.getByRole('button', { name: '档案', exact: true });
  assert.equal(await backButton.isEnabled(), true);
  assert.equal(await profileSubnav.isEnabled(), true);

  const extra = settingsDialog.locator('#resp-extra');
  await extra.fill('断开时保留的回应偏好草稿');
  assert.equal(await extra.inputValue(), '断开时保留的回应偏好草稿');
  assert.equal(await settingsDialog.getByRole('button', { name: '保存回应偏好', exact: true }).isDisabled(), true);
  assert.equal(await settingsDialog.getByRole('radio', { name: 'English', exact: true }).isDisabled(), true);
  assert.equal(await settingsDialog.getByRole('button', { name: '清理本地持久化数据', exact: true }).isDisabled(), true);

  await page.waitForTimeout(950);
  assert.equal(await page.evaluate(() => window.auditRecovery.saves), 0);

  await profileSubnav.click();
  const profileDialog = page.getByRole('dialog', { name: '档案', exact: true });
  await profileDialog.waitFor();
  assert.equal(await page.evaluate(() => window.auditRecovery.saves), 0);

  await profileDialog.locator('.shijing-settings-page__back').click();
  await profileDialog.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.shijing-topbar').isVisible(), true);
}));

test('non-shijing tabs stay browsable and inline draft inputs stay editable when disconnected', () => withFixture('?surface=web-recovery-shell', async (page) => {
  await page.getByRole('button', { name: 'Pause test connection', exact: true }).click();

  await page.getByRole('button', { name: '合镜', exact: true }).click();
  await page.locator('.shijing-hejing__pending-cta').waitFor();
  assert.equal(await page.locator('.shijing-hejing__pending-cta').isDisabled(), true);
  await page.getByRole('button', { name: /相处记录/ }).click();
  await page.locator('#hejing-track').waitFor();
  await page.getByRole('button', { name: '解读', exact: true }).click();
  await page.getByRole('button', { name: '记录一次经历', exact: true }).click();
  const recordDialog = page.getByRole('dialog', { name: '记录一次经历', exact: true });
  await recordDialog.waitFor();
  const recordBody = recordDialog.locator('textarea');
  await recordBody.fill('断开时的合镜经历草稿');
  assert.equal(await recordBody.inputValue(), '断开时的合镜经历草稿');
  assert.equal(await recordDialog.locator('.shijing-hejing-record__save').isDisabled(), true);
  await recordDialog.getByRole('button', { name: '取消', exact: true }).click();
  await recordDialog.waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: '月镜', exact: true }).click();
  const calendar = page.getByRole('grid', { name: '30 日日历网格', exact: true });
  await calendar.waitFor();
  await calendar.getByRole('button', { name: /^2026-10-01/ }).click();
  const dayDraft = page.locator('.shijing-yuejing__panel-entry');
  await dayDraft.waitFor();
  await dayDraft.fill('断开时的月镜计划草稿');
  assert.equal(await dayDraft.inputValue(), '断开时的月镜计划草稿');
  assert.equal(await page.locator('.shijing-yuejing__panel-save').isDisabled(), true);
  await page.locator('.shijing-yuejing__panel-close').click();

  await page.getByRole('button', { name: '日镜', exact: true }).click();
  const rijingDraft = page.locator('.shijing-rijing__event-input-textarea');
  await rijingDraft.waitFor();
  await rijingDraft.fill('断开时的日镜记录草稿');
  assert.equal(await rijingDraft.inputValue(), '断开时的日镜记录草稿');
  assert.equal(await page.locator('.shijing-rijing__event-input-submit').isDisabled(), true);
  assert.equal(await page.locator('.shijing-rijing__generate').isDisabled(), true);
  assert.equal(await page.evaluate(() => window.auditRecovery.saves), 0);

  await page.getByRole('button', { name: 'Restore test connection', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.shijing-rijing__event-input-submit')?.disabled);
  assert.equal(await rijingDraft.inputValue(), '断开时的日镜记录草稿');
}));

test('consultation handleAsk recovers from an unexpected non-abort throw without leaving loading stuck', () => withFixture('?surface=web-recovery&ai=throw', async (page) => {
  const input = page.getByRole('textbox', { name: '你的问题', exact: true });
  const send = page.locator('.shijing-ask__submit');
  await input.fill('测试非中止异常后的恢复');
  await page.waitForFunction(() => !document.querySelector('.shijing-ask__submit')?.disabled);
  await send.click();
  await page.getByText('上一次发送结果尚未确认。重连后请先查看提问记录。').waitFor();
  assert.equal(await input.inputValue(), '测试非中止异常后的恢复');
  await input.fill('恢复后可以继续输入');
  await page.waitForFunction(() => !document.querySelector('.shijing-ask__submit')?.disabled);
  assert.equal(await send.isEnabled(), true);
}));

test('consultation preserves user input when AI interpretation fails or is cancelled', () => withFixture('?surface=web-recovery&ai=fail', async (page) => {
  const input = page.getByRole('textbox', { name: '你的问题', exact: true });
  const send = page.locator('.shijing-ask__submit');
  const draft = '如果现在取消模型配置，我的这段提问必须保留。';
  await input.fill(draft);
  await page.waitForFunction(() => !document.querySelector('.shijing-ask__submit')?.disabled);
  await send.click();
  await page.locator('[data-failure-kind="runtime_ai_failed"]').waitFor();
  assert.equal(await input.inputValue(), draft);
  assert.equal(await send.isEnabled(), true);
}));
