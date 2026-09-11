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
  const [showEmpty, setShowEmpty] = useState(false); // Toggle for demo
  const [selectedBatch, setSelectedBatch] = useState(null); // For QR Modal

  const batches = showEmpty ? [] : DUMMY_BATCHES;

  const renderBadge = (status) => {
    switch (status) {
      case 'on_chain':
      case 'delivered':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-green-100 text-green-700 uppercase tracking-wide">Terverifikasi</span>;
      case 'pending':
      case 'hashed':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-yellow-100 text-yellow-700 uppercase tracking-wide">Menunggu</span>;
      case 'in_transit':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-blue-100 text-blue-700 uppercase tracking-wide">Dalam Perjalanan</span>;
      case 'rejected':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-red-100 text-red-700 uppercase tracking-wide">Ditolak</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-gray-100 text-gray-700 uppercase tracking-wide">{status}</span>;
    }
  };

  const renderActionButton = (batch) => {
    const isQrReady = ['on_chain', 'in_transit', 'delivered'].includes(batch.status);
    
    if (isQrReady) {
      return (
        <button 
          onClick={() => setSelectedBatch(batch)} 
          className="bg-jp-primary text-white px-5 py-2.5 rounded-lg font-bold text-sm w-full md:w-auto hover:bg-opacity-90 min-h-[44px] transition-colors whitespace-nowrap shadow-sm"
        >
          Lihat QR
        </button>
      );
    } else {
      return (
        <button 
          disabled 
          className="bg-gray-100 text-gray-400 px-5 py-2.5 rounded-lg font-bold text-sm w-full md:w-auto cursor-not-allowed min-h-[44px] whitespace-nowrap"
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

      <main className="flex-1 flex flex-col min-w-0 bg-white relative">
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
              <div>
                <div className="flex items-center text-sm text-gray-400 mb-2">
                  <span>Beranda</span>
                  <span className="mx-2">›</span>
                  <span className="font-bold text-gray-700">Riwayat</span>
                </div>
                <h2 className="font-['Stack_Sans_Headline'] font-bold text-3xl text-jp-primary">Riwayat Batch</h2>
              </div>
              <button 
                onClick={() => setShowEmpty(!showEmpty)} 
                className="text-xs text-blue-500 hover:text-blue-700 underline self-start sm:self-end"
              >
                Toggle Empty State (Demo)
              </button>
            </div>

            {/* List / Empty State */}
            {batches.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 border-2 border-dashed border-gray-200 rounded-2xl bg-[#FAFAFA] mt-8">
                 <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mb-5 shadow-sm border border-gray-100">
                    <PackageX className="text-gray-300 w-8 h-8" />
                 </div>
                 <h3 className="font-bold text-gray-700 text-lg mb-2">Belum Ada Batch</h3>
                 <p className="text-sm text-gray-500 mb-8 text-center max-w-sm leading-relaxed">
                    Anda belum menambahkan data panen apapun. Tambahkan batch pertama Anda untuk mulai pelacakan.
                 </p>
                 <button 
                    onClick={() => navigate('/input')} 
                    className="bg-jp-action text-white px-8 py-3 rounded-lg font-bold hover:bg-opacity-90 min-h-[44px] shadow-sm transition-all hover:-translate-y-0.5"
                 >
                    Input Batch Baru
                 </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {batches.map(batch => (
                  <div key={batch.batchId} className="bg-white border border-gray-200 shadow-sm rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all hover:shadow-md hover:border-gray-300">
                     <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-3 mb-1">
                           <span className="font-bold text-jp-primary text-lg">{batch.batchId}</span>
                           {renderBadge(batch.status)}
                        </div>
                        <div className="text-sm text-gray-600 flex flex-col sm:flex-row sm:items-center sm:gap-3 gap-1">
                           <span>Varietas: <strong className="text-jp-primary">{batch.varietas}</strong></span>
                           <span className="hidden sm:inline text-gray-300">•</span>
                           <span>Panen: <strong className="text-gray-700">{batch.tanggalPanen}</strong></span>
                           <span className="hidden sm:inline text-gray-300">•</span>
                           <span>Berat: <strong className="text-gray-700">{batch.beratKg} kg</strong></span>
                        </div>
                        {batch.status === 'rejected' && (
                           <div className="mt-2 text-xs font-medium text-red-600 bg-red-50 inline-block px-3 py-1.5 rounded-md border border-red-100 self-start">
                             Alasan: {batch.alasan}
                           </div>
                        )}
                     </div>
                     <div className="shrink-0 flex items-center justify-center">
                        {renderActionButton(batch)}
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
            className="bg-white rounded-2xl w-full max-w-sm p-8 flex flex-col items-center relative shadow-2xl animate-in zoom-in-95 duration-200" 
            onClick={e => e.stopPropagation()}
          >
            <button 
              onClick={() => setSelectedBatch(null)} 
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 p-2 transition-colors bg-gray-50 hover:bg-gray-100 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
            
            <img src={logo} alt="JejakPangan" className="h-8 mb-6 object-contain" />
            
            <h3 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-primary mb-2 text-center">
              Batch {selectedBatch.batchId}
            </h3>
            
            <div className="text-sm text-gray-500 text-center mb-8 bg-gray-50 px-4 py-2 rounded-lg w-full border border-gray-100">
              <span className="font-bold text-jp-primary">{selectedBatch.varietas}</span> • {selectedBatch.beratKg} kg<br/>
              Dipanen: {selectedBatch.tanggalPanen}
            </div>

            <div className="w-56 h-56 bg-white border border-gray-200 p-3 rounded-2xl mb-8 shadow-sm">
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=https://jejakpangan.id/verify/${selectedBatch.batchId}`} alt="QR Code" className="w-full h-full object-contain" />
            </div>

            <div className="flex gap-3 w-full">
               <button className="flex-1 border-2 border-jp-primary text-jp-primary py-2.5 rounded-xl text-sm font-bold hover:bg-[#EAF0E8] min-h-[44px] transition-colors">
                 Cetak
               </button>
               <button className="flex-1 bg-jp-primary text-white py-2.5 rounded-xl text-sm font-bold hover:bg-opacity-90 min-h-[44px] shadow-sm transition-colors">
                 Unduh PNG
               </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
