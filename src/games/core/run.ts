/** Chạy tiếp một bàn tới hiện tại: máy đánh, hết giờ, mở ván mới. Dùng chung cho trình duyệt và máy chủ. */
import type { BaseState, Engine, Rng, Seat, Settings } from './types'
export function advance<S extends BaseState>(E: Engine<S, any>, s: S, seats: () => Seat[], settings: Settings, now: number, rng: Rng): S {
  for (let i = 0; i < 40 && s.due !== null && s.due <= now; i++) {
    if (s.over) {
      if (!E.autoNext) break
      const fresh = seats()
      if (fresh.length < E.min) break
      s = E.start(fresh, settings, s, now, rng)
      continue
    }
    s = E.tick(s, now, rng)
  }
  return s
}
/** Khi nào cần gọi advance lần tới (null: chờ người chơi). */
export const nextDue = <S extends BaseState>(E: Engine<S, any>, s: S | null) => (!s || (s.over && !E.autoNext) ? null : s.due)
