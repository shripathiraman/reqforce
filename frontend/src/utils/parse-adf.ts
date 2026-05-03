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

  let result = input;
  let searchIndex = 0;

  // Search for potential ADF JSON objects within the text
  while ((searchIndex = result.indexOf('{"type":', searchIndex)) !== -1) {
    let braceCount = 0;
    let foundEnd = -1;

    // Find the matching closing brace for this JSON object
    for (let i = searchIndex; i < result.length; i++) {
      if (result[i] === '{') braceCount++;
      else if (result[i] === '}') {
        braceCount--;
        if (braceCount === 0) {
          foundEnd = i;
          break;
        }
      }
    }

    if (foundEnd !== -1) {
      const jsonStr = result.substring(searchIndex, foundEnd + 1);
      try {
        const adf = JSON.parse(jsonStr) as ADFNode;
        if (adf.type && (adf.content || adf.text)) {
          const parsed = extractText(adf).trim();
          result = result.substring(0, searchIndex) + parsed + result.substring(foundEnd + 1);
          // Move search index past the parsed content
          searchIndex += parsed.length;
          continue;
        }
      } catch {
        // Not valid JSON or not an ADF node, skip it
      }
    }
    // Increment search index to avoid infinite loop if no replacement was made
    searchIndex += 8;
  }

  return result.trim();
}
