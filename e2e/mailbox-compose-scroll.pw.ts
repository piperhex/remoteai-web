import { expect, test, type Page } from '@playwright/test';
import { login, navigate, screenshot } from './chat-helpers';

async function openDraft(page: Page, richText: boolean) {
  const sent: Array<{ body: string; attachments: Array<{ name: string }> }> = [];
  await page.route('**/api/mailbox/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/send')) sent.push(route.request().postDataJSON());
    const data = path.endsWith('/unread') ? { counts: {} }
      : path.endsWith('/providers') ? { providers: ['qq'], features: { richText, attachments: true } }
      : path.endsWith('/accounts') ? { accounts: [{ id: 'one', provider: 'qq', email: 'review@example.test' }] }
      : path.endsWith('/folders') ? { folders: [{ id: 'INBOX', name: 'INBOX' }] }
      : path.endsWith('/messages') ? { messages: [], next: '' } : {};
    await route.fulfill({ json: data });
  });
  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  await page.getByRole('button', { name: '写邮件', exact: true }).click();
  return sent;
}

for (const theme of ['light', 'dark'] as const) {
  for (const size of [14, 18]) {
    for (const rich of [true, false]) {
      const name = [theme, size, rich ? 'rich' : 'plain'].join('-');
      test('scrolls only the mobile draft body ' + name, async ({ page }, info) => {
        test.skip(info.project.name !== 'mobile');
        await page.emulateMedia({ colorScheme: theme });
        await page.addInitScript(value => localStorage.setItem('codex-switch:global-font-size', String(value)), size);
        const sent = await openDraft(page, rich);
        const draft = page.locator('.mail-draft:visible');
        const header = draft.locator('.mail-heading');
        const send = header.getByRole('button', { name: '发送', exact: true });
        const attach = header.getByRole('button', { name: '添加附件', exact: true });
        await expect(send).toBeDisabled();
        await expect(send).toHaveText('');
        await expect(attach).toHaveText('');
        await draft.getByLabel('收件人', { exact: true }).fill('team@example.test');
        const subject = draft.getByLabel('主题', { exact: true });
        await subject.fill('周五评审安排');
        const editor = draft.getByRole('textbox', { name: '正文', exact: true });
        await expect(editor).toBeVisible();
        const dimensions = () => editor.evaluate(el => [el.scrollHeight, el.clientHeight, el.scrollTop]);
        const [content, height] = await dimensions();
        expect(content).toBe(height);
        await screenshot(page, info, name + '-short');
        const before = await subject.boundingBox();
        const controls = await header.boundingBox();
        const text = ['大家好，', ...Array.from({ length: 36 }, (_, i) =>
          '第' + (i + 1) + '项：请在会前确认本周的设计稿。'), '以上是本次评审的全部内容。'].join('\n');
        await editor.fill(text);
        await editor.hover();
        await page.mouse.wheel(0, -6000);
        await expect.poll(async () => (await dimensions())[2]).toBe(0);
        await screenshot(page, info, name + '-start');
        const toolbar = draft.getByRole('toolbar');
        const toolbarPosition = rich && await toolbar.boundingBox();
        await editor.hover();
        await page.mouse.wheel(0, 6000);
        await expect.poll(async () => {
          const [total, view, top] = await dimensions();
          return top > 0 && Math.abs(total - view - top) <= 1;
        }).toBe(true);
        expect(await subject.boundingBox()).toEqual(before);
        expect(await header.boundingBox()).toEqual(controls);
        if (rich) expect(await toolbar.boundingBox()).toEqual(toolbarPosition);
        await screenshot(page, info, name + '-end');
        await page.evaluate(() => {
          const visible = window.visualViewport!;
          Object.defineProperty(visible, 'height', { configurable: true, value: innerHeight - 320 });
          visible.dispatchEvent(new Event('resize'));
        });
        await expect.poll(() => editor.evaluate(el =>
          el.getBoundingClientRect().bottom <= window.visualViewport!.height + 1)).toBe(true);
        expect(await header.boundingBox()).toEqual(controls);
        await page.evaluate(() => {
          Reflect.deleteProperty(window.visualViewport!, 'height');
          window.visualViewport!.dispatchEvent(new Event('resize'));
        });
        const chooser = page.waitForEvent('filechooser');
        await attach.click();
        await (await chooser).setFiles({ name: 'agenda.txt', mimeType: 'text/plain', buffer: Buffer.from('agenda') });
        await expect(draft.getByText('agenda.txt')).toBeVisible();
        await send.click();
        await expect.poll(() => sent.length).toBe(1);
        expect(sent[0].body).toBe(text);
        expect(sent[0].attachments[0].name).toBe('agenda.txt');
      });
    }
  }
}
