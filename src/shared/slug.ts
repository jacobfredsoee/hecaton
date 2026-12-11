// Lower-case ASCII slugs for ids and branch names, safe whatever the text holds.

// Letters that Unicode does not split into a base letter and an accent.
const LETTERS: Record<string, string> = {
  æ: 'ae',
  ø: 'o',
  œ: 'oe',
  ß: 'ss',
  đ: 'd',
  ł: 'l',
  þ: 'th'
}

/**
 * Lower-case letters, digits and single dashes, at most `max` characters,
 * never starting or ending with a dash. Empty when nothing usable is left.
 */
export function slugify(text: string, max: number): string {
  return text
    .toLowerCase()
    .replace(/[æøœßđłþ]/g, (letter) => LETTERS[letter] ?? letter)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
}
