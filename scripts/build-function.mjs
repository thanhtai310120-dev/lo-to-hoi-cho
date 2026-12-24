// Gộp máy chủ trò chơi thành một tệp để dán vào trình soạn Edge Function của Supabase (hoặc dùng supabase CLI).
// Dùng: node scripts/build-function.mjs  ->  supabase/functions/games/dist/index.ts  và  dist/handler.mjs (để kiểm thử bằng Node)
import { build } from 'esbuild'
const out = 'supabase/functions/games/dist'
await build({ entryPoints: ['supabase/functions/games/index.ts'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', external: ['npm:*'], outfile: `${out}/index.ts`, legalComments: 'none' })
await build({ entryPoints: ['supabase/functions/games/handler.ts'], bundle: true, format: 'esm', platform: 'node', target: 'node20', outfile: `${out}/handler.mjs` })
console.log('ok')
