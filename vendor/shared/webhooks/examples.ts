import { t } from '../localization/browserClient';

export const operations = [
  { action: 'message', label: 'client.webhooks.deliver', hint: 'client.webhooks.deliverHint' },
  { action: 'device.list', label: 'client.webhooks.devices', hint: 'client.webhooks.devicesHint' },
  { action: 'project.list', label: 'client.webhooks.projects', hint: 'client.webhooks.projectsHint' },
  { action: 'conversation.create', label: 'client.webhooks.createChat', hint: 'client.webhooks.createHint' },
  { action: 'conversation.list', label: 'client.webhooks.list', hint: 'client.webhooks.listHint' },
  { action: 'conversation.read', label: 'client.webhooks.read', hint: 'client.webhooks.readHint' },
  { action: 'conversation.append', label: 'client.webhooks.append', hint: 'client.webhooks.appendHint' },
  { action: 'conversation.stop', label: 'client.webhooks.stop', hint: 'client.webhooks.stopHint' },
] as const;

export type Operation = typeof operations[number]['action'];
export type Routing = 'legacy' | 'fixed' | 'request';

export function availableOperations(routing: Routing) {
  return operations.filter(item => routing !== 'legacy' || item.action !== 'device.list');
}

function example(action: Operation) {
  const message = t('client.webhooks.sampleText');
  const title = t('client.webhooks.sampleTitle');
  const threadId = 'THREAD_ID';
  switch (action) {
    case 'message': return { action, title, message, requestId: 'review-42' };
    case 'conversation.create':
      return { action, title: t('client.webhooks.sampleChatTitle'), message, requestId: 'start-42' };
    case 'device.list': case 'project.list': case 'conversation.list': return { action };
    case 'conversation.read': return { action, threadId };
    case 'conversation.append': return { action, threadId, message, requestId: 'followup-42' };
    case 'conversation.stop': return { action, threadId, turnId: 'TURN_ID' };
  }
}

/** Examples can be shared freely. The one-time secret never enters this code path. */
export function requestExample(address: string, action: Operation, routing: Routing = 'fixed') {
  const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
  const body = example(action);
  const deviceId = routing === 'request' && action !== 'device.list' ? 'DEVICE_ID' : undefined;
  // Windows curl can transcode command-line arguments. A quoted heredoc keeps the JSON in UTF-8.
  const command = [
    `curl --fail-with-body -X POST ${quote(address)}`,
    '  -H "Authorization: Bearer $WEBHOOK_KEY"',
    "  -H 'Content-Type: application/json'",
    "  --data-binary @- <<'JSON'",
  ].join(' \\\n');
  return [command, JSON.stringify({ ...body, deviceId }, null, 2), 'JSON'].join('\n');
}

/** Share only the public endpoint and the language-specific templates. No key, project or user text. */
export function allExamples(address: string, routing: Routing) {
  const guide = [
    `# ${t('client.webhooks.title')} · ${t('client.webhooks.example')}`,
    t('client.webhooks.guideIntro'),
  ];
  if (routing !== 'legacy') {
    guide.push(t(routing === 'request' ? 'client.webhooks.deviceHint' : 'client.webhooks.fixedHint'));
  }
  guide.push(t('client.webhooks.guideTitle'), t('client.webhooks.guideIds'), t('client.webhooks.guideRetry'),
    t('client.webhooks.guideResults'));
  if (routing !== 'legacy') guide.push(t('client.webhooks.guideFailures'));
  const entries = availableOperations(routing);
  const ordered = [...entries.filter(item => item.action === 'device.list'),
    ...entries.filter(item => item.action !== 'device.list')];
  for (const { action, label, hint } of ordered) {
    guide.push(`## ${t(label)} · ${action}`, t(hint),
      ['```bash', requestExample(address, action, routing), '```'].join('\n'));
  }
  return guide.join('\n\n');
}
