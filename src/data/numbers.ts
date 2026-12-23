const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']

export function readNumber(n: number): string {
  if (n < 10) return DIGITS[n]
  const t = Math.floor(n / 10), u = n % 10
  const head = t === 1 ? 'mười' : `${DIGITS[t]} mươi`
  const tail = u === 0 ? '' : u === 5 ? 'lăm' : u === 1 && t > 1 ? 'mốt' : u === 4 && t > 1 ? 'tư' : DIGITS[u]
  return `${head} ${tail}`.trim()
}
