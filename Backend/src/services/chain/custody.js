import { getAddress, keccak256, toUtf8Bytes } from 'ethers';

/**
 * Alamat penerima token saat serah terima ke distributor (addHandoff).
 *
 * Distributor tidak wajib punya wallet (F-06: login lewat akun biasa, backend
 * yang memanggil contract). Kalau alamat wallet-nya terdaftar, token dikirim
 * ke sana. Kalau tidak, token dikirim ke "alamat kustodi" yang diturunkan
 * secara deterministik dari ID akun distributor.
 *
 * Alamat kustodi tidak punya private key -- token yang sampai di sana tidak
 * bisa dipindahkan lagi. Itu disengaja: di lingkup pilot, distributor adalah
 * titik akhir rantai yang dicatat (PRD §1.4), dan alamat ini hanya berfungsi
 * sebagai penanda "batch ini sekarang di tangan distributor X" yang bisa
 * diperiksa siapa pun di PolygonScan.
 */
export function custodyAddress({ id, wallet_address: walletAddress }) {
  if (walletAddress) return getAddress(walletAddress);
  return getAddress('0x' + keccak256(toUtf8Bytes(`jejakpangan:custody:${id}`)).slice(-40));
}
