import type { Parent, RootContent } from 'mdast';
import { presentationReferences } from '../chat/presentationReferences';

export function remarkPresentations() {
  return function scan(parent: Parent) {
    parent.children = parent.children.flatMap((node): RootContent[] => {
      if (node.type !== 'text' && node.type !== 'inlineCode') {
        if ('children' in node && node.type !== 'link' && node.type !== 'linkReference') scan(node);
        return [node];
      }
      const parts = presentationReferences(node.value, node.type === 'inlineCode');
      return parts?.map(({ text, href }) => href
        ? { type: 'link', url: href, children: [{ type: node.type, value: text }] }
        : { type: 'text', value: text }) ?? [node];
    });
  };
}
