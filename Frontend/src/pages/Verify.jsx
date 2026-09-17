import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import useAuthStore from '../store/useAuthStore';
import { AlertTriangle, Check, Lock, CheckCircle, XCircle, UploadCloud, Camera } from 'lucide-react';

export default function Verify() {
  // Demo State Toggle
  const [verificationStatus, setVerificationStatus] = useState('verified'); // 'verified' | 'warning'
  
  const [showDistributorForm, setShowDistributorForm] = useState(false);
  const [activeTab, setActiveTab] = useState('terima');
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  
  const hasRole = useAuthStore((state) => state.hasRole);
  const isDistributor = hasRole('distributor');

  // Form State - Terima
  const [terimaCondition, setTerimaCondition] = useState('Baik (Sesuai Standar)');
  const [terimaNotes, setTerimaNotes] = useState('');
  
  // Form State - Tolak
  const [rejectReason, setRejectReason] = useState('');
  const [physicalCondition, setPhysicalCondition] = useState('');
  const [notes, setNotes] = useState('');

  const toggleStatus = () => {
    setVerificationStatus(prev => prev === 'verified' ? 'warning' : 'verified');
    // Hide form when switching to warning state for demo purposes
    if (verificationStatus === 'verified') {
      setShowDistributorForm(false);
    }
  };

  const handleDistributorClick = () => {
    if (isDistributor) {
      setShowDistributorForm(true);
    } else {
      setShowLoginPrompt(true);
    }
  };

  const handleTerima = (e) => {
    e.preventDefault();
    console.log("Submit Terima Batch:", { terimaCondition, terimaNotes });
  };

  const handleTolak = (e) => {
    e.preventDefault();
    console.log("Submit Tolak Batch:", { rejectReason, physicalCondition, notes });
  };

  return (
    <div className="min-h-screen bg-jp-bg text-jp-primary pb-20">
      {/* Demo Toggle */}
      <div className="bg-gray-800 text-white p-2 text-xs flex justify-end items-center px-4 md:px-8">
        <span className="mr-3 text-gray-300">Demo State:</span>
        <button 
          onClick={toggleStatus} 
          className={`px-3 py-1 rounded font-bold ${verificationStatus === 'verified' ? 'bg-green-600' : 'bg-red-600'}`}
        >
          {verificationStatus.toUpperCase()}
        </button>
      </div>

      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-8">
        
        {/* Banner Section */}
        {verificationStatus === 'warning' ? (
          <div className="bg-red-700 text-white p-4 rounded-lg flex items-center justify-center text-sm md:text-base font-bold font-['Stack_Sans_Headline']">
            <AlertTriangle className="w-5 h-5 mr-2 flex-shrink-0" /> DATA WARNING — Integritas Data Bermasalah
          </div>
        ) : (
          <div className="bg-jp-primary text-white p-4 rounded-lg flex items-center justify-center text-sm md:text-base font-bold font-['Stack_Sans_Headline']">
            <Check className="w-5 h-5 mr-2 flex-shrink-0" /> VERIFIED — Asal & Keamanan Terverifikasi
          </div>
        )}

        {/* Sub-banner Info */}
        {verificationStatus === 'warning' ? (
          <div className="mt-6 text-red-600 text-sm font-medium">
            <p className="mb-4">Status: Gagal Verifikasi On-chain</p>
            <p>Peringatan: Ditemukan ketidaksesuaian pada tanda tangan digital batch ini. Silakan hubungi admin untuk verifikasi manual.</p>
          </div>
        ) : (
          <div className="mt-2 text-xs text-jp-secondary">
            Terakhir diverifikasi: 17 Agustus 2026, 23:28 WIB
          </div>
        )}

        {/* Main Data View */}
        {verificationStatus === 'warning' ? (
          // Warning View
          <div className="mt-8">
            <div className="bg-gray-200 rounded-xl h-64 flex flex-col items-center justify-center text-gray-500 border border-gray-300">
              <Lock className="w-10 h-10 mb-3 text-gray-400" />
              <p className="text-sm font-medium px-4 text-center">Data tidak dapat ditampilkan karena gagal verifikasi</p>
            </div>
            
            {/* Environment Cards - Grayed Out */}
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 opacity-60 grayscale">
              <div className="border border-gray-200 rounded-xl p-5 bg-white flex flex-col justify-center">
                <span className="text-xs font-bold text-gray-500 mb-2">Suhu Gudang</span>
                <span className="text-3xl font-bold text-jp-primary font-['Stack_Sans_Headline']">28°C</span>
              </div>
              <div className="border border-gray-200 rounded-xl p-5 bg-white flex flex-col justify-center">
                <span className="text-xs font-bold text-gray-500 mb-2">Kelembaban</span>
                <span className="text-3xl font-bold text-jp-primary font-['Stack_Sans_Headline']">55%</span>
              </div>
            </div>
          </div>
        ) : (
          // Verified View
          <div className="mt-8">
            {showDistributorForm && isDistributor ? (
              // Compact Layout when form is expanded
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="border border-gray-200 rounded-xl p-5 bg-white">
                   <div className="bg-gray-200 rounded-lg h-48 flex items-center justify-center text-gray-400 mb-4 text-sm font-medium">
                      Foto Kemasan Beras
                   </div>
                   <h3 className="font-bold text-base text-jp-primary font-['Stack_Sans_Headline'] mb-1">Pandan Wangi - 25 Kg</h3>
                   <p className="text-xs text-gray-500">Gresik, Jawa Timur</p>
                </div>
                
                <div className="flex flex-col gap-4">
                   <div className="border border-gray-200 rounded-xl p-5 bg-white flex flex-col justify-center flex-1">
                     <span className="text-xs font-bold text-gray-500 mb-2">Suhu Gudang</span>
                     <span className="text-3xl font-bold text-jp-primary font-['Stack_Sans_Headline']">28°C</span>
                   </div>
                   <div className="border border-gray-200 rounded-xl p-5 bg-white flex flex-col justify-center flex-1">
                     <span className="text-xs font-bold text-gray-500 mb-2">Kelembaban</span>
                     <span className="text-3xl font-bold text-jp-primary font-['Stack_Sans_Headline']">55%</span>
                   </div>
                </div>
              </div>
            ) : (
              // Expanded Layout when form is not expanded
              <>
                <div className="border border-gray-200 rounded-xl bg-white overflow-hidden flex flex-col md:flex-row">
                  <div className="md:w-1/2 bg-gray-200 p-8 flex items-center justify-center text-gray-400 min-h-[300px] text-sm font-medium">
                    Foto Kemasan Beras
                  </div>
                  <div className="md:w-1/2 p-6 md:p-8 flex flex-col justify-center space-y-4">
                    <div className="border-b border-gray-100 pb-3">
                      <div className="text-xs text-gray-400 font-medium">Varietas</div>
                      <div className="text-sm font-bold text-jp-primary mt-1">Pandan Wangi</div>
                    </div>
                    <div className="border-b border-gray-100 pb-3">
                      <div className="text-xs text-gray-400 font-medium">Asal Daerah</div>
                      <div className="text-sm font-bold text-jp-primary mt-1">Gresik, Jawa Timur</div>
                    </div>
                    <div className="border-b border-gray-100 pb-3">
                      <div className="text-xs text-gray-400 font-medium">Tanggal Panen</div>
                      <div className="text-sm font-bold text-jp-primary mt-1">12 Juni 2026</div>
                    </div>
                    <div className="border-b border-gray-100 pb-3">
                      <div className="text-xs text-gray-400 font-medium">Tanggal Giling</div>
                      <div className="text-sm font-bold text-jp-primary mt-1">15 Juni 2026</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400 font-medium">Berat Bersih</div>
                      <div className="text-sm font-bold text-jp-primary mt-1">25 Kg</div>
                    </div>
                  </div>
                </div>
                
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-gray-200 rounded-xl p-5 bg-white flex flex-col justify-center">
                    <span className="text-xs font-bold text-gray-500 mb-2">Suhu Gudang</span>
                    <span className="text-3xl font-bold text-jp-primary font-['Stack_Sans_Headline']">28°C</span>
                  </div>
                  <div className="border border-gray-200 rounded-xl p-5 bg-white flex flex-col justify-center">
                    <span className="text-xs font-bold text-gray-500 mb-2">Kelembaban</span>
                    <span className="text-3xl font-bold text-jp-primary font-['Stack_Sans_Headline']">55%</span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Distributor Form Tabs */}
        {showDistributorForm && isDistributor && verificationStatus === 'verified' && (
          <div className="mt-8 border border-gray-200 rounded-xl bg-white overflow-hidden shadow-sm">
            <div className="flex border-b border-gray-200">
              <button 
                onClick={() => setActiveTab('terima')}
                className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 ${activeTab === 'terima' ? 'text-jp-primary border-b-2 border-jp-primary' : 'text-gray-400 hover:bg-gray-50'}`}
                style={{ minHeight: '44px' }}
              >
                <CheckCircle className="w-4 h-4" /> Terima Batch
              </button>
              <button 
                onClick={() => setActiveTab('tolak')}
                className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 ${activeTab === 'tolak' ? 'text-red-600 border-b-2 border-red-600' : 'text-gray-400 hover:bg-gray-50'}`}
                style={{ minHeight: '44px' }}
              >
                <XCircle className="w-4 h-4" /> Tolak Batch
              </button>
            </div>
            
            <div className="p-6 md:p-8">
              {activeTab === 'terima' ? (
                <form onSubmit={handleTerima} className="space-y-6">
                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">Kondisi Fisik Produk <span className="text-red-600">*</span></label>
                    <select 
                      value={terimaCondition}
                      onChange={(e) => setTerimaCondition(e.target.value)}
                      className="w-full border border-gray-300 rounded-md p-3 text-sm focus:ring-1 focus:ring-jp-primary outline-none bg-gray-50"
                    >
                      <option value="Baik (Sesuai Standar)">Baik (Sesuai Standar)</option>
                      <option value="Cukup">Cukup</option>
                      <option value="Rusak">Rusak</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">Catatan (Opsional)</label>
                    <textarea 
                      value={terimaNotes}
                      onChange={(e) => setTerimaNotes(e.target.value)}
                      placeholder="Tambahkan catatan mengenai kondisi batch saat tiba..."
                      className="w-full border border-gray-300 rounded-md p-3 text-sm h-24 focus:ring-1 focus:ring-jp-primary outline-none bg-gray-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">Upload Foto Bukti</label>
                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 flex flex-col items-center justify-center text-gray-400 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors">
                      <UploadCloud className="w-6 h-6 mb-2" />
                      <p className="text-xs font-medium text-gray-500">Klik untuk upload atau tarik foto ke sini</p>
                      <p className="text-[10px] mt-1">Format: JPG, PNG (Maks. 5MB)</p>
                    </div>
                  </div>
                  <button type="submit" className="w-full py-4 bg-jp-primary text-white rounded-lg font-bold text-sm hover:bg-opacity-90 flex items-center justify-center gap-2 transition-colors">
                    <CheckCircle className="w-5 h-5" /> Konfirmasi Terima
                  </button>
                </form>
              ) : (
                <form onSubmit={handleTolak} className="space-y-6">
                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">Alasan Penolakan <span className="text-red-600">*</span></label>
                    <select 
                      required
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      className="w-full border border-gray-300 rounded-md p-3 text-sm focus:ring-1 focus:ring-red-500 outline-none bg-gray-50"
                    >
                      <option value="">Pilih alasan utama penolakan...</option>
                      <option value="Beras berbau tidak normal / apek">Beras berbau tidak normal / apek</option>
                      <option value="Ditemukan kutu atau kontaminan">Ditemukan kutu atau kontaminan</option>
                      <option value="Berat tidak sesuai yang tertera">Berat tidak sesuai yang tertera</option>
                      <option value="Kemasan rusak / QR Code tidak terbaca">Kemasan rusak / QR Code tidak terbaca</option>
                      <option value="Kondisi lainnya">Kondisi lainnya</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">Kondisi Fisik Produk <span className="text-red-600">*</span></label>
                    <select 
                      required
                      value={physicalCondition}
                      onChange={(e) => setPhysicalCondition(e.target.value)}
                      className="w-full border border-gray-300 rounded-md p-3 text-sm focus:ring-1 focus:ring-red-500 outline-none bg-gray-50"
                    >
                      <option value="">Pilih kondisi...</option>
                      <option value="Baik (Sesuai Standar)">Baik (Sesuai Standar)</option>
                      <option value="Cukup">Cukup</option>
                      <option value="Rusak">Rusak</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">
                      Catatan Detail {rejectReason === 'Kondisi lainnya' ? <span className="text-red-600">*</span> : <span className="text-gray-400 font-normal ml-1">(Wajib jika Kondisi Lainnya)</span>}
                    </label>
                    <textarea 
                      required={rejectReason === 'Kondisi lainnya'}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Berikan detail mengenai ketidaksesuaian yang ditemukan..."
                      className="w-full border border-gray-300 rounded-md p-3 text-sm h-24 focus:ring-1 focus:ring-red-500 outline-none bg-gray-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-jp-primary mb-2">Upload Foto Bukti Masalah</label>
                    <div className="border-2 border-dashed border-red-200 rounded-lg p-8 flex flex-col items-center justify-center text-gray-400 bg-red-50 cursor-pointer hover:bg-red-100 transition-colors">
                      <Camera className="w-8 h-8 mb-2 text-red-300" />
                      <p className="text-xs font-medium text-red-500">Klik untuk upload atau tarik foto bukti</p>
                      <p className="text-[10px] mt-1 text-red-400">Pastikan area yang bermasalah terlihat jelas</p>
                    </div>
                  </div>
                  <button type="submit" className="w-full py-4 bg-red-700 text-white rounded-lg font-bold text-sm hover:bg-red-800 flex items-center justify-center gap-2 transition-colors">
                    <XCircle className="w-5 h-5" /> Konfirmasi Tolak
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Bottom Actions */}
        <div className="mt-12 flex flex-col md:flex-row gap-4 justify-center items-center">
          <button className="w-full md:w-auto px-8 py-3.5 bg-jp-primary text-white font-bold text-sm rounded-lg hover:bg-opacity-90 transition-colors">
            Cek Data Asli di PolygonScan
          </button>
          
          {(!showDistributorForm || !isDistributor) && (
            <div className="w-full md:w-auto relative flex flex-col items-center">
              <button 
                onClick={handleDistributorClick}
                className="w-full md:w-auto px-8 py-3.5 bg-white border-2 border-jp-primary text-jp-primary font-bold text-sm rounded-lg hover:bg-gray-50 transition-colors"
              >
                Konfirmasi Khusus Distributor
              </button>
              
              {showLoginPrompt && !isDistributor && (
                <div className="mt-3 md:absolute md:-bottom-14 w-full bg-white border border-gray-200 rounded-md shadow-lg p-3 text-xs text-center z-10">
                  Silakan login sebagai distributor <Link to="/login" className="text-green-600 font-bold ml-1 hover:underline">Login</Link>
                </div>
              )}
            </div>
          )}
        </div>
        
      </div>
    </div>
  );
}
