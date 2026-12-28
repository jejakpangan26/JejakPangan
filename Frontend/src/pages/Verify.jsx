import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  WifiOff,
  UploadCloud,
  ExternalLink,
  LogIn,
  Ban,
  QrCode,
} from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import ErrorState from '../components/ErrorState';
import SimulatedBadge from '../components/SimulatedBadge';
import PeriksaSendiri from '../components/verify/PeriksaSendiri';
import api, { getFieldErrors } from '../services/api';
import { formatDate, formatDateTime, formatNumber, formatWeight } from '../utils/format';
import { labelJenis } from '../utils/mesin';

// L03/L04. Verifikasi publik + panel distributor -- `/v/:kode` (QR kemasan,
// data lengkap) dan `/verify/:tokenId` (nomor batch, hanya status)
// (user-flow.md bagian 3.2, 3.3, dan bagian 5 L03/L04). Route publik, tanpa
// ProtectedRoute (App.jsx) -- panel distributor (L04) dirender menyatu di
// halaman yang sama saat login sebagai distributor, bukan route terpisah
// (user-flow.md bagian 6.3).

// Persis 5 nilai `badge.status` (user-flow.md L03). FE tidak menghitung
// ulang urutan pemenang -- backend sudah mengirim satu `badge.status` final
// per panggilan. Peta ini hanya untuk warna/ikon (R13); label dan teks
// `warning` dibaca apa adanya dari respons server (R2), fallback di sini
// cuma cadangan kalau field kosong.
const BADGE_META = {
  VERIFIED: {
    icon: CheckCircle2,
    bg: 'bg-jp-hijau-tua',
    text: 'text-jp-krem',
    fallbackLabel: 'VERIFIED — Asal & Keamanan Terverifikasi',
  },
  REJECTED: {
    icon: XCircle,
    bg: 'bg-jp-merah-tanah',
    text: 'text-jp-krem',
    fallbackLabel: 'DITOLAK — Batch ini ditolak saat serah terima',
  },
  DATA_WARNING: {
    icon: AlertTriangle,
    bg: 'bg-jp-merah-tanah',
    text: 'text-jp-krem',
    fallbackLabel: 'DATA WARNING — Data batch tidak cocok dengan catatan blockchain',
  },
  NOT_RECORDED: {
    icon: Clock,
    bg: 'bg-jp-amber-muda',
    text: 'text-jp-hijau-tua',
    fallbackLabel: 'Belum tercatat di blockchain',
  },
  CHAIN_UNAVAILABLE: {
    icon: WifiOff,
    bg: 'bg-jp-amber-muda',
    text: 'text-jp-hijau-tua',
    fallbackLabel: 'Blockchain sedang tidak bisa dihubungi',
  },
  // Batch yang dibatalkan permanen setelah tercatat (mis. batch uji). Backend
  // tidak mengirim data produk untuk badge ini -- lihat TampilanBurned.
  BURNED: {
    icon: Ban,
    bg: 'bg-jp-merah-tanah',
    text: 'text-jp-krem',
    fallbackLabel: 'DIBATALKAN — Batch ini sudah di-burn dan tidak berlaku',
  },
};

// Asal tiap parameter mutu (quality_sources di Backend).
const SUMBER_PARAM = { iot: 'Sensor', manual: 'Uji manual' };

const CUSTODY_LABEL = {
  received: 'Diterima distributor',
  rejected: 'Ditolak distributor',
};

