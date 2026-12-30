import { contrast, darkShade, isReadable, nearestReadable } from '@/utils/brandColor';

describe('brand colour', () => {
  it('measures contrast like WCAG', () => {
    // Published values: black on white, and the grey that just passes on white
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  // The same colours as in backend-py/tests/test_branding.py, so that page and API agree
  it.each([
    ['#7c3aed', true],
    ['#0b5d7a', true],
    ['#767676', false],
    ['#ffff00', false],
  ])('%s is readable: %s', (color, readable) => {
    expect(isReadable(color)).toBe(readable);
  });

  it.each(['#ffff00', '#767676', '#ff0000', '#ffffff'])('finds a darker shade for %s', (color) => {
    expect(isReadable(nearestReadable(color))).toBe(true);
  });

  it.each([
    ['#000000', '#141f38'],
    ['#1f3a6e', '#141f38'],
    ['#7a0000', '#141f38'],
    // On a highlighted menu item: 15% of the shade #0891b2 over the card would be #12304a
    ['#0b5d7a', '#12304a'],
  ])('lightens %s until it can be read in the dark theme', (color, behind) => {
    expect(contrast(darkShade(color), behind)).toBeGreaterThanOrEqual(4.5);
  });
});
