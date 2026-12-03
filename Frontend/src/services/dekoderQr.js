// Membaca QR dari frame kamera atau dari foto.
//
// BarcodeDetector bawaan browser (Chrome Android, dll.) dipakai kalau ada.
// Di browser lain, termasuk Safari iPhone dan Chrome desktop Windows, dipakai
// jsQR. jsQR dimuat hanya saat dibutuhkan supaya halaman lain tidak ikut berat.

const SISI_MAKS = 800; // px; frame besar diperkecil supaya cepat di HP

async function dekoderBawaan() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null;
  try {
    const format = await window.BarcodeDetector.getSupportedFormats?.();
    if (format && !format.includes('qr_code')) return null;
    // Reflect.construct = new BarcodeDetector(...); tipenya belum dikenal
    // TypeScript, jadi analisis statis tidak bisa memastikan ini konstruktor.
    const detektor = Reflect.construct(window.BarcodeDetector, [{ formats: ['qr_code'] }]);
    return {
      jenis: 'bawaan',
      async baca(sumber) {
        const hasil = await detektor.detect(sumber);
        return hasil[0]?.rawValue ?? null;
      },
    };
  } catch {
    return null;
  }
}

async function dekoderJsqr() {
  const { default: jsQR } = await import('jsqr');
  const kanvas = document.createElement('canvas');
  const ctx = kanvas.getContext('2d', { willReadFrequently: true });
  return {
    jenis: 'jsqr',
    async baca(sumber, { fotoDiam = false } = {}) {
      const lebar = sumber.videoWidth || sumber.naturalWidth || sumber.width;
      const tinggi = sumber.videoHeight || sumber.naturalHeight || sumber.height;
      if (!lebar || !tinggi) return null;
      const skala = Math.min(1, SISI_MAKS / Math.max(lebar, tinggi));
      kanvas.width = Math.round(lebar * skala);
      kanvas.height = Math.round(tinggi * skala);
      ctx.drawImage(sumber, 0, 0, kanvas.width, kanvas.height);
      const { data, width, height } = ctx.getImageData(0, 0, kanvas.width, kanvas.height);
      // Foto diam boleh lebih lambat: coba juga versi warna terbalik.
      const hasil = jsQR(data, width, height, { inversionAttempts: fotoDiam ? 'attemptBoth' : 'dontInvert' });
      return hasil?.data ?? null;
    },
  };
}

export async function buatDekoder() {
  return (await dekoderBawaan()) ?? (await dekoderJsqr());
}

/** Membaca QR dari berkas foto (unggahan / kamera bawaan HP). */
export async function bacaQrDariFoto(dekoder, berkas) {
  const gambar = await createImageBitmap(berkas);
  try {
    return await dekoder.baca(gambar, { fotoDiam: true });
  } finally {
    gambar.close?.();
  }
}
