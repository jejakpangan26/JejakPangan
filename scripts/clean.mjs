// Menghapus node_modules dan hasil build di root maupun di tiap workspace.
// Dipakai lewat `npm run clean` kalau dependency perlu dipasang ulang dari nol.
import { rmSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const workspaces = ['Frontend', 'Backend', 'Blockchain']
const targets = ['node_modules', 'dist', 'build', 'artifacts', 'cache']

const paths = [
  resolve(process.cwd(), 'node_modules'),
  ...workspaces.flatMap((ws) => targets.map((t) => resolve(process.cwd(), ws, t))),
]

for (const path of paths) {
  if (!existsSync(path)) continue
  rmSync(path, { recursive: true, force: true })
  console.log(`dihapus: ${path.replace(process.cwd() + '\', '').replace(process.cwd() + '/', '')}`)
}

console.log('\nSelesai. Jalankan `npm install` di root untuk memasang ulang.')
