import { readGherkin, type GherkinLine, type LineKind } from '@/utils/gherkin';
import { cn } from '@/utils/cn';

const HEADINGS: LineKind[] = ['feature', 'title', 'section'];

// Steps hang, so that a wrapped line stays apart from the next keyword
const STYLES: Record<LineKind, string> = {
  feature: 'font-semibold',
  title: 'mt-4 font-semibold first:mt-0 [[data-kind=section]+&]:mt-0',
  section: 'mb-1.5 mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground first:mt-0',
  step: 'mt-0.5 pl-7 -indent-3',
  examples: 'mt-0.5 pl-4',
  table: 'pl-11 font-mono text-xs',
  text: 'min-h-2',
};

/** One level further in, below a Feature line. */
const UNDER_FEATURE: Partial<Record<LineKind, string>> = {
  title: 'pl-3.5',
  step: 'pl-10',
  examples: 'pl-7',
  table: 'pl-14',
};

function Line({ line, underFeature }: { line: GherkinLine; underFeature: boolean }) {
  const Tag = HEADINGS.includes(line.kind) ? 'h4' : 'p';
  return (
    <Tag
      data-kind={line.kind}
      className={cn('whitespace-pre-wrap', STYLES[line.kind], underFeature && UNDER_FEATURE[line.kind])}
    >
      {line.marker}
      {line.keyword && <strong className="font-bold text-primary">{line.keyword}</strong>}
      {line.rest}
    </Tag>
  );
}

export function GherkinText({ text }: { text: string }) {
  const lines = readGherkin(text);
  const underFeature = lines.some((line) => line.kind === 'feature');
  return (
    <div className="min-w-0 break-words text-foreground">
      {lines.map((line, index) => (
        <Line key={index} line={line} underFeature={underFeature} />
      ))}
    </div>
  );
}

interface AcceptanceCriteriaProps {
  items: string[];
  marker?: 'number' | 'bullet';
}

/** One entry for each stored criterion. A single one needs no number or bullet. */
export function AcceptanceCriteria({ items, marker = 'number' }: AcceptanceCriteriaProps) {
  const several = items.length > 1;
  return (
    <ul className={cn('space-y-3 text-sm', several && marker === 'bullet' && 'list-disc pl-5')}>
      {items.map((item, index) => (
        <li key={index}>
          {several && marker === 'number' ? (
            <div className="flex gap-2">
              <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-medium text-primary">
                {index + 1}
              </span>
              <GherkinText text={item} />
            </div>
          ) : (
            <GherkinText text={item} />
          )}
        </li>
      ))}
    </ul>
  );
}
