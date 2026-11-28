export function babAktif(progres, jumlahBab) {
  const p = Math.min(Math.max(progres, 0), 1);
  return Math.min(Math.floor(p * jumlahBab), jumlahBab - 1);
}

// Titik i aktif selama progres di (ambang[i] - jendela, ambang[i] + jendela];
// begitu jendela itu dimasuki, titik terhitung sudah dilewati di putaran ini.
export function stasiun(progres, ambang, jendela) {
  let lewat = 0;
  let aktif = -1;
  ambang.forEach((a, i) => {
    if (progres > a - jendela) lewat = i + 1;
    if (aktif === -1 && progres > a - jendela && progres <= a + jendela) aktif = i;
  });
  return { lewat, aktif };
}

// Sticky + scroll-scrub tersendat di perangkat sentuh (address bar berubah
// tinggi saat scroll), jadi hanya dipakai di layar lebar dengan mouse.
export function modeBab({ lebar, pointerKasar, kurangiGerak }) {
  return lebar >= 768 && !pointerKasar && !kurangiGerak ? 'sticky' : 'tumpuk';
}
