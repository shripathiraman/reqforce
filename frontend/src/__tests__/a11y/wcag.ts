import axe from 'axe-core';

/** The rule tags that make up WCAG 2.2 level AA. See docs/adr/0001-development-standards.md. */
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Returns the ids of the WCAG 2.2 AA rules that `container` breaks.
 *
 * jsdom does no layout, so this cannot see contrast (1.4.3), target size (2.5.8) or
 * hidden focus (2.4.11). Check those in a real browser.
 */
export async function findWcagViolations(container: Element): Promise<string[]> {
  const { violations } = await axe.run(container, {
    runOnly: { type: 'tag', values: WCAG_22_AA },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((violation) => violation.id);
}
