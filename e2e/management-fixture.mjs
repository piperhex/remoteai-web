// Local sample data only; never forwards requests to a real account or device.
import http from 'node:http';
import { WebSocketServer } from 'ws';

const now = new Date().toISOString();
const usageRequests = [];
let usageDelay = 0;
let usageFailure = '';
let refreshFailure = '';
let lastSubscription;
let authorization;
const updates = new Set();
const profile = { id: 'web-review', email: 'review@example.test', role: 'admin', roleName: '管理员' };
const accounts = [57, 100, 12, null].map((remaining, index) => ({
  id: `account-${index}`, email: ['alex@example.test', 'studio@example.test',
    'long-account-name-for-layout@example.test', 'free@example.test'][index],
  plan: index === 3 ? 'free' : 'plus', accountId: `sample-account-${index}`, active: index === 0,
  note: '工作账号。这里是一段较长的备注，用于检查窄屏下的省略与完整内容查看。',
  expiresAt: '2027-12-31', source: 'personal',
  privateDetails: { password: 'sample-password', phoneNumber: '13800000000', totpSecret: 'JBSWY3DPEHPK3PXP' },
  usage: { primary: remaining === null ? null : { remainingPercent: remaining, usedPercent: 100 - remaining,
    resetsAt: Math.floor(Date.now() / 1000) + 7200 },
  secondary: { remainingPercent: 77, usedPercent: 23 }, fetchedAt: now, apiExpiresAt: '2027-10-01' },
}));
const initialAccounts = structuredClone(accounts);
const devices = [
  { deviceId: 'sample-pc', name: '我的工作电脑', platform: 'Windows', online: true,
    activeAccountId: accounts[0].id, activeProviderId: null, activeProviderGroup: null,
    guiAccountId: accounts[1].id, guiProviderId: null,
    capabilities: ['provider-switch', 'provider-group-switch', 'gui-model-switch',
      'aggregate-switch', 'gui-aggregate-switch', 'account-usage'],
    lastSeenAt: now, localProxyRunning: true },
  { deviceId: 'offline-pc', name: '备用电脑', platform: 'Windows', online: false,
    activeAccountId: accounts[0].id, capabilities: [], lastSeenAt: now, localProxyRunning: false },
];
const initialDevices = structuredClone(devices);
const providers = [{ id: 'provider-1', name: '测试 Provider', model: 'test-model', group: '工作分组' }];
const aggregates = [{ id: 'aggregate:route-1', name: '聚合测试', model: 'public-model', group: '', kind: 'aggregate' }];
let credits = [{ issuedAt: now, expiresAt: '2027-12-31' }];
let vault = { entries: ['GitHub', 'OpenAI', 'AWS'].map((issuer, index) => ({
  id: `totp-${index}`, issuer, accountName: `review-${index}@example.test`, secret: 'JBSWY3DPEHPK3PXP',
  algorithm: 'SHA1', digits: index === 2 ? 8 : 6, period: 30,
  createdAt: `2026-09-${10 + index}T00:00:00.000Z`, updatedAt: now,
})), tombstones: [], modifiedAt: now };
const initialVault = structuredClone(vault);

function snapshot(socket, topic, data) {
  if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'snapshot', topic, data }));
}

function addAuthorizedAccount() {
  if (!accounts.some(item => item.id === 'new-codex')) {
    accounts.push({ id: 'new-codex', accountId: 'sample-new', email: 'fixture@example.test',
      note: 'Original', expiresAt: '2030-01-01', plan: 'plus', active: false, source: 'personal',
      usage: {}, lastModifiedAt: now,
      privateDetails: { alias: 'Example', password: 'demo', phoneNumber: '123', totpSecret: '' } });
  }
}

