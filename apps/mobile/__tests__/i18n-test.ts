/**
 * ADR-0018 · the app's own text is English: short, plain and complete. Learning content
 * (questions, explanations, audio) comes in the student's medium from the server, not from
 * these files.
 */
import en from '@/i18n/en.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') acc[path] = value;
    else Object.assign(acc, flatten(value, path));
    return acc;
  }, {});
}

const strings = Object.entries(flatten(en as Tree));
const withoutVars = (s: string) => s.replace(/{{\s*\w+\s*}}/g, '');

describe('UI text (ADR-0018)', () => {
  it('has no empty strings', () => {
    for (const [key, value] of strings) {
      expect({ key, empty: value.trim() === '' }).toEqual({ key, empty: false });
    }
  });

  it('is English: no Tamil or Sinhala script in the app UI', () => {
    const script = /[஀-௿඀-෿]/;
    for (const [key, value] of strings) {
      expect({ key, local: script.test(value) }).toEqual({ key, local: false });
    }
  });

  it('is short: no string longer than 160 characters', () => {
    for (const [key, value] of strings) {
      expect({ key, long: withoutVars(value).length > 160 }).toEqual({ key, long: false });
    }
  });
});

/**
 * ST-59 AC4 · errors use plain words, never codes. No string may contain an error code
 * (snake_case), an HTTP status, or technical words a student should never see.
 */
describe('plain words (ST-59)', () => {
  const technical =
    /\b[a-z]+_[a-z_]+\b|\b[45]\d\d\b|\b(error|exception|null|undefined|sql|http|jwt|token)\b/i;
  it('has no codes or jargon', () => {
    for (const [key, value] of strings) {
      expect({ key, technical: technical.test(withoutVars(value)) }).toEqual({
        key,
        technical: false,
      });
    }
  });
});
