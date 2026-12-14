import { describe, expect, it } from 'vitest';
import { findColumns } from './headers';

describe('findColumns', () => {
  const header = ['Record Type', 'Vested Qty.', 'Note', 'Vested Qty.', 'Extra'];

  it('finds columns by name and occurrence, in any order, ignoring extra columns', () => {
    expect(
      findColumns(header, {
        type: ['Record Type'],
        first: ['Vested Qty.'],
        second: ['Vested Qty.', 2],
        note: ['Note', 1],
      }),
    ).toEqual({ columns: { type: 0, first: 1, second: 3, note: 2 } });
  });

  it('lists every missing column, naming the occurrence when it is not the first', () => {
    expect(
      findColumns(header, { a: ['Nope'], b: ['Vested Qty.', 3], c: ['Note'], d: ['Record Type', 2] }),
    ).toEqual({ missing: ['Nope', 'Vested Qty. (3)', 'Record Type (2)'] });
  });
});
