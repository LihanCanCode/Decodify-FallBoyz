/** True on phones and tablets: the main pointer is a finger, not a mouse. */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}
