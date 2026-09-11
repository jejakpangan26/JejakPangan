import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, X, PackageX } from 'lucide-react';
import FarmerSidebar from '../components/FarmerSidebar';
import { default as logo } from '../assets/logo.png';

const DUMMY_BATCHES = [
  {
    batchId: 'BCH-001',
    varietas: 'IR64',
    tanggalPanen: '2023-10-12',
    beratKg: 120,
    status: 'on_chain',
  },
  {
    batchId: 'BCH-002',
    varietas: 'Ciherang',
    tanggalPanen: '2023-10-14',
    beratKg: 250,
    status: 'in_transit',
  },
  {
    batchId: 'BCH-003',
    varietas: 'Menthik Wangi',
    tanggalPanen: '2023-10-15',
    beratKg: 85,
    status: 'on_chain',
  },
  {
    batchId: 'BCH-004',
    varietas: 'Rojolele',
    tanggalPanen: '2023-10-18',
    beratKg: 300,
    status: 'pending',
  },
  {
    batchId: 'BCH-005',
    varietas: 'IR64',
    tanggalPanen: '2023-10-20',
    beratKg: 150,
    status: 'rejected',
    alasan: 'Kadar air terlalu tinggi (melebihi 14%)',
  }
];

export default function Riwayat() {
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);

  const batches = showEmpty ? [] : DUMMY_BATCHES;

  const renderBadge = (status) => {
    switch (status) {
      case 'on_chain':
      case 'delivered':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-full bg-[#E8F0E6] text-jp-primary border border-jp-primary/10 uppercase tracking-widest shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-jp-primary"></span> Terverifikasi
          </span>
        );
      case 'pending':
      case 'hashed':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-full bg-[#FEF5E6] text-jp-primary border border-[#F8AD2D]/20 uppercase tracking-widest shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-jp-action"></span> Menunggu
          </span>
        );
      case 'in_transit':
        // Memakai warna biru pucat yang tegas agar sangat berbeda dari jp-primary (hijau)
        return (
          <span className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-full bg-[#EDF2F7] text-[#334155] border border-[#cbd5e1] uppercase tracking-widest shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#64748b]"></span> Dlm Perjalanan
          </span>
        );
      case 'rejected':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-full bg-[#FDF2F2] text-[#9B1C1C] border border-[#9B1C1C]/10 uppercase tracking-widest shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9B1C1C]"></span> Ditolak
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-full bg-gray-100 text-gray-700 border border-gray-200 uppercase tracking-widest shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-500"></span> {status}
          </span>
        );
    }
  };

  const renderActionButton = (batch) => {
    const isQrReady = ['on_chain', 'in_transit', 'delivered'].includes(batch.status);
    
    if (isQrReady) {
      return (
        <button 
          onClick={() => setSelectedBatch(batch)} 
          className="bg-jp-primary text-white px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto hover:bg-opacity-90 min-h-[44px] transition-transform hover:-translate-y-0.5 active:translate-y-0 shadow-sm"
        >
          Lihat QR
        </button>
      );
    } else {
      return (
        <button 
          disabled 
          className="bg-gray-100/80 text-gray-400 px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto cursor-not-allowed min-h-[44px]"
        >
          QR Belum Tersedia
        </button>
      );
    }
  };

  return (
    <div className="flex min-h-screen bg-white font-sans text-jp-primary">
      <FarmerSidebar 
        active="riwayat" 
        isSidebarOpen={isSidebarOpen} 
        setIsSidebarOpen={setIsSidebarOpen} 
      />

      <main className="flex-1 flex flex-col min-w-0 bg-[#FCFDFD] relative">
        {/* Mobile Header */}
        <div className="md:hidden flex items-center p-4 border-b border-gray-100 bg-white sticky top-0 z-30">
          <button onClick={() => setIsSidebarOpen(true)} className="text-jp-primary p-2 -ml-2">
            <Menu className="w-6 h-6" />
          </button>
          <span className="ml-2 font-['Stack_Sans_Headline'] font-bold text-jp-primary text-xl">JejakPangan</span>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-auto p-5 sm:p-8 lg:p-12">
          <div className="max-w-4xl mx-auto w-full">
            
            {/* Header Area */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-10 gap-4">
              <div>
                <div className="flex items-center text-sm text-gray-400 mb-3">
                  <span>Beranda</span>
                  <span className="mx-2">›</span>
                  <span className="font-bold text-gray-700">Riwayat</span>
                </div>
                <h2 className="font-['Stack_Sans_Headline'] tracking-tight font-bold text-4xl text-jp-primary">Riwayat Batch</h2>
              </div>
              <button 
                onClick={() => setShowEmpty(!showEmpty)} 
                className="text-[11px] font-bold uppercase tracking-wider text-jp-secondary border border-jp-secondary/20 rounded-full px-4 py-2 bg-white hover:bg-gray-50 transition-colors self-start sm:self-end shadow-sm"
              >
                Toggle Empty State
              </button>
            </div>

            {/* List / Empty State */}
            {batches.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-14 border-2 border-dashed border-gray-200 rounded-[2rem] bg-white mt-8 shadow-[0_2px_20px_rgba(0,0,0,0.02)]">
                 <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6 shadow-inner border border-gray-100">
                    <PackageX className="text-gray-300 w-10 h-10" />
                 </div>
                 <h3 className="font-['Stack_Sans_Headline'] font-bold text-jp-primary text-2xl mb-3">Belum Ada Batch</h3>
                 <p className="text-sm text-gray-500 mb-8 text-center max-w-sm leading-relaxed">
                    Anda belum menambahkan data panen apapun. Tambahkan batch pertama Anda untuk mulai mendigitalisasi jejak pangan Anda.
                 </p>
                 <button 
                    onClick={() => navigate('/input')} 
                    className="bg-jp-action text-white px-8 py-3.5 rounded-xl font-bold hover:bg-opacity-90 min-h-[44px] shadow-sm transition-all hover:-translate-y-0.5"
                 >
                    Input Batch Baru
                 </button>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {batches.map(batch => (
                  <div key={batch.batchId} className="group bg-white border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] rounded-[24px] p-6 sm:p-8 transition-all duration-300 hover:-translate-y-1">
                     
                     {/* Top Section: ID & Badge */}
                     <div className="flex justify-between items-start mb-6">
                        <div>
                           <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-1.5">ID Batch</p>
                           <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-jp-primary tracking-tighter">{batch.batchId}</p>
                        </div>
                        {renderBadge(batch.status)}
                     </div>

                     {/* Stats Grid - "Inner Card" */}
                     <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-8 p-5 bg-[#FAFAFA] rounded-2xl border border-gray-50 group-hover:bg-[#F5F7F5] transition-colors duration-300">
                        <div className="col-span-2 sm:col-span-1">
                           <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-1.5">Varietas</p>
                           <p className="font-bold text-jp-primary text-base">{batch.varietas}</p>
                        </div>
                        <div>
                           <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-1.5">Tanggal Panen</p>
                           <p className="font-bold text-gray-700 text-base">{batch.tanggalPanen}</p>
                        </div>
                        <div>
                           <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-1.5">Berat</p>
                           <p className="font-bold text-gray-700 text-base">{batch.beratKg} <span className="text-xs font-medium text-gray-400 ml-0.5">kg</span></p>
                        </div>
                     </div>

                     {/* Bottom Section: Error & Button */}
                     <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-gray-50 pt-6">
                        <div className="flex-1">
                           {batch.status === 'rejected' && (
                              <div className="text-xs font-bold text-[#8B3A2E] bg-[#F5E6E3]/50 inline-block px-4 py-2 rounded-xl border border-[#8B3A2E]/10">
                                Info: {batch.alasan}
                              </div>
                           )}
                        </div>
                        <div className="shrink-0 w-full sm:w-auto">
                           {renderActionButton(batch)}
                        </div>
                     </div>

                  </div>
                ))}
              </div>
            )}
            
          </div>
        </div>
      </main>

      {/* QR Code Modal */}
      {selectedBatch && (
        <div 
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" 
          onClick={() => setSelectedBatch(null)}
        >
          <div 
            className="bg-white rounded-3xl w-full max-w-sm p-8 flex flex-col items-center relative shadow-2xl animate-in zoom-in-95 duration-200" 
            onClick={e => e.stopPropagation()}
          >
            <button 
              onClick={() => setSelectedBatch(null)} 
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 p-2 transition-colors bg-gray-50 hover:bg-gray-100 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
            
            <img src={logo} alt="JejakPangan" className="h-8 mb-6 object-contain" />
            
            <h3 className="font-['Stack_Sans_Headline'] font-bold text-2xl text-jp-primary mb-2 text-center tracking-tight">
              Batch <span className="font-mono tabular-nums">{selectedBatch.batchId}</span>
            </h3>
            
            <div className="text-sm text-gray-500 text-center mb-8 bg-gray-50 px-4 py-3 rounded-xl w-full border border-gray-100">
              <span className="font-bold text-jp-primary">{selectedBatch.varietas}</span> • {selectedBatch.beratKg} kg<br/>
              Dipanen: {selectedBatch.tanggalPanen}
            </div>

            <div className="w-56 h-56 bg-white border border-gray-200 p-3 rounded-2xl mb-8 shadow-sm">
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=https://jejakpangan.id/verify/${selectedBatch.batchId}`} alt="QR Code" className="w-full h-full object-contain" />
            </div>

            <div className="flex gap-3 w-full">
               <button className="flex-1 border-2 border-jp-primary text-jp-primary py-3 rounded-xl text-sm font-bold hover:bg-[#EAF0E8] min-h-[44px] transition-colors">
                 Cetak
               </button>
               <button className="flex-1 bg-jp-primary text-white py-3 rounded-xl text-sm font-bold hover:bg-opacity-90 min-h-[44px] shadow-sm transition-colors">
                 Unduh PNG
               </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
