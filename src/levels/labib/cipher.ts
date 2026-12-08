/**
 * The Caesar wheel behind the vault puzzle. Phaser-free, so it is unit tested
 * in tests/unit/labibCipher.test.ts.
 */

const A = 'A'.charCodeAt(0);

/** Slide one capital letter by `shift` places, wrapping Z -> A. */
export function shiftLetter(letter: string, shift: number): string {
  const code = letter.toUpperCase().charCodeAt(0) - A;
  if (code < 0 || code > 25) return letter;
  return String.fromCharCode(A + ((((code + shift) % 26) + 26) % 26));
}

export function encode(text: string, shift: number): string {
  return [...text].map((ch) => shiftLetter(ch, shift)).join('');
}

export function decode(text: string, shift: number): string {
  return encode(text, -shift);
}
