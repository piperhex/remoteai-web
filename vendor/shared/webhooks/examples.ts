import { t } from '../localization/browserClient';

export const operations = [
  { action: 'message', label: 'client.webhooks.deliver', hint: 'client.webhooks.deliverHint' },
  { action: 'project.list', label: 'client.webhooks.projects', hint: 'client.webhooks.projectsHint' },
  { action: 'conversation.create', label: 'client.webhooks.createChat', hint: 'client.webhooks.createHint' },
  { action: 'conversation.list', label: 'client.webhooks.list', hint: 'client.webhooks.listHint' },
  { action: 'conversation.read', label: 'client.webhooks.read', hint: 'client.webhooks.readHint' },
  { action: 'conversation.append', label: 'client.webhooks.append', hint: 'client.webhooks.appendHint' },
  { action: 'conversation.stop', label: 'client.webhooks.stop', hint: 'client.webhooks.stopHint' },
] as const;

export type Operation = typeof operations[number]['action'];

function example(action: Operation) {
  const message = t('client.webhooks.sampleText');
  const title = t('client.webhooks.sampleTitle');
  const threadId = 'THREAD_ID';
  switch (action) {
    case 'message': return { action, title, message, requestId: 'review-42' };
    case 'conversation.create': return { action, title, message, requestId: 'start-42' };
    case 'project.list': case 'conversation.list': return { action };
    case 'conversation.read': return { action, threadId };
    case 'conversation.append': return { action, threadId, message, requestId: 'followup-42' };
    case 'conversation.stop': return { action, threadId, turnId: 'TURN_ID' };
  }
}

/** Examples can be shared freely. The one-time secret never enters this code path. */
export function requestExample(address: string, action: Operation) {
  const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
  return [
    `curl -X POST ${quote(address)}`,
    '  -H "Authorization: Bearer $WEBHOOK_KEY"',
    "  -H 'Content-Type: application/json'",
    `  --data ${quote(JSON.stringify(example(action), null, 2))}`,
  ].join(' \\\n');
}
