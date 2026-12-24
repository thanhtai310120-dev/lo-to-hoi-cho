import type { Rng } from './types'
/** Ngẫu nhiên mật mã, có ở cả trình duyệt lẫn máy chủ Deno. */
export const cryptoRng: Rng = (max) => {
  const limit = Math.floor(0x1_0000_0000 / max) * max, buf = new Uint32Array(1)
  do crypto.getRandomValues(buf); while (buf[0] >= limit)
  return buf[0] % max
}
/** Ngẫu nhiên có hạt giống, chỉ dùng trong kiểm thử. */
export const seeded = (seed: number): Rng => { let x = seed >>> 0 || 1; return (max) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % max } }
