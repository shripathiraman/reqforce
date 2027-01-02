import type { TestStep } from '@/types/test-case.types';

/** A keyword that the writer of a step put in front, which is added here already. */
const KEYWORD = /^(?:Given|GIVEN|When|WHEN|Then|THEN|And|AND|But|BUT)\b[:,]?\s*/;
const NOTE = /^Assumption\s*:/i;

function clauses(keyword: string, texts: (string | undefined)[]): string[] {
  let next = keyword;
  return texts
    .flatMap((text) => (text ?? '').split(/\r?\n/))
    .map((line) => line.trim().replace(KEYWORD, ''))
    .filter(Boolean)
    .map((line) => {
      if (NOTE.test(line)) return `# ${line}`;
      const written = `${next} ${line}`;
      next = 'And';
      return written;
    });
}

/**
 * The steps as one Gherkin scenario. The precondition is the Given, the action the When and the
 * expected result the Then. The .feature export writes the same text, see
 * backend-py/src/workspace/export/gherkin.py.
 */
export function writeScenario(title: string, steps: TestStep[]): string {
  return [
    `Scenario: ${title}`,
    ...clauses('Given', steps.map((step) => step.precondition)),
    ...steps.flatMap((step) => {
      const when = clauses('When', [step.action]);
      const input = step.inputData?.trim().replace(/\s*\r?\n\s*/g, ' ');
      return [
        ...when,
        ...(input ? [`And the input is: ${input}`] : []),
        ...clauses('Then', [step.expectedResult]),
      ];
    }),
  ].join('\n');
}
