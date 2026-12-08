import { describe, expect, it } from 'vitest';
import { decode, encode, shiftLetter } from '@/levels/labib/cipher';

describe('Labib cipher wheel', () => {
  it('shifts and wraps letters', () => {
    expect(shiftLetter('A', 3)).toBe('D');
    expect(shiftLetter('Y', 3)).toBe('B');
    expect(shiftLetter('A', -3)).toBe('X');
  });

  it('encodes DECODIFY to the text painted on the vault', () => {
    expect(encode('DECODIFY', 3)).toBe('GHFRGLIB');
  });

  it('decodes the vault text back to DECODIFY', () => {
    expect(decode('GHFRGLIB', 3)).toBe('DECODIFY');
  });

  it('matches the worked example on intel page 3', () => {
    expect(encode('COBRA', 3)).toBe('FREUD');
  });
});
