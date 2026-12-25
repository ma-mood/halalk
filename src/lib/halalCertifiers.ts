/**
 * Japanese halal certification bodies, used to name the certifier when a halal
 * logo is detected on a label.
 *
 * Source: JAKIM's gazetted list of recognised foreign halal certification bodies
 * (Japan section, 6 bodies, list dated 2026). Japan has no government halal
 * authority, so recognition by a foreign authority such as JAKIM (Malaysia) is
 * the usual yardstick. Review this list when JAKIM publishes a new one.
 *
 * A badge is information only: it never changes the ingredient verdict.
 */

export interface HalalCertifier {
  id: string;
  abbr: string;
  name_en: string;
  name_ja: string;
  /** Lower-case match terms (English, Japanese, abbreviation). */
  terms: string[];
}

export const CERTIFIER_LIST_SOURCE = 'JAKIM recognised foreign halal certification bodies (Japan), 2026';

export const JAPAN_HALAL_CERTIFIERS: HalalCertifier[] = [
  {
    id: 'jma',
    abbr: 'JMA',
    name_en: 'Japan Muslim Association',
    name_ja: '日本ムスリム協会',
    terms: ['japan muslim association', '日本ムスリム協会', 'jma'],
  },
  {
    id: 'jha',
    abbr: 'JHA',
    name_en: 'Japan Halal Association',
    name_ja: '日本ハラール協会',
    terms: ['japan halal association', '日本ハラール協会', 'jha'],
  },
  {
    id: 'jit',
    abbr: 'JIT',
    name_en: 'Japan Islamic Trust',
    name_ja: 'ジャパン・イスラミック・トラスト',
    terms: [
      'japan islamic trust',
      'ジャパン・イスラミック・トラスト',
      'ジャパンイスラミックトラスト',
      'jit',
    ],
  },
  {
    id: 'mpja',
    abbr: 'MPJA',
    name_en: 'Muslim Professional Japan Association',
    name_ja: 'ムスリム・プロフェッショナル・ジャパン協会',
    terms: [
      'muslim professional japan association',
      'muslim professional japan',
      'ムスリム・プロフェッショナル・ジャパン',
      'ムスリムプロフェッショナルジャパン',
      'mpja',
    ],
  },
  {
    id: 'naha',
    abbr: 'NAHA',
    name_en: 'Nippon Asia Halal Association',
    name_ja: '日本アジアハラール協会',
    // No bare "NAHA": it is also a city in Okinawa and would match addresses.
    terms: ['nippon asia halal association', '日本アジアハラール協会'],
  },
  {
    id: 'jhf',
    abbr: 'JHF',
    name_en: 'Japan Halal Foundation',
    name_ja: 'Japan Halal Foundation',
    terms: ['japan halal foundation'],
  },
];

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　]+/g, ' ')
    .trim();
}

function containsTerm(haystack: string, term: string): boolean {
  // Short Latin abbreviations must be whole words (so "jit" doesn't match "jitter").
  if (/^[a-z]+$/.test(term) && term.length <= 5) {
    return new RegExp(`(?<![a-z0-9])${term}(?![a-z0-9])`).test(haystack);
  }
  return haystack.includes(term);
}

/**
 * Finds the certification body named in the halal-logo text, if it is one of the
 * recognised Japanese bodies. Longer names are checked first, so
 * "Nippon Asia Halal Association" never matches as "Japan Halal Association".
 */
export function identifyHalalCertifier(
  ...texts: Array<string | undefined | null>
): HalalCertifier | null {
  const haystack = normalize(texts.filter(Boolean).join(' '));
  if (!haystack) return null;

  const candidates = JAPAN_HALAL_CERTIFIERS.flatMap((c) =>
    c.terms.map((term) => ({ certifier: c, term: normalize(term) }))
  ).sort((a, b) => b.term.length - a.term.length);

  for (const { certifier, term } of candidates) {
    if (containsTerm(haystack, term)) return certifier;
  }
  return null;
}
