// Utilitas URL tanpa regex, supaya tidak ada pola yang bisa backtracking
// berlebihan pada input panjang (ReDoS).

// "https://a.com///" -> "https://a.com"
export function tanpaGarisMiringAkhir(teks) {
  let akhir = teks.length;
  while (akhir > 0 && teks[akhir - 1] === '/') akhir -= 1;
  return teks.slice(0, akhir);
}

// "mqtts://user:rahasia@host:8883" -> "mqtts://***@host:8883", untuk log.
// URL tanpa kredensial dikembalikan apa adanya.
export function samarkanKredensial(url) {
  const awal = url.indexOf('//');
  if (awal === -1) return url;
  const at = url.indexOf('@', awal + 2);
  const garis = url.indexOf('/', awal + 2);
  if (at === -1 || (garis !== -1 && garis < at)) return url;
  return `${url.slice(0, awal + 2)}***${url.slice(at)}`;
}
