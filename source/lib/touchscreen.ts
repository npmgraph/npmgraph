export const isTouchscreen =
  globalThis.window !== undefined &&
  globalThis.matchMedia('(pointer: coarse)').matches;
