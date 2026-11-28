import { WARNA as W } from './warna';

// Cahaya pagi dari kiri atas: gradasi diagonal terang di kiri atas, gelap di
// kanan bawah. Dipasang sekali per halaman (lihat ledger: id tidak boleh dobel).
function Diagonal({ id, terang, gelap, tengah }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor={terang} />
      {tengah && <stop offset="0.55" stopColor={tengah} />}
      <stop offset="1" stopColor={gelap} />
    </linearGradient>
  );
}

function Vertikal({ id, atas, bawah }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={atas} />
      <stop offset="1" stopColor={bawah} />
    </linearGradient>
  );
}

export default function DefsIlustrasi() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <Vertikal id="jp-gradasi-langit" atas={W.krem} bawah={W.amberMuda} />
        <radialGradient id="jp-gradasi-matahari">
          <stop offset="0" stopColor={W.amber} />
          <stop offset="0.55" stopColor={W.amber} stopOpacity="0.55" />
          <stop offset="1" stopColor={W.amberMuda} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="jp-gradasi-bayangan">
          <stop offset="0" stopColor={W.hijauTua} stopOpacity="0.28" />
          <stop offset="1" stopColor={W.hijauTua} stopOpacity="0" />
        </radialGradient>
        <Vertikal id="jp-gradasi-bukit-jauh" atas={W.hijauMuda} bawah={W.hijauGaris} />
        <Diagonal id="jp-gradasi-bukit-dekat" terang={W.hijauSekunder} gelap={W.hijauTua} />
        <Diagonal id="jp-gradasi-sawah" terang={W.hijauGaris} tengah={W.hijauSekunder} gelap={W.hijauTua} />
        <Diagonal id="jp-gradasi-sawah-kuning" terang={W.amberMuda} tengah={W.amber} gelap={W.tanah} />
        <Vertikal id="jp-gradasi-air" atas={W.krem} bawah={W.hijauGaris} />
        <Diagonal id="jp-gradasi-padi-hijau" terang={W.hijauSekunder} gelap={W.hijauTua} />
        <Diagonal id="jp-gradasi-padi-kuning" terang={W.amberMuda} tengah={W.amber} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-padi-muda" terang={W.amberMuda} tengah={W.hijauGaris} gelap={W.hijauSekunder} />
        <Diagonal id="jp-gradasi-kulit" terang={W.kulit} tengah={W.kulit} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-caping" terang={W.amberMuda} tengah={W.amber} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-baju" terang={W.hijauSekunder} gelap={W.hijauTua} />
        <Diagonal id="jp-gradasi-celana" terang={W.tanah} gelap={W.hijauTua} />
        <Diagonal id="jp-gradasi-dinding" terang={W.krem} tengah={W.amberMuda} gelap={W.hijauGaris} />
        <Diagonal id="jp-gradasi-atap" terang={W.merahTanah} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-kayu" terang={W.kulit} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-tanah" terang={W.kulit} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-karung" terang={W.amberMuda} tengah={W.amberMuda} gelap={W.kulit} />
        <Diagonal id="jp-gradasi-blok" terang={W.amberMuda} tengah={W.amber} gelap={W.tanah} />
        <Diagonal id="jp-gradasi-kendaraan" terang={W.hijauSekunder} gelap={W.hijauTua} />
        <Vertikal id="jp-gradasi-layar" atas={W.krem} bawah={W.hijauMuda} />

        <filter id="jp-noise" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="butir" />
          <feColorMatrix
            in="butir"
            type="matrix"
            values="0 0 0 0 0.14  0 0 0 0 0.24  0 0 0 0 0.12  0 0 0 0.09 0"
            result="butirHijau"
          />
          <feComposite in="butirHijau" in2="SourceGraphic" operator="in" result="tekstur" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="tekstur" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}
