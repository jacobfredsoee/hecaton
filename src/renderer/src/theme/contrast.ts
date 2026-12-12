// The contrast between two colours, as WCAG 2 defines it (#83). The window's
// colours are checked with it against the limits in `palette.ts`.

/** A colour as red, green and blue, each from 0 to 255. */
export interface Rgb {
  red: number
  green: number
  blue: number
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** `#rgb` or `#rrggbb` as red, green and blue. Throws on anything else. */
export function parseHexColor(value: string): Rgb {
  const text = value.trim()
  if (!HEX.test(text)) throw new Error(`Not a hex colour: ${value}`)
  const digits =
    text.length === 4
      ? [...text.slice(1)].map((digit) => digit + digit)
      : [text.slice(1, 3), text.slice(3, 5), text.slice(5, 7)]
  const [red = 0, green = 0, blue = 0] = digits.map((pair) => parseInt(pair, 16))
  return { red, green, blue }
}

/** How light a colour looks, from 0 for black to 1 for white. */
export function relativeLuminance({ red, green, blue }: Rgb): number {
  const linear = (channel: number): number => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

/**
 * The contrast ratio of two hex colours, from 1 for the same colour to 21 for
 * black on white. The order of the two does not matter.
 */
export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(parseHexColor(first))
  const b = relativeLuminance(parseHexColor(second))
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
