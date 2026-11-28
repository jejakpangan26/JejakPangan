// Menunggu hosting menjalankan commit yang baru di-deploy, lalu memeriksa
// kesehatannya. Dipakai job Deploy di .github/workflows/cicd.yml; bisa juga
// dijalankan manual:
//
//   node scripts/tunggu-deploy.mjs --url https://jejakpangan.com --commit <sha>
//        [--sejak <waktu ISO>] [--batas-menit 15] [--jeda 15]
//
// Versi baru dianggap sudah berjalan bila GET /api/v1/health melaporkan commit
// yang sama. Bila server tidak bisa membaca commit-nya (commit: null), cukup
// waktu mulai prosesnya (startedAt) yang sesudah --sejak. Setelah itu diperiksa:
// status healthy, database up, dan halaman utama tersaji.
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({
  options: {
    url: { type: 'string' },
    commit: { type: 'string' },
    sejak: { type: 'string' },
    'batas-menit': { type: 'string', default: '15' },
    jeda: { type: 'string', default: '15' },
  },
});
if (!o.url || !o.commit) {
  console.error('Wajib: --url <alamat situs> dan --commit <sha>');
  process.exit(2);
}

const dasar = o.url.replace(/\/+$/, '');
const sejak = o.sejak ? new Date(o.sejak).getTime() : Date.now();
const batasMenit = Number(o['batas-menit']);
const batas = Date.now() + batasMenit * 60_000;
const jedaMs = Number(o.jeda) * 1000;
const pendek = o.commit.slice(0, 7);
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const gagal = (pesan) => {
  console.error(`::error title=Deploy gagal::${pesan}`);
  process.exit(1);
};

async function ambilHealth() {
  try {
    const res = await fetch(`${dasar}/api/v1/health`, { signal: AbortSignal.timeout(20_000) });
    const json = await res.json().catch(() => null);
    return { status: res.status, data: json?.data ?? null };
  } catch (err) {
    return { status: 0, galat: err.cause?.code ?? err.name };
  }
}

const versiBaru = (d) =>
  Boolean(d) && (d.commit ? d.commit === o.commit : Boolean(d.startedAt) && new Date(d.startedAt).getTime() >= sejak);

console.log(`Menunggu ${dasar} menjalankan commit ${pendek} (paling lama ${batasMenit} menit)...`);
let terakhir = '';
let health;
for (;;) {
  health = await ambilHealth();
  const d = health.data;
  const keadaan =
    health.status === 0
      ? `tidak terjangkau (${health.galat})`
      : `HTTP ${health.status}, commit ${d?.commit?.slice(0, 7) ?? '-'}, proses mulai ${d?.startedAt ?? '-'}`;
  if (keadaan !== terakhir) {
    console.log(`  ${new Date().toISOString()}  ${keadaan}`);
    terakhir = keadaan;
  }
  if (health.status === 200 && versiBaru(d)) break;
  if (Date.now() > batas) {
    gagal(`Commit ${pendek} belum berjalan di ${dasar} setelah ${batasMenit} menit. Periksa log deploy di hPanel Hostinger.`);
  }
  await tidur(jedaMs);
}

const d = health.data;
console.log(`Versi baru berjalan (commit ${d.commit?.slice(0, 7) ?? 'tidak diketahui'}, mulai ${d.startedAt}).`);
if (d.status !== 'healthy' || d.database !== 'up') {
  gagal(`Versi baru berjalan tapi tidak sehat: status ${d.status}, database ${d.database}.`);
}

const halaman = await fetch(`${dasar}/`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
const html = halaman ? await halaman.text() : '';
if (!halaman?.ok || !html.includes('id="root"')) {
  gagal(`Halaman utama ${dasar}/ tidak tersaji dengan benar (HTTP ${halaman?.status ?? 'tidak terjangkau'}).`);
}

console.log(`::notice title=Deploy berhasil::${dasar} menjalankan ${pendek}: ${d.env}, database ${d.database}, chain ${d.chainMode}, IPFS ${d.ipfsMode}.`);
