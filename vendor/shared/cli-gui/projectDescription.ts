/** Keep the approval focused on the exact command or proposed edit. Hide browser form data. */
export function projectDescription(name: string, input: Record<string, unknown>) {
  if (name === 'project_execute' && typeof input.command === 'string') return input.command;
  if (name.startsWith('browser_')) {
    return [name, typeof input.url === 'string' ? input.url : undefined,
      Number.isSafeInteger(input.tabId) ? '#' + input.tabId : undefined].filter(Boolean).join(' · ');
  }
  if (typeof input.path !== 'string') return;
  const lines = [input.path];
  const preview = (text: string, sign: string) => {
    const sample = text.length > 2048 ? text.slice(0, 2048) + '…' : text;
    lines.push(...sample.split(/\r?\n/u).map(line => sign + line));
  };
  if (typeof input.oldText === 'string') preview(input.oldText, '- ');
  if (typeof input.text === 'string') preview(input.text, '+ ');
  return lines.join('\n');
}
