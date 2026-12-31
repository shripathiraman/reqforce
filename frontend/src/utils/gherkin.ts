export type LineKind = 'feature' | 'title' | 'section' | 'step' | 'examples' | 'table' | 'text';

export interface GherkinLine {
  kind: LineKind;
  /** A list bullet or number in front of the keyword. */
  marker: string;
  keyword: string;
  rest: string;
}

const STEP = /^(Given|When|Then|And|But)(?![\w'-])/;
const BLOCK = /^(Feature|Background|Scenario Outline|Scenario|Examples)(?=\s*:)/;
const CRITERION_ID = /^AC[-\s]?\d+\s*[.:)]/;
const LIST_MARKER = /^(?:[•*-]|\d+[.)])\s+/;
const ONE_LINE_SCENARIO = /^Given\s.*\sWhen\s.*\sThen\s/;
const BEFORE_NEXT_STEP = /\s+(?=(?:When|Then|And|But)\s)/;
const TABLE_ROW = /^\|.*\|$/;
/** A heading such as "Edge cases": short, and not a sentence. */
const HEADING = /^[^|]{1,40}(?<![.:;,!?])$/;

const BLOCK_KINDS: Record<string, LineKind> = { Feature: 'feature', Examples: 'examples' };

function readLine(line: string): GherkinLine {
  const trimmed = line.trim();
  const marker = LIST_MARKER.exec(trimmed)?.[0] ?? '';
  const content = trimmed.slice(marker.length);
  const block = BLOCK.exec(content);
  const keyword = block?.[1] ?? STEP.exec(content)?.[1] ?? '';
  let kind: LineKind = 'text';
  if (block) kind = BLOCK_KINDS[keyword] ?? 'title';
  else if (keyword) kind = 'step';
  else if (CRITERION_ID.test(content)) kind = 'title';
  else if (TABLE_ROW.test(content)) kind = 'table';
  return { kind, marker, keyword, rest: content.slice(keyword.length) };
}

function statements(line: string): string[] {
  const trimmed = line.trim();
  const content = trimmed.replace(LIST_MARKER, '');
  return ONE_LINE_SCENARIO.test(content) ? trimmed.split(BEFORE_NEXT_STEP) : [line];
}

/** Reads the text for display. No word is added, changed or moved. */
export function readGherkin(text: string): GherkinLine[] {
  const lines = text.split(/\r?\n/).flatMap(statements).map(readLine);
  const written = lines.filter((line) => line.keyword || line.rest);
  written.forEach((line, index) => {
    const next = written[index + 1];
    if (line.kind === 'text' && next?.kind === 'title' && HEADING.test(line.rest)) {
      line.kind = 'section';
    }
  });
  return lines;
}
