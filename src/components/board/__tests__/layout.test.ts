import {
  computeOffsets,
  describeDrop,
  HEADER_HEIGHT,
  moveKey,
  resolveDropIndex,
  ROW_GAP,
  ROW_HEIGHT,
  SECTION_GAP,
} from '../layout';

const SLOT = ROW_HEIGHT + ROW_GAP;
// Inbox: a, b. Work: c. Home: (empty).
const keys = ['h:@inbox', 't:a', 't:b', 'h:work', 't:c', 'h:home'];

describe('computeOffsets', () => {
  it('stacks headers and rows with section gaps', () => {
    const { offsets, total } = computeOffsets(keys);
    expect(offsets['h:@inbox']).toBe(0);
    expect(offsets['t:a']).toBe(HEADER_HEIGHT);
    expect(offsets['t:b']).toBe(HEADER_HEIGHT + SLOT);
    expect(offsets['h:work']).toBe(HEADER_HEIGHT + SLOT * 2 + SECTION_GAP);
    expect(total).toBe(HEADER_HEIGHT * 3 + SLOT * 3 + SECTION_GAP * 2);
  });
});

describe('resolveDropIndex', () => {
  const centerOf = (order: string[], key: string) => computeOffsets(order).offsets[key] + ROW_HEIGHT / 2;

  it('keeps a row where it is while its center stays in its own slot', () => {
    expect(resolveDropIndex(keys, 't:b', centerOf(keys, 't:b'))).toBe(2);
  });

  it('swaps with the neighbour once the center crosses into its slot', () => {
    expect(resolveDropIndex(keys, 't:b', centerOf(keys, 't:a'))).toBe(1);
  });

  it('never lifts a row above the first header', () => {
    expect(resolveDropIndex(keys, 't:a', -200)).toBe(1);
  });

  it('enters the next group when dragged over its header', () => {
    const overWorkHeader = computeOffsets(keys).offsets['h:work'] + 4;
    const to = resolveDropIndex(keys, 't:b', overWorkHeader);
    const next = moveKey(keys, 2, to);
    expect(next).toEqual(['h:@inbox', 't:a', 'h:work', 't:b', 't:c', 'h:home']);
    // Settled: the same finger position must not bounce it back.
    expect(resolveDropIndex(next, 't:b', overWorkHeader)).toBe(next.indexOf('t:b'));
  });

  it('can be dropped into an empty group at the end of the list', () => {
    const to = resolveDropIndex(keys, 't:c', 10_000);
    expect(moveKey(keys, 4, to)).toEqual(['h:@inbox', 't:a', 't:b', 'h:work', 'h:home', 't:c']);
  });
});

describe('describeDrop', () => {
  it('reads the section and the following todo from the final order', () => {
    expect(describeDrop(['h:@inbox', 't:a', 'h:work', 't:b', 't:c'], 't:b')).toEqual({
      todoId: 'b',
      sectionId: 'work',
      beforeId: 'c',
    });
  });

  it('reports the Inbox by its section id and the end of a section as no anchor', () => {
    expect(describeDrop(keys, 't:b')).toEqual({ todoId: 'b', sectionId: '@inbox', beforeId: null });
  });

  it('reports a drop under the Priority header', () => {
    expect(describeDrop(['h:@priority', 't:c', 'h:@inbox', 't:a'], 't:c')).toEqual({
      todoId: 'c',
      sectionId: '@priority',
      beforeId: null,
    });
  });
});