function subscribe(socket, message) {
  if (message.type === 'ping') { socket.send(JSON.stringify({ type: 'pong' })); return; }
  if (message.type !== 'subscribe' || message.accessToken !== 'local-review') { socket.close(4001); return; }
  if (authorization && message.topics.includes('oauth')) {
    if (message.sessionId !== 'test' || message.embedded !== false) { socket.close(4003); return; }
    authorization.subscriptions++;
    // A legacy gateway can accept the upgrade without ever confirming a subscription.
    if (authorization.fallback === 'unreachable') return;
    socket.send(JSON.stringify({ type: 'ready', topics: [] }));
    socket.send(JSON.stringify({ type: 'error', topic: 'oauth', code: 'unknown_topic' }));
    return;
  }
  socket.send(JSON.stringify({ type: 'ready', topics: message.topics }));
  if (message.topics.includes('oauth')) {
    snapshot(socket, 'oauth', { status: 'pending' });
    const timer = setTimeout(() => {
      if (socket.readyState !== 1) return;
      addAuthorizedAccount();
      snapshot(socket, 'oauth', { status: 'complete' });
    }, 1500);
    socket.once('close', () => clearTimeout(timer));
    return;
  }
  if (!message.topics.includes('web-accounts')) return;
  lastSubscription = { usageRefreshSeconds: message.usageRefreshSeconds, usageDeviceId: message.usageDeviceId };
  updates.add(socket);
  socket.once('close', () => updates.delete(socket));
  snapshot(socket, 'web-accounts', { accounts });
  snapshot(socket, 'profile', profile);
  snapshot(socket, 'providers', { providers: [...providers, ...aggregates] });
  snapshot(socket, 'mailbox', { counts: {} });
}

