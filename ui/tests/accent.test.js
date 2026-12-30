import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast, shadesOf } from '../src/accent.ts';

const accents = ['#000000', '#ffffff', '#ffff00', '#0a2540', '#2f5f8f', '#808080'];
for (const r of ['00', '55', 'aa', 'ff']) {
  for (const g of ['00', '55', 'aa', 'ff']) {
    for (const b of ['00', '55', 'aa', 'ff']) {
      accents.push(`#${r}${g}${b}`);
    }
  }
}

// The backgrounds Fluent gives a page and its panels, in each theme.
const DARK_PAGE = '#292929';
const readable = (text, background, what) =>
  assert.ok(contrast(text, background) >= 4.5, `${what}: ${text} on ${background} is ${contrast(text, background).toFixed(2)}`);

test('whatever the accent, the text of the light theme is readable', () => {
  for (const accent of accents) {
    const shades = shadesOf(accent, 'light');
    readable('#ffffff', shades[80], `${accent}, button`);
    readable('#ffffff', shades[70], `${accent}, button under the pointer`);
    readable(shades[70], shades[160], `${accent}, tinted panel`);
  }
});

test('whatever the accent, the text of the dark theme is readable', () => {
  for (const accent of accents) {
    const shades = shadesOf(accent, 'dark');
    readable('#ffffff', shades[70], `${accent}, button`);
    readable('#ffffff', shades[80], `${accent}, button under the pointer`);
    readable(shades[100], DARK_PAGE, `${accent}, link`);
    readable(shades[110], shades[20], `${accent}, tinted panel`);
  }
});

test('an accent white text can be read on is used as it is', () => {
  for (const accent of ['#0a2540', '#2f5f8f', '#a4262c', '#0f6cbd']) {
    assert.equal(shadesOf(accent, 'light')[80], accent);
  }
});
