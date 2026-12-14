/** Replaces {name} placeholders. Throws if a placeholder has no value, so a missing value is never shown as "{name}". */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`Missing value for placeholder {${name}} in "${template}"`);
    }
    return String(value);
  });
}
