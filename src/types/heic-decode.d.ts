declare module 'heic-decode' {
  /** An iPhone photo's pixels (RGBA), already turned upright. */
  export default function decode(input: { buffer: Uint8Array }): Promise<{ width: number; height: number; data: Uint8ClampedArray }>
}
