import { expect, test, type Page } from '@playwright/test';
import { login, navigate, screenshot } from './chat-helpers';

async function mockPushService(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperties(Notification, {
      permission: { value: 'granted' },
      requestPermission: { value: async () => 'granted' },
    });
    let subscription: ReturnType<typeof createSubscription> | null = null;
    function createSubscription(applicationServerKey: Uint8Array) {
      const key = new TextDecoder().decode(applicationServerKey);
      const endpoint = 'https://push.example.test/' + key;
      return {
        options: { applicationServerKey: applicationServerKey.buffer },
        toJSON: () => ({ endpoint, keys: { auth: 'auth', p256dh: 'p256dh' } }),
        unsubscribe: async () => { subscription = null; return true; },
      };
    }
    Object.defineProperties(PushManager.prototype, {
      getSubscription: { value: async () => subscription },
      subscribe: { value: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
        if (subscription) throw new DOMException('Already subscribed', 'InvalidStateError');
        subscription = createSubscription(applicationServerKey);
        return subscription;
      } },
    });
  });
}

test('mail notifications can be re-enabled after registration with a rotated key fails', async ({ page }, info) => {
  await mockPushService(page);
  const mailboxData: Record<string, unknown> = {
    unread: { counts: {} }, providers: { providers: ['gmail'] },
    accounts: { accounts: [{ id: 'team', provider: 'gmail', email: 'team@example.test' }] },
    folders: { folders: [{ id: 'INBOX', name: 'INBOX' }] },
    messages: { messages: [], next: '', total: 0 },
  };
  await page.route('**/api/mailbox/**', route => {
    const endpoint = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({ json: mailboxData[endpoint] });
  });
  let key = 'original';
  let offline = false;
  const endpoints: string[] = [];
  await page.route('**/api/mailbox/notifications', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { webKey: btoa(key) } });
    endpoints.push(route.request().postDataJSON().web.endpoint);
    return offline ? route.abort('connectionreset') : route.fulfill({ json: { id: key } });
  });

  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  const enable = page.locator('.mailbox-page:visible').getByRole('button', { name: '开启系统通知' });
  await enable.click();
  await expect(enable).toBeHidden();
  key = 'rotated';
  offline = true;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const original = 'https://push.example.test/original';
  const rotated = 'https://push.example.test/rotated';
  await expect.poll(() => endpoints).toEqual([original, rotated]);
  await expect(enable).toBeVisible();
  await screenshot(page, info, 'registration-failed');

  offline = false;
  await enable.click();
  await expect(enable).toBeHidden();
  expect(endpoints).toEqual([original, rotated, rotated]);
  await screenshot(page, info, 'notifications-restored');
});
