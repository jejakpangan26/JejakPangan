// Menjalankan script npm di satu workspace.
// Kalau workspace-nya belum dibuat atau script-nya tidak ada, dilewati (exit 0)
// alih-alih gagal -- supaya `npm run dev` tetap jalan meskipun Backend atau
// Blockchain belum di-setup oleh anggota tim lain.
import { existsSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const [workspace, script] = process.argv.slice(2)

if (!workspace || !script) {
  console.error('Pemakaian: node scripts/run-workspace.mjs <folder-workspace> <nama-script>')
  process.exit(1)
}

const manifest = resolve(process.cwd(), workspace, 'package.json')

if (!existsSync(manifest)) {
  console.log(`[skip] ${workspace}/ belum punya package.json -- dilewati.`)
  process.exit(0)
}

const scripts = JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {}

if (!scripts[script]) {
  console.log(`[skip] ${workspace} tidak punya script "${script}" -- dilewati.`)
  process.exit(0)
}

const child = spawn('npm', ['run', script, '--workspace', workspace], {
  stdio: 'inherit',
  shell: true,
})

child.on('exit', (code) => process.exit(code ?? 0))
