/**
 * Atlassian Document Format (ADF) parser
 * Converts ADF JSON to readable plain text with basic formatting
 */

interface ADFNode {
  type: string;
  text?: string;
  content?: ADFNode[];
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string }>;
}

function extractText(node: ADFNode): string {
  if (!node) return '';

  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention') return `@${(node.attrs?.text as string) ?? 'user'}`;
  if (node.type === 'emoji') return (node.attrs?.shortName as string) ?? '';
  if (node.type === 'inlineCard') return (node.attrs?.url as string) ?? '';

  if (!node.content || !Array.isArray(node.content)) return '';

  const children = node.content.map(extractText).join('');

  switch (node.type) {
    case 'paragraph':
      return children + '\n\n';
    case 'heading':
      return children + '\n\n';
    case 'blockquote':
      return children
        .split('\n')
        .filter(Boolean)
        .map((l) => `> ${l}`)
        .join('\n') + '\n\n';
    case 'codeBlock':
      return children + '\n\n';
    case 'bulletList':
    case 'orderedList':
      return (
        node.content
          .map((item, i) => {
            const text = extractText(item).trim();
            const prefix = node.type === 'orderedList' ? `${i + 1}. ` : '• ';
            return prefix + text;
          })
          .join('\n') + '\n\n'
      );
    case 'listItem':
      return children;
    case 'rule':
      return '---\n\n';
    case 'table':
    case 'tableRow':
    case 'tableHeader':
    case 'tableCell':
      return children;
    case 'mediaGroup':
    case 'mediaSingle':
      return '[media]\n';
    default:
      return children;
  }
}

export function parseADFToText(input: string | undefined | null): string {
  if (!input) return '';

  const trimmed = input.trim();
  if (!trimmed.startsWith('{')) return trimmed;

  try {
    const adf = JSON.parse(trimmed) as ADFNode;
    return extractText(adf).trim();
  } catch {
    return trimmed;
  }
}