const server = http.createServer(async (request, response) => {
  response.setHeader('Content-Type', 'application/json');
  const path = request.url;
  let body = '';
  for await (const chunk of request) body += chunk;
  const account = accounts.find((item) => path?.includes(`/accounts/${item.id}/`));
  let result;
  if (path === '/test/reset' && request.method === 'POST') {
    accounts.splice(0, accounts.length, ...structuredClone(initialAccounts));
    lastSubscription = undefined;
    authorization = undefined;
    usageRequests.length = 0; usageDelay = 0; usageFailure = ''; refreshFailure = '';
    vault = structuredClone(initialVault);
    devices.splice(0, devices.length, ...structuredClone(initialDevices));
    result = { ok: true };
  } else if (path === '/test/oauth') {
    if (request.method === 'POST') authorization = { fallback: JSON.parse(body).fallback, subscriptions: 0, checks: 0 };
    result = authorization ?? null;
  } else if (path === '/test/subscription') {
    result = lastSubscription ?? null;
  } else if (path === '/test/push-usage' && request.method === 'POST') {
    const { remainingPercent } = JSON.parse(body);
    const usage = remainingPercent === null ? { primary: null, secondary: null, fetchedAt: null }
      : { ...accounts[0].usage, fetchedAt: new Date().toISOString(), primary: { remainingPercent } };
    const changed = remainingPercent === null ? accounts : accounts.slice(0, 1);
    for (const account of changed) account.usage = usage;
    for (const socket of updates) snapshot(socket, 'account-usage', { accounts: changed.map(({ id }) => ({ id, usage })) });
    result = { ok: true };
  } else if (path === '/test/usage') {
    if (request.method === 'POST') {
      const input = JSON.parse(body);
      usageDelay = input.delay ?? 0; usageFailure = input.failure ?? ''; refreshFailure = input.refreshFailure ?? '';
      usageRequests.length = 0;
    }
    result = usageRequests;
  } else if (path === '/test/devices' && request.method === 'POST') {
    devices.splice(0, devices.length, ...JSON.parse(body));
    for (const socket of sockets.clients) socket.send(JSON.stringify({ type: 'devices-snapshot', devices }));
    result = { ok: true };
  } else if (path === '/auth/login' || path === '/auth/refresh') {
    result = { accessToken: 'local-review', refreshToken: 'local-review-refresh', user: profile };
  } else if (path === '/sync/accounts/oauth/start' && request.method === 'POST') {
    result = { sessionId: 'test', verificationUrl: 'https://example.test', userCode: 'TEST-ONLY',
      interval: 2, expiresIn: 600 };
  } else if (authorization && path === '/sync/accounts/oauth/test/poll' && request.method === 'POST') {
    if (++authorization.checks > 1) addAuthorizedAccount();
    result = { status: authorization.checks === 1 ? 'pending' : 'complete' };
  } else if (path === '/auth/me') result = profile;
  else if (path === '/sync/accounts/web-summary') result = { accounts };
  else if (path === '/devices') result = { devices };
  else if (path === '/devices/providers') result = { providers };
  else if (path === '/devices/providers?includeAggregates=true') result = { providers: [...providers, ...aggregates] };
  else if (path?.startsWith('/devices/sample-pc/') && request.method === 'POST') {
    const device = devices[0];
    const input = JSON.parse(body);
    switch (path.split('/').at(-1)) {
      case 'gui-account': device.guiAccountId = input.accountId; device.guiProviderId = null; break;
      case 'gui-provider': device.guiAccountId = null; device.guiProviderId = input.providerId; break;
      case 'gui-aggregate': device.guiAccountId = null; device.guiProviderId = `aggregate:${input.aggregateId}`; break;
      case 'account':
        device.activeAccountId = input.accountId; device.activeProviderId = null; device.activeProviderGroup = null;
        break;
      case 'provider': device.activeProviderId = input.providerId; device.activeProviderGroup = null; break;
      case 'aggregate': device.activeProviderId = `aggregate:${input.aggregateId}`; device.activeProviderGroup = null; break;
      case 'provider-group': device.activeProviderId = null; device.activeProviderGroup = input.group; break;
      default: response.writeHead(404);
    }
    result = { ...device, requiresRestart: false };
  }
  else if (path === '/sync/totp') {
    if (request.method === 'PUT') {
      const incoming = JSON.parse(body);
      const entries = new Map([...vault.entries, ...incoming.entries].map(entry => [entry.id, entry]));
      for (const tombstone of incoming.tombstones) entries.delete(tombstone.id);
      vault = { ...incoming, entries: [...entries.values()] };
    }
    result = vault;
  } else if (account && path.endsWith('/usage')) result = account.usage;
  else if (account && path.endsWith('/details')) {
    if (request.method === 'PATCH') Object.assign(account, JSON.parse(body));
    result = account;
  } else if (account && path.endsWith('/reset-credits/consume')) {
    credits = credits.slice(1);
    result = { ok: true };
  } else if (account && path.endsWith('/reset-credits')) result = { credits };
  else if (path === '/admin/api/profile/password' || path === '/auth/logout') result = { ok: true };
  else { response.writeHead(404); result = { message: '本地预览暂不提供此操作' }; }
  response.end(JSON.stringify(result));
});
const sockets = new WebSocketServer({ server });
sockets.on('connection', (socket, request) => socket.on('message', raw => {
  const message = JSON.parse(raw.toString());
  if (request.url === '/api/v1/client-updates') { subscribe(socket, message); return; }
  if (message.type !== 'account-usage') {
    socket.send(JSON.stringify({ type: 'devices-snapshot', devices }));
    return;
  }
  usageRequests.push(message);
  const account = accounts.find(item => item.id === message.accountId);
  const consumed = message.action === 'consume' && message.accountId !== usageFailure;
  const usage = { ...account.usage, fetchedAt: new Date().toISOString(),
    primary: { ...account.usage.primary, remainingPercent: consumed ? 42 : 64 } };
  const error = message.accountId === usageFailure ? '电脑未确认额度消耗完成，请先查看用量，避免重复消耗。'
    : message.accountId === refreshFailure ? '额度已消耗，但用量刷新失败，请稍后刷新用量。' : null;
  setTimeout(() => {
    if (socket.readyState !== 1) return;
    socket.send(JSON.stringify({ type: 'account-usage-result', requestId: message.requestId,
      data: { consumed, usage: message.accountId === refreshFailure ? null : usage, error } }));
  }, usageDelay);
}));
server.listen(1491, '127.0.0.1', () => console.log('Management fixture: http://127.0.0.1:1491'));
