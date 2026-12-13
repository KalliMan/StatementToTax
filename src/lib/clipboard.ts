// CHECK WITH NAP PORTAL (Jan 2027): which decimal separator the portal accepts when a value is pasted.
export const COPY_DECIMAL_SEPARATOR = '.';

/** The text to copy for a decimal string: no grouping, the chosen decimal separator. */
export function copyNumber(value: string): string {
  return COPY_DECIMAL_SEPARATOR === '.' ? value : value.replace('.', COPY_DECIMAL_SEPARATOR);
}

/** Puts text on the clipboard. Resolves to false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
