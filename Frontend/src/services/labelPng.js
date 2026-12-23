// Unduh satu label kemasan sebagai PNG 300 dpi (90 x 50 mm), dengan isi dan
// susunan yang sama dengan lembar cetak (components/pabrik/detail/BagianLain.jsx,
// LembarLabel). Ukuran dan isi dari utils/labelKemasan.js.
//
// Gambar QR diambil dengan fetch (CORS) dari GET /qr/:tokenId, bukan dari <img>
// di layar, supaya canvas tidak "tercemar" dan bisa diekspor.
import logo from '../assets/logo.png';
import { LABEL_MM, isiLabel, mmKePx, namaBerkasLabel, ptKePx, sisipkanDpi } from '../utils/labelKemasan';

const FONT_JUDUL = '"Stack Sans Headline", ui-sans-serif, system-ui, sans-serif';
const FONT_ISI = '"Stack Sans Text", ui-sans-serif, system-ui, sans-serif';

// Warna dari token palet (index.css), bukan hex di sini.
function warna(token) {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${token}`).trim();
}

function muatGambar(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar tidak termuat'));
    img.src = src;
  });
}

async function muatQr(pngUrl) {
  const url = new URL(pngUrl);
  url.searchParams.set('sizeCm', String(Math.ceil(LABEL_MM.qr / 10)));
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error('QR tidak bisa diambil');
  return createImageBitmap(await res.blob());
}

// Teks dikecilkan sampai muat di lebar kolom (varietas bisa panjang).
function tulisMuat(ctx, teks, x, y, lebarMaks, ukuranPx, font, minimalPx) {
  let ukuran = ukuranPx;
  ctx.font = `${font.tebal} ${ukuran}px ${font.keluarga}`;
  while (ctx.measureText(teks).width > lebarMaks && ukuran > minimalPx) {
    ukuran -= 2;
    ctx.font = `${font.tebal} ${ukuran}px ${font.keluarga}`;
  }
  ctx.fillText(teks, x, y, lebarMaks);
}

export async function unduhLabelPng(batch) {
  await Promise.all([
    document.fonts.load(`700 40px ${FONT_JUDUL}`),
    document.fonts.load(`400 30px ${FONT_ISI}`),
    document.fonts.load(`600 30px ${FONT_ISI}`),
  ]).catch(() => {});
  const [qr, gambarLogo] = await Promise.all([muatQr(batch.qr.pngUrl), muatGambar(logo)]);

  const isi = isiLabel(batch);
  const lebar = mmKePx(LABEL_MM.lebar);
  const tinggi = mmKePx(LABEL_MM.tinggi);
  const tepi = mmKePx(LABEL_MM.tepi);
  const sisiQr = mmKePx(LABEL_MM.qr);
  const xTeks = tepi + sisiQr + tepi;
  const lebarTeks = lebar - xTeks - tepi;

  const canvas = document.createElement('canvas');
  canvas.width = lebar;
  canvas.height = tinggi;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = warna('jp-putih');
  ctx.fillRect(0, 0, lebar, tinggi);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, tepi, Math.round((tinggi - sisiQr) / 2), sisiQr, sisiQr);
  ctx.imageSmoothingEnabled = true;
  ctx.textBaseline = 'alphabetic';

  // Logo + nama
  const sisiLogo = mmKePx(5);
  const yLogo = mmKePx(4);
  ctx.drawImage(gambarLogo, xTeks, yLogo, sisiLogo, sisiLogo);
  ctx.fillStyle = warna('jp-hijau-tua');
  ctx.font = `700 ${ptKePx(9)}px ${FONT_JUDUL}`;
  ctx.fillText('JejakPangan', xTeks + sisiLogo + mmKePx(1.5), yLogo + sisiLogo * 0.78);

  // Varietas dan jenis beras
  ctx.fillStyle = warna('jp-tinta');
  tulisMuat(ctx, isi.varietas, xTeks, mmKePx(19), lebarTeks, ptKePx(14), { tebal: 700, keluarga: FONT_JUDUL }, ptKePx(9));
  ctx.fillStyle = warna('jp-abu-teks');
  ctx.font = `400 ${ptKePx(8)}px ${FONT_ISI}`;
  ctx.fillText(isi.jenis, xTeks, mmKePx(23.5), lebarTeks);

  // Berat dan panen
  const baris = [
    ['Berat', isi.berat, mmKePx(32)],
    ['Panen', isi.panen, mmKePx(36)],
  ];
  for (const [label, nilai, y] of baris) {
    ctx.fillStyle = warna('jp-abu-teks');
    ctx.font = `400 ${ptKePx(8)}px ${FONT_ISI}`;
    ctx.fillText(label, xTeks, y);
    const geser = ctx.measureText(`${label} `).width + mmKePx(0.5);
    ctx.fillStyle = warna('jp-tinta');
    ctx.font = `600 ${ptKePx(8)}px ${FONT_ISI}`;
    ctx.fillText(nilai, xTeks + geser, y, lebarTeks - geser);
  }

  // Catatan bawah
  ctx.fillStyle = warna('jp-abu-teks');
  tulisMuat(ctx, isi.catatan, xTeks, tinggi - mmKePx(4), lebarTeks, ptKePx(6.5), { tebal: 400, keluarga: FONT_ISI }, ptKePx(5));

  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal membuat PNG'))), 'image/png')
  );
  const png = sisipkanDpi(new Uint8Array(await blob.arrayBuffer()));
  const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = namaBerkasLabel(batch);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
