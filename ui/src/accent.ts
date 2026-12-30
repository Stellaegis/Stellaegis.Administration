import type { BrandVariants } from '@fluentui/react-components';

type Oklch = { l: number; c: number; h: number };
type Rgb = [number, number, number];

/** Text under this contrast is hard to read (WCAG 2, AA). */
const READABLE = 4.5;

/**
 * The sixteen shades Fluent draws a theme from, out of the one color the host gives. Fluent puts white text on shade 80
 * in the light theme, on shade 70 in the dark one, and writes with shades 80 and 100: the lightness of each follows,
 * whatever the color, and its hue is kept. The color of the host is shade 80 as it is, unless white text could not be
 * read on it.
 */
export function shadesOf(accent: string, theme: 'light' | 'dark'): BrandVariants {
  const color = toOklch(parse(accent));
  // On a dark page, a color close to black would leave a button out of sight.
  const key = readableUnderWhite(theme === 'dark' ? { ...color, l: Math.max(color.l, 0.45) } : color);
  const darkest = Math.min(0.2, key.l * 0.4);
  const lightFrom = Math.max(key.l, 0.58);

  const shades: Record<number, string> = {};
  for (let shade = 10; shade <= 160; shade += 10) {
    const below = (80 - shade) / 70;
    const above = (shade - 80) / 80;
    shades[shade] = toHex(
      toRgb(
        shade <= 80
          ? { l: mix(key.l, darkest, below), c: key.c * mix(1, 0.4, below), h: key.h }
          : { l: mix(lightFrom, 0.96, above), c: key.c * mix(1, 0.12, above), h: key.h },
      ),
    );
  }
  return shades as BrandVariants;
}

/** The contrast between two colors, from 1 to 21 (WCAG 2). */
export function contrast(one: string, other: string): number {
  const [a, b] = [luminance(parse(one)), luminance(parse(other))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function readableUnderWhite(color: Oklch): Oklch {
  let { l } = color;
  while (contrast(toHex(toRgb({ ...color, l })), '#ffffff') < READABLE) {
    l -= 0.005;
  }
  return { ...color, l };
}

const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** `#rrggbb`, which the options of the host have checked, in linear light. */
function parse(hex: string): Rgb {
  const channel = (at: number) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

function toHex(rgb: Rgb): string {
  const channel = (value: number) => {
    const inside = Math.min(1, Math.max(0, value));
    const encoded = inside <= 0.0031308 ? inside * 12.92 : 1.055 * inside ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255).toString(16).padStart(2, '0');
  };
  return `#${rgb.map(channel).join('')}`;
}

const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// OKLCH, where equal steps of lightness look equal whatever the hue: https://bottosson.github.io/posts/oklab/
function toOklch([r, g, b]: Rgb): Oklch {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, bb), h: Math.atan2(bb, a) };
}

/** The color in linear light, its chroma lowered until a screen can show it. */
function toRgb({ l: lightness, c, h }: Oklch): Rgb {
  for (let chroma = c; ; chroma = chroma < 0.002 ? 0 : chroma * 0.97) {
    const [a, bb] = [chroma * Math.cos(h), chroma * Math.sin(h)];
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * bb) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * bb) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * bb) ** 3;
    const rgb: Rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (chroma === 0 || rgb.every((value) => value > -0.0005 && value < 1.0005)) {
      return rgb;
    }
  }
}