export default function Verify() {
  const { tokenId, kode } = useParams();
  const [state, setState] = useState('loading'); // loading | ready | not_found | error
  const [verify, setVerify] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // R8 (user-flow.md): GET /verify dipanggil sekali per pembukaan halaman,
  // tanpa polling -- setiap panggilan menambah baris scan_logs di backend.
  const load = useCallback(() => {
    setState('loading');
    api
      .get(kode ? `/verify/kode/${encodeURIComponent(kode)}` : `/verify/${encodeURIComponent(tokenId)}`)
      .then((response) => {
        setVerify(response.data?.data ?? null);
        setState('ready');
      })
      .catch((err) => {
        if (err.response?.status === 404) {
          setState('not_found');
        } else {
          setErrorMsg(err.friendlyMessage || 'Tidak bisa memuat halaman verifikasi.');
          setState('error');
        }
      });
  }, [tokenId, kode]);

  useEffect(() => {
    // load() dipanggil lewat setTimeout (bukan langsung di badan effect)
    // supaya tidak melanggar react-hooks/set-state-in-effect (sama seperti
    // pola di pabrik/DetailBatch.jsx).
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  // Dipanggil DistributorPanel setelah accept/reject sukses. R8 melarang
  // panggilan ulang GET /verify setelah aksi -- "tampilan diperbarui dari
  // respons aksi" (bentuk objek batch, bukan bentuk verify), jadi field yang
  // relevan disusun ulang secara lokal di sini alih-alih fetch ulang.
  //
  // Badge DATA_WARNING/CHAIN_UNAVAILABLE sengaja TIDAK diubah: keduanya soal
  // integritas hash atau koneksi RPC saat verifikasi (menang di atas status
  // rejected/verified pada urutan L03), bukan sesuatu yang berubah hanya
  // karena status batch berubah. Hanya badge VERIFIED yang aman ditransisikan
  // lokal ke REJECTED (atau tetap VERIFIED) -- kalau nanti ternyata harus
  // direvisi di semua kasus, ini murah diubah, satu fungsi ini saja.
  const applyAction = useCallback((action, batchResponse, formValues, actorName) => {
    setVerify((prev) => {
      if (!prev) return prev;
      const next = { ...prev, status: batchResponse.status, statusLabel: batchResponse.statusLabel };

      if (prev.badge?.status === 'VERIFIED') {
        next.badge =
          action === 'reject'
            ? { status: 'REJECTED', label: BADGE_META.REJECTED.fallbackLabel }
            : { status: 'VERIFIED', label: prev.badge.label };
        next.warning =
          action === 'reject'
            ? 'Batch ini ditolak distributor saat serah terima. Lihat alasan di riwayat.'
            : null;
      }

      const custodyEntry = {
        type: action === 'accept' ? 'received' : 'rejected',
        at: new Date().toISOString(),
        distributorName: actorName ?? null,
        condition: action === 'accept' ? formValues.condition : null,
        reason: action === 'reject' ? formValues.reason : null,
        reportHash: batchResponse.chainResult?.reportHash ?? null,
        txHash: batchResponse.chainResult?.handoffTxHash ?? batchResponse.chainResult?.txHash ?? null,
        explorerUrl: batchResponse.chainResult?.explorerUrl ?? null,
      };
      next.custody = [...(prev.custody ?? []), custodyEntry];

      return next;
    });
  }, []);

  if (state === 'loading') {
    return (
      <div className="min-h-screen bg-jp-krem flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (state === 'not_found') {
    return (
      <div className="min-h-screen bg-jp-krem flex items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <AlertTriangle className="w-10 h-10 text-jp-merah-tanah mx-auto mb-3" />
          <h1 className="font-['Stack_Sans_Headline'] font-bold text-lg text-jp-hijau-tua mb-2">
            Kode QR ini tidak terdaftar di sistem JejakPangan
          </h1>
          <p className="text-jp-hijau-sekunder text-sm">
            Periksa kembali kode QR pada kemasan, atau hubungi distributor kalau kode ini seharusnya valid.
          </p>
        </div>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="min-h-screen bg-jp-krem flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <ErrorState message={errorMsg} onRetry={load} />
        </div>
      </div>
    );
  }

  if (!verify) return null;

  if (verify.badge?.status === 'BURNED') return <TampilanBurned verify={verify} />;

  const panelDistributor = (
    <DistributorPanel
      tokenId={verify.batchId}
      halaman={kode ? `/v/${kode}` : `/verify/${verify.batchId}`}
      onActionApplied={applyAction}
    />
  );
  if (verify.limited) return <TampilanStatus verify={verify} panelDistributor={panelDistributor} />;

  const badgeMeta = BADGE_META[verify.badge?.status] ?? BADGE_META.NOT_RECORDED;
  const BadgeIcon = badgeMeta.icon;
  const showNetworkLabel =
    verify.blockchain?.network && verify.blockchain.network !== 'polygon' && !verify.blockchain?.simulated;
  const explorerHref = verify.blockchain?.tokenUrl || verify.blockchain?.explorerUrl;

  return (
    <div className="min-h-screen bg-jp-krem pb-16">
      <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-5">
        <div className={`rounded-xl p-4 flex items-center gap-3 ${badgeMeta.bg} ${badgeMeta.text}`}>
          <BadgeIcon className="w-6 h-6 shrink-0" />
          <div className="min-w-0">
            <p className="font-['Stack_Sans_Headline'] font-bold text-sm sm:text-base">
              {verify.badge?.label || badgeMeta.fallbackLabel}
            </p>
            <p className="text-xs opacity-90 mt-0.5">Nomor batch #{verify.batchId}</p>
          </div>
        </div>

        {verify.warning && (
          <div className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
            {verify.warning}
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap text-xs text-jp-hijau-sekunder">
          <span>Terakhir diverifikasi: {formatDateTime(verify.verifiedAt)}</span>
          {verify.blockchain?.simulated && <SimulatedBadge />}
          {showNetworkLabel && (
            <span className="inline-flex items-center px-2 py-1 rounded-md border border-jp-hijau-garis text-jp-hijau-tua">
              Jaringan uji: {verify.blockchain.network}
            </span>
          )}
        </div>

        {verify.photos && verify.photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {verify.photos.map((p) => (
              <a key={p.cid} href={p.url} target="_blank" rel="noreferrer" className="block aspect-square">
                <img src={p.url} alt="" className="w-full h-full object-cover rounded-lg border border-jp-hijau-garis" />
              </a>
            ))}
          </div>
        )}

        <Section title="Produk">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Info label="Jenis beras" value={labelJenis(verify)} full />
            <Info label="Varietas" value={verify.product?.riceVariety} />
            <Info
              label="Tingkat mutu"
              value={verify.product?.qualityClassLabel ?? (verify.quality?.gradedBySni === false ? 'Tanpa kelas SNI' : 'Tidak lengkap')}
            />
            <Info label="Tanggal panen" value={formatDate(verify.product?.harvestDate)} />
            <Info label="Tanggal giling" value={formatDate(verify.product?.millingDate)} />
            <Info label="Berat" value={formatWeight(verify.product?.weightKg)} />
            <Info label="Jumlah kemasan" value={verify.product?.unitCount ?? '-'} />
            {verify.product?.millName && <Info label="Penggilingan" value={verify.product.millName} full />}
          </dl>
          {verify.quality?.meetsSni === false && (
            <p className="mt-3 rounded-lg bg-jp-amber-muda p-3 text-sm text-jp-amber-teks">
              Mutu batch ini belum memenuhi SNI 6128:2020. VERIFIED berarti datanya asli, bukan berarti mutunya lolos SNI.
            </p>
          )}
          {verify.quality?.meetsSni && (
            <p className="mt-3 text-xs text-jp-hijau-sekunder">
              Memenuhi batas SNI 6128:2020 untuk parameter yang diuji. Butir gabah dan derajat sosoh tidak diuji.
            </p>
          )}
        </Section>

        <Section title="Asal">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Info
              label="Produsen"
              value={verify.origin?.nameDisclosed ? verify.origin?.producerName : 'Tidak diungkapkan'}
            />
            <Info label="Desa" value={verify.origin?.villageName} />
            <Info label="Kode wilayah" value={verify.origin?.regionCode} />
          </dl>
        </Section>

        {verify.quality?.params?.length > 0 && (
          <Section title="Parameter mutu">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
              {verify.quality.params.map((p) => (
                <div key={p.key}>
                  <dt className="text-xs text-jp-hijau-sekunder">{p.label}</dt>
                  <dd className="text-jp-hijau-tua">
                    {p.value !== null && p.value !== undefined ? `${formatNumber(p.value, 3)} ${p.unit}` : '-'}
                    {p.source && SUMBER_PARAM[p.source] && (
                      <span className="ml-1.5 inline-block rounded border border-jp-hijau-garis px-1.5 text-[10px] font-medium uppercase tracking-wide text-jp-hijau-sekunder align-middle">
                        {SUMBER_PARAM[p.source]}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {verify.quality.testedGrainCount > 0 && (
              <p className="mt-3 text-xs text-jp-hijau-sekunder">
                Diuji dari {formatNumber(verify.quality.testedGrainCount, 0)} butir beras.
              </p>
            )}
          </Section>
        )}

        <Section title="Data sensor">
          {verify.sensor ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-jp-hijau-sekunder">
                Diukur alat <span className="font-medium text-jp-hijau-tua">{verify.sensor.deviceId}</span> pada{' '}
                {formatDateTime(verify.sensor.measuredAt)}
                {verify.sensor.grainCount ? ` · ${formatNumber(verify.sensor.grainCount, 0)} butir dianalisis` : ''}
                {verify.sensor.sampleCount > 1 ? ` · sampel terakhir dari ${verify.sensor.sampleCount}` : ''}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {verify.sensor.values.map((m) => (
                  <div key={m.key} className="rounded-lg border border-jp-hijau-garis p-3">
                    <p className="text-xs text-jp-hijau-sekunder">{m.label}</p>
                    <p className="text-xl font-bold text-jp-hijau-tua font-['Stack_Sans_Headline']">
                      {formatNumber(m.value)} {m.unit}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-jp-hijau-sekunder">
                Ringkasan ini juga tersimpan di metadata IPFS yang terkunci di blockchain. Cocokkan lewat &quot;Periksa
                sendiri&quot; di bawah.
              </p>
            </div>
          ) : verify.iot?.available && verify.iot?.dataFlag && verify.iot.averages?.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {verify.iot.averages.map((m) => (
                <div key={m.key} className="rounded-lg border border-jp-hijau-garis p-3">
                  <p className="text-xs text-jp-hijau-sekunder">{m.label}</p>
                  <p className="text-xl font-bold text-jp-hijau-tua font-['Stack_Sans_Headline']">
                    {formatNumber(m.average)} {m.unit}
                  </p>
                  <p className="text-[11px] text-jp-hijau-sekunder">
                    min {formatNumber(m.min)} · maks {formatNumber(m.max)} · {m.samples} sampel
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-jp-hijau-sekunder">Data sensor tidak tersedia untuk batch ini.</p>
          )}
        </Section>

        <Section title="Blockchain">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Info label="Jaringan" value={verify.blockchain?.network} />
            <Info label="Hash transaksi" value={verify.blockchain?.txHash ? shorten(verify.blockchain.txHash) : '-'} />
          </dl>
          {explorerHref && (
            <a
              href={explorerHref}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-sm text-jp-hijau-tua underline"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Lihat di explorer
            </a>
          )}
        </Section>

        {verify.blockchain?.recorded && !verify.blockchain?.simulated && <PeriksaSendiri verify={verify} />}

        {verify.custody && verify.custody.length > 0 && (
          <Section title="Riwayat serah terima">
            <ol className="flex flex-col gap-3">
              {[...verify.custody].reverse().map((c) => (
                <li key={`${c.type}-${c.at}`} className="flex gap-3">
                  <div className="w-2 h-2 mt-1.5 rounded-full bg-jp-hijau-tua shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm text-jp-hijau-tua font-medium">
                      {CUSTODY_LABEL[c.type] ?? c.type}
                      {c.distributorName ? ` · ${c.distributorName}` : ''}
                    </p>
                    <p className="text-xs text-jp-hijau-sekunder">{formatDateTime(c.at)}</p>
                    {c.condition && <p className="text-xs text-jp-hijau-sekunder">Kondisi: {c.condition}</p>}
                    {c.reason && <p className="text-xs text-jp-merah-tanah">{c.reason}</p>}
                    {c.explorerUrl && (
                      <a
                        href={c.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-jp-hijau-tua underline"
                      >
                        Lihat transaksi
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {panelDistributor}

        <LinkPindaiLagi />
      </div>
    </div>
  );
}

function LinkPindaiLagi() {
  return (
    <Link to="/pindai" className="inline-flex items-center gap-1.5 self-center text-sm text-jp-hijau-tua underline">
      <QrCode aria-hidden="true" className="w-4 h-4" /> Pindai QR beras lain
    </Link>
  );
}

// Dibuka lewat nomor batch, bukan kode di QR. Nomornya mudah ditebak, jadi
// halaman ini sengaja tidak memakai badge hijau "VERIFIED": QR tiruan yang
// hanya berisi nomor tidak boleh terlihat sebagai jaminan keaslian.
function TampilanStatus({ verify, panelDistributor }) {
  const aman = verify.badge?.status === 'VERIFIED';
  const meta = BADGE_META[verify.badge?.status] ?? BADGE_META.NOT_RECORDED;
  const Ikon = aman ? QrCode : meta.icon;
  return (
    <div className="min-h-screen bg-jp-krem pb-16">
      <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-5">
        <div
          className={`rounded-xl p-4 flex items-center gap-3 ${aman ? 'bg-jp-hijau-muda text-jp-hijau-tua' : `${meta.bg} ${meta.text}`}`}
        >
          <Ikon aria-hidden="true" className="w-6 h-6 shrink-0" />
          <div className="min-w-0">
            <p className="font-['Stack_Sans_Headline'] font-bold text-sm sm:text-base">
              {aman ? 'Nomor batch ini terdaftar' : verify.badge?.label || meta.fallbackLabel}
            </p>
            <p className="text-xs opacity-90 mt-0.5">Nomor batch #{verify.batchId}</p>
          </div>
        </div>

        {verify.warning && (
          <div className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">{verify.warning}</div>
        )}

        <Section title="Status">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Info label="Status batch" value={verify.statusLabel} />
            <Info label="Tercatat di blockchain" value={verify.blockchain?.recorded ? 'Ya' : 'Belum'} />
          </dl>
        </Section>

        <p className="text-sm text-jp-hijau-sekunder">
          Nomor batch saja belum membuktikan keaslian beras. Pindai QR di kemasan untuk melihat asal, mutu, dan riwayatnya.
        </p>

        {panelDistributor}

        <LinkPindaiLagi />
      </div>
    </div>
  );
}

// Batch yang di-burn: hanya bukti pembatalannya. Data produk, asal, mutu, dan
// sensor sengaja tidak dikirim Backend, supaya batch uji tidak terlihat
// seperti beras yang beredar.
function TampilanBurned({ verify }) {
  const meta = BADGE_META.BURNED;
  const Ikon = meta.icon;
  const b = verify.blockchain ?? {};
  return (
    <div className="min-h-screen bg-jp-krem pb-16">
      <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-5">
        <div className={`rounded-xl p-4 flex items-center gap-3 ${meta.bg} ${meta.text}`}>
          <Ikon className="w-6 h-6 shrink-0" />
          <div className="min-w-0">
            <p className="font-['Stack_Sans_Headline'] font-bold text-sm sm:text-base">{verify.badge?.label || meta.fallbackLabel}</p>
            <p className="text-xs opacity-90 mt-0.5">Nomor batch #{verify.batchId}</p>
          </div>
        </div>

        {verify.warning && (
          <div className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">{verify.warning}</div>
        )}

        <Section title="Bukti pembatalan">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Info label="Jaringan" value={b.network} />
            <Info label="Di-burn" value={b.burnedAt ? formatDateTime(b.burnedAt) : '-'} />
            <Info label="Transaksi burn" value={b.burnTxHash ? shorten(b.burnTxHash) : '-'} />
            <Info label="Token dikirim ke" value={b.burnAddress ? shorten(b.burnAddress) : '-'} />
          </dl>
          {b.burnExplorerUrl && (
            <a
              href={b.burnExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-sm text-jp-hijau-tua underline"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Lihat transaksi burn di explorer
            </a>
          )}
        </Section>

        {!b.simulated && <PeriksaSendiri verify={verify} />}

        <LinkPindaiLagi />
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4">
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">{title}</h2>
      {children}
    </div>
  );
}

function Info({ label, value, full }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <dt className="text-xs text-jp-hijau-sekunder">{label}</dt>
      <dd className="text-jp-hijau-tua">{value || '-'}</dd>
    </div>
  );
}

function shorten(hash) {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}

// Cadangan R2 (enum dari GET /reference, hardcode hanya cadangan) --
// kontrak-api.md bagian 3 (`services/handoff.js:18,20-26`).
const RECEIPT_CONDITION_FALLBACK = ['Baik', 'Cukup', 'Rusak'];
const REJECT_REASON_FALLBACK = [
  'Beras berbau tidak normal / apek',
  'Ditemukan kutu atau kontaminan',
  'Berat tidak sesuai yang tertera',
  'Kemasan rusak / QR Code tidak terbaca',
  'Kondisi lainnya',
];

// L04. Panel aksi distributor -- menyatu di halaman L03 (user-flow.md bagian
// 3.2 dan 6.3). Butuh panggilan terpisah GET /batches/:tokenId (bukan
// GET /verify, yang tidak membawa `availableActions`) -- user-flow.md L04:
// "Endpoint ... GET /batches/:tokenId".
function DistributorPanel({ tokenId, halaman, onActionApplied }) {
  const hasRole = useAuthStore((s) => s.hasRole);
  const user = useAuthStore((s) => s.user);
  const isDistributor = hasRole('distributor');

  const [reasons, setReasons] = useState(REJECT_REASON_FALLBACK);
  const [conditions, setConditions] = useState(RECEIPT_CONDITION_FALLBACK);

  useEffect(() => {
    if (!isDistributor) return;
    api
      .get('/reference')
      .then((response) => {
        const data = response.data?.data ?? {};
        if (Array.isArray(data.rejectReasons) && data.rejectReasons.length > 0) setReasons(data.rejectReasons);
        if (Array.isArray(data.receiptConditions) && data.receiptConditions.length > 0) {
          setConditions(data.receiptConditions);
        }
      })
      .catch(() => {});
  }, [isDistributor]);

  const [batch, setBatch] = useState(null);
  const [loadState, setLoadState] = useState('loading'); // loading | ready | forbidden | error
  const [errorMsg, setErrorMsg] = useState('');
  const [done, setDone] = useState(null); // { message } | null

  const loadBatch = useCallback(() => {
    if (!isDistributor) return;
    setLoadState('loading');
    api
      .get(`/batches/${tokenId}`)
      .then((response) => {
        setBatch(response.data?.data ?? null);
        setLoadState('ready');
      })
      .catch((err) => {
        if (err.response?.status === 403) {
          setLoadState('forbidden');
        } else {
          setErrorMsg(err.friendlyMessage || 'Gagal memuat status batch untuk akun distributor.');
          setLoadState('error');
        }
      });
  }, [isDistributor, tokenId]);

  useEffect(() => {
    const timer = setTimeout(loadBatch, 0);
    return () => clearTimeout(timer);
  }, [loadBatch]);

  if (!isDistributor) {
    return (
      <div className="rounded-xl border border-jp-hijau-tua p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-sm text-jp-hijau-tua text-center sm:text-left">
          Petugas distributor? Masuk untuk menerima atau menolak batch ini.
        </p>
        <Link
          to={`/login?next=${halaman}`}
          className="shrink-0 min-h-[44px] px-5 inline-flex items-center justify-center gap-2 rounded-lg border-2 border-jp-hijau-tua text-jp-hijau-tua font-bold text-sm hover:bg-jp-hijau-muda transition-colors"
        >
          <LogIn className="w-4 h-4" /> Konfirmasi Khusus Distributor
        </Link>
      </div>
    );
  }

  if (loadState === 'loading') {
    return (
      <div className="flex justify-center py-4">
        <div className="w-6 h-6 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (loadState === 'forbidden') {
    return (
      <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 text-sm text-jp-hijau-sekunder">
        Batch ini belum bisa dilihat oleh akun distributor Anda.
      </div>
    );
  }

  if (loadState === 'error') {
    return <ErrorState message={errorMsg} onRetry={loadBatch} />;
  }

  if (done) {
    return (
      <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 text-sm text-jp-hijau-tua">
        {done.message}
      </div>
    );
  }

  const actions = batch?.availableActions ?? [];
  const canAccept = actions.includes('accept');
  const canReject = actions.includes('reject');

  if (!canAccept && !canReject) {
    return (
      <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 text-sm text-jp-hijau-sekunder">
        Tidak ada tindakan yang diperlukan untuk batch ini. Status saat ini: {batch?.statusLabel}.
      </div>
    );
  }

  return (
    <DistributorForms
      tokenId={tokenId}
      canAccept={canAccept}
      canReject={canReject}
      conditions={conditions}
      reasons={reasons}
      onSuccess={(action, response, formValues) => {
        onActionApplied(action, response, formValues, user?.name);
        setDone({
          message:
            action === 'accept'
              ? 'Batch berhasil diterima. Status diperbarui di atas.'
              : 'Batch berhasil ditolak. Status diperbarui di atas.',
        });
      }}
    />
  );
}

function DistributorForms({ tokenId, canAccept, canReject, conditions, reasons, onSuccess }) {
  const [tab, setTab] = useState(canAccept ? 'terima' : 'tolak');

  return (
    <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem overflow-hidden">
      {canAccept && canReject && (
        <div className="flex border-b border-jp-hijau-garis">
          <button
            type="button"
            onClick={() => setTab('terima')}
            className={`flex-1 min-h-[48px] text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
              tab === 'terima' ? 'bg-jp-hijau-tua text-jp-krem' : 'text-jp-hijau-tua hover:bg-jp-hijau-muda'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" /> Terima Batch
          </button>
          <button
            type="button"
            onClick={() => setTab('tolak')}
            className={`flex-1 min-h-[48px] text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
              tab === 'tolak' ? 'bg-jp-merah-tanah text-jp-krem' : 'text-jp-hijau-tua hover:bg-jp-hijau-muda'
            }`}
          >
            <XCircle className="w-4 h-4" /> Tolak Batch
          </button>
        </div>
      )}

      <div className="p-4">
        {tab === 'terima' && canAccept && (
          <TerimaForm tokenId={tokenId} conditions={conditions} onSuccess={onSuccess} />
        )}
        {tab === 'tolak' && canReject && <TolakForm tokenId={tokenId} reasons={reasons} onSuccess={onSuccess} />}
      </div>
    </div>
  );
}

// Dipakai TerimaForm dan TolakForm -- POST /upload/photo (field tunggal
// `photo`, kontrak-api.md bagian 2.2), opsional di kedua form (T10, ditutup).
function usePhotoUpload() {
  const [file, setFile] = useState(null);
  const [cid, setCid] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = null;
    if (!f) return;
    setError('');
    if (f.size > 5 * 1024 * 1024) {
      setError('Ukuran foto maksimal 5 MB.');
      return;
    }
    setFile(f);
    setCid(null);
    setUploading(true);
    const fd = new FormData();
    fd.append('photo', f);
    try {
      const response = await api.post('/upload/photo', fd);
      setCid(response.data?.data?.cid ?? null);
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mengunggah foto.');
      setFile(null);
    } finally {
      setUploading(false);
    }
  };

  const clear = () => {
    setFile(null);
    setCid(null);
    setError('');
  };

  return { file, cid, uploading, error, pick, clear };
}

function PhotoField({ photo, label }) {
  return (
    <div>
      <label className="block text-xs font-bold text-jp-hijau-tua mb-2">{label}</label>
      {photo.file ? (
        <div className="flex items-center gap-3 p-3 rounded-lg border border-jp-hijau-garis">
          <span className="text-sm text-jp-hijau-tua truncate flex-1">{photo.file.name}</span>
          {photo.uploading && <span className="text-xs text-jp-hijau-sekunder shrink-0">Mengunggah...</span>}
          {photo.cid && <CheckCircle2 className="w-4 h-4 text-jp-hijau-tua shrink-0" />}
          <button type="button" onClick={photo.clear} className="text-xs text-jp-merah-tanah shrink-0">
            Hapus
          </button>
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center gap-1.5 p-5 rounded-lg border-2 border-dashed border-jp-hijau-garis text-jp-hijau-sekunder cursor-pointer hover:bg-jp-hijau-muda transition-colors">
          <UploadCloud className="w-5 h-5" />
          <span className="text-xs font-medium">Klik untuk unggah foto (opsional)</span>
          <span className="text-[10px]">JPG, PNG, WEBP · maks 5 MB</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={photo.pick} />
        </label>
      )}
      {photo.error && <p className="text-jp-merah-tanah text-xs mt-1">{photo.error}</p>}
    </div>
  );
}

function ConflictNotice() {
  return (
    <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
      Status batch ini sudah berubah sejak halaman dibuka.{' '}
      <button type="button" onClick={() => window.location.reload()} className="underline font-medium">
        Muat ulang halaman
      </button>
    </div>
  );
}

function TerimaForm({ tokenId, conditions, onSuccess }) {
  const [condition, setCondition] = useState(conditions[0] ?? 'Baik');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const photo = usePhotoUpload();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (photo.uploading) return;
    setError('');
    setConflict(false);
    setSubmitting(true);
    try {
      const response = await api.post(`/batches/${tokenId}/accept`, {
        condition,
        notes: notes.trim() || undefined,
        photoCid: photo.cid || undefined,
      });
      onSuccess('accept', response.data?.data ?? {}, { condition, notes: notes.trim() });
    } catch (err) {
      if (err.response?.status === 409) {
        setConflict(true);
      } else {
        const fieldErrors = getFieldErrors(err);
        setError(fieldErrors.condition || fieldErrors.notes || err.friendlyMessage || 'Gagal memproses penerimaan batch.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (conflict) return <ConflictNotice />;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && (
        <div className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {error}
        </div>
      )}
      <div>
        <label htmlFor="terima-kondisi" className="block text-xs font-bold text-jp-hijau-tua mb-2">Kondisi Fisik Produk</label>
        <select
          id="terima-kondisi"
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
        >
          {conditions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {condition === 'Rusak' && (
        <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
          Batch dengan kondisi Rusak tetap diterima, tetapi tercatat sebagai cacat (Defect) di blockchain.
        </div>
      )}

      <div>
        <label htmlFor="terima-catatan" className="block text-xs font-bold text-jp-hijau-tua mb-2">Catatan (opsional)</label>
        <textarea
          id="terima-catatan"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Catatan mengenai kondisi batch saat tiba..."
          className="w-full px-3 py-2.5 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
        />
      </div>

      <PhotoField photo={photo} label="Foto bukti (opsional)" />

      <button
        type="submit"
        disabled={submitting || photo.uploading}
        className="w-full min-h-[48px] bg-jp-hijau-tua text-jp-krem rounded-lg font-bold text-sm hover:opacity-90 active:scale-[0.98] disabled:opacity-70 transition-all inline-flex items-center justify-center gap-2"
      >
        <CheckCircle2 className="w-5 h-5" /> {submitting ? 'Memproses...' : 'Konfirmasi Terima'}
      </button>
    </form>
  );
}

function TolakForm({ tokenId, reasons, onSuccess }) {
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [notesError, setNotesError] = useState('');
  const [conflict, setConflict] = useState(false);
  const photo = usePhotoUpload();

  const needsNotes = reason === 'Kondisi lainnya';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (photo.uploading) return;
    setError('');
    setReasonError('');
    setNotesError('');
    setConflict(false);

    if (!reason) {
      setReasonError('Pilih salah satu alasan.');
      return;
    }
    if (needsNotes && notes.trim().length === 0) {
      setNotesError('Catatan wajib diisi untuk "Kondisi lainnya".');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.post(`/batches/${tokenId}/reject`, {
        reason,
        notes: notes.trim() || undefined,
        photoCid: photo.cid || undefined,
      });
      onSuccess('reject', response.data?.data ?? {}, { reason, notes: notes.trim() });
    } catch (err) {
      if (err.response?.status === 409) {
        setConflict(true);
      } else {
        const fieldErrors = getFieldErrors(err);
        if (fieldErrors.reason) setReasonError(fieldErrors.reason);
        if (fieldErrors.notes) setNotesError(fieldErrors.notes);
        if (!fieldErrors.reason && !fieldErrors.notes) {
          setError(err.friendlyMessage || 'Gagal memproses penolakan batch.');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (conflict) return <ConflictNotice />;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && (
        <div className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {error}
        </div>
      )}
      <div>
        <label htmlFor="tolak-alasan" className="block text-xs font-bold text-jp-hijau-tua mb-2">Alasan Penolakan</label>
        <select
          id="tolak-alasan"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setReasonError('');
          }}
          className={`w-full min-h-[44px] px-3 rounded-lg border bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none ${
            reasonError ? 'border-jp-merah-tanah' : 'border-jp-hijau-garis focus:border-jp-amber focus:ring-1 focus:ring-jp-amber'
          }`}
        >
          <option value="">Pilih alasan utama penolakan...</option>
          {reasons.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        {reasonError && <p className="text-jp-merah-tanah text-xs mt-1">{reasonError}</p>}
      </div>

      <div>
        <label className="block text-xs font-bold text-jp-hijau-tua mb-2">
          Catatan{' '}
          {needsNotes ? (
            <span className="text-jp-merah-tanah">*</span>
          ) : (
            <span className="text-jp-hijau-sekunder font-normal">(opsional)</span>
          )}
        </label>
        <textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setNotesError('');
          }}
          maxLength={500}
          rows={3}
          placeholder="Detail ketidaksesuaian yang ditemukan..."
          className={`w-full px-3 py-2.5 rounded-lg border bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none ${
            notesError ? 'border-jp-merah-tanah' : 'border-jp-hijau-garis focus:border-jp-amber focus:ring-1 focus:ring-jp-amber'
          }`}
        />
        {notesError && <p className="text-jp-merah-tanah text-xs mt-1">{notesError}</p>}
      </div>

      <PhotoField photo={photo} label="Foto bukti (opsional)" />

      <button
        type="submit"
        disabled={submitting || photo.uploading}
        className="w-full min-h-[48px] bg-jp-merah-tanah text-jp-krem rounded-lg font-bold text-sm hover:opacity-90 active:scale-[0.98] disabled:opacity-70 transition-all inline-flex items-center justify-center gap-2"
      >
        <XCircle className="w-5 h-5" /> {submitting ? 'Memproses...' : 'Konfirmasi Tolak'}
      </button>
    </form>
  );
}
