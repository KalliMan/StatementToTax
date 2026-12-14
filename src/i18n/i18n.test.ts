import { describe, expect, it } from 'vitest';
import { bg } from './bg';
import { en } from './en';
import { format } from './format';

function leaves(value: unknown, path = ''): [string, unknown][] {
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [[path, value]];
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();
}

describe('i18n dictionaries', () => {
  const bgLeaves = leaves(bg);
  const enLeaves = leaves(en);

  it('have exactly the same key paths', () => {
    expect(enLeaves.map(([path]) => path).sort()).toEqual(bgLeaves.map(([path]) => path).sort());
  });

  it('contain only non-empty strings', () => {
    for (const [path, value] of [...bgLeaves, ...enLeaves]) {
      expect(typeof value, path).toBe('string');
      expect((value as string).trim().length, path).toBeGreaterThan(0);
    }
  });

  it('use the same placeholders in both languages', () => {
    const enByPath = new Map(enLeaves);
    for (const [path, bgValue] of bgLeaves) {
      expect(placeholders(enByPath.get(path) as string), path).toEqual(placeholders(bgValue as string));
    }
  });
});

describe('format', () => {
  it('replaces placeholders', () => {
    expect(format('Година {year}', { year: 2026 })).toBe('Година 2026');
  });

  it('throws when a placeholder has no value', () => {
    expect(() => format('{a}', {})).toThrow();
  });
});
