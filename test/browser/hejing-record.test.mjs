import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

test('HeJing edits preserve shared memory metadata and failed saves retain the draft', async () => {
  const server = await createServer({
    configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
    root: fileURLToPath(new URL('../../', import.meta.url)),
    cacheDir: '.nimi/local/hejing-record-vite-cache',
    server: { host: '127.0.0.1', port: 0 },
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${server.resolvedUrls.local[0]}test/browser/hejing-record.html`, { timeout: 60000 });
    const pendingHeadline = page.getByRole('heading', { level: 1, name: /Snow/ });
    await pendingHeadline.first().waitFor();
    assert.equal(await pendingHeadline.count(), 1);
    await page.getByRole('button', { name: '伴侣', exact: true }).click();
    await page.getByRole('button', { name: '添加关系人物', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /添加.*人物/ }).count(), 1);
    await page.getByRole('button', { name: '亲子', exact: true }).click();
    await page.getByRole('button', { name: /^相处记录/ }).click();
    const original = await page.evaluate(() => window.hejingTest.peek().event_memories[0]);
    await page.getByRole('button', { name: '编辑这条记录', exact: true }).click();
    await page.getByRole('textbox', { name: '发生了什么', exact: true }).fill('保留所有参与者的新描述');
    await page.evaluate(() => window.dispatchEvent(new Event('test-pause')));
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('status').filter({ hasText: '重新连接' }).waitFor();
    assert.equal(await dialog.getByRole('button', { name: '保存记录', exact: true }).isDisabled(), true);
    assert.equal(await dialog.getByRole('button', { name: '取消', exact: true }).isEnabled(), true);
    assert.equal(await dialog.getByRole('textbox', { name: '发生了什么', exact: true }).isEditable(), true);
    await page.evaluate(() => window.dispatchEvent(new Event('test-restore')));
    await dialog.getByRole('status').waitFor({ state: 'detached' });
    assert.equal(await dialog.getByRole('textbox', { name: '发生了什么', exact: true }).inputValue(), '保留所有参与者的新描述');
    await page.evaluate(() => { window.hejingTest.failNext = true; });
    await page.getByRole('button', { name: '保存记录', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: '没能保存' }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.hejingTest.peek().event_memories[0]), original);
    assert.equal(await page.getByRole('textbox', { name: '发生了什么', exact: true }).inputValue(), '保留所有参与者的新描述');
    await page.getByRole('button', { name: '保存记录', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    const saved = await page.evaluate(() => window.hejingTest.peek().event_memories[0]);
    assert.equal(saved.body, '保留所有参与者的新描述');
    for (const key of ['id', 'person_refs', 'occurred_at', 'source', 'admissible_use', 'concern_tag_refs', 'created_at']) {
      assert.deepEqual(saved[key], original[key], `editing prose must preserve ${key}`);
    }
    await page.reload();
    await page.getByRole('button', { name: /^相处记录/ }).click();
    await page.getByRole('button', { name: '编辑这条记录', exact: true }).click();
    await page.getByLabel('发生日期', { exact: true }).fill('2026-05-03');
    await page.getByRole('button', { name: '保存记录', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => window.hejingTest.peek().event_memories[0].occurred_at), '2026-05-03T00:00:00Z');
    await page.getByRole('button', { name: '解读', exact: true }).click();
    await page.getByRole('button', { name: '记录一次经历', exact: true }).click();
    await page.getByLabel('发生日期', { exact: true }).fill('2020-01-01');
    await page.getByRole('textbox', { name: '发生了什么', exact: true }).fill('较早发生的相处经历');
    await page.getByRole('button', { name: '保存记录', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    const revealed = page.locator('.shijing-hejing__track-item[data-revealed]');
    assert.match(await revealed.innerText(), /较早发生的相处经历/u);
    assert.equal(await page.getByRole('button', { name: /^相处记录/ }).getAttribute('aria-pressed'), 'true');
    const created = await page.evaluate(() => window.hejingTest.peek().event_memories.find(item => item.body === '较早发生的相处经历'));
    assert.deepEqual(created.person_refs, [{ kind: 'person', id: firstPersonId(original) }]);
    await revealed.getByRole('button', { name: /删除/ }).click();
    await dialog.waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('test-pause')));
    await dialog.waitFor({ state: 'hidden' });
    await page.evaluate(() => window.dispatchEvent(new Event('test-restore')));
    await revealed.getByRole('button', { name: /删除/ }).click();
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.hejingTest.peek().event_memories.find(item => item.body === '较早发生的相处经历')), created);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server.close();
  }
});

function firstPersonId(memory) {
  return memory.person_refs.find(ref => typeof ref === 'object' && ref.kind === 'person').id;
}
