import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, X, PackageX } from 'lucide-react';
import FarmerSidebar from '../components/FarmerSidebar';
import { default as logo } from '../assets/logo.png';
import api from '../services/api';
import SimulatedBadge from '../components/SimulatedBadge';
import { getStatusStyle } from '../utils/batchStatus';

export default function Riwayat() {
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [batches, setBatches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState(null);

  useEffect(() => {
    fetchBatches();
  }, []);

  const fetchBatches = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/batches?page=1&limit=20');
      const items = res.data?.data?.items || res.data?.items || [];
      setBatches(items);
    } catch (error) {
      console.error('Failed to fetch batches', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartMilling = async (batchId) => {
    try {
      await api.post(`/batches/${batchId}/milling/start`);
      fetchBatches();
    } catch (error) {
      if (error.response?.status === 409 && error.response.data?.error?.details?.batchAktif) {
        alert(`Batch ${error.response.data.error.details.batchAktif} masih dalam proses giling, selesaikan dulu sebelum memulai batch baru.`);
      } else {
        alert(error.friendlyMessage || 'Gagal memulai proses giling.');
      }
    }
  };

  const handleFinishMilling = async (batchId) => {
    try {
      await api.post(`/batches/${batchId}/milling/finish`);
      fetchBatches();
    } catch (error) {
      alert(error.friendlyMessage || 'Gagal menyelesaikan proses giling.');
    }
  };

  const handleCommit = async (batchId) => {
    try {
      await api.post(`/batches/${batchId}/commit`);
      fetchBatches();
    } catch (error) {
      alert(error.friendlyMessage || 'Gagal mengunci batch ke blockchain.');
    }
  };

  const renderBadge = (status, statusLabel) => {
    const style = getStatusStyle(status);
    return (
      <span className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-full ${style.bg} ${style.text} border ${style.border} uppercase tracking-widest shrink-0`}>
        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`}></span> {statusLabel || status}
      </span>
    );
  };

  const renderGrading = (batch) => {
    if (!batch.grading) return null;
    
    const grade = batch.grading.grade;
    let gradeBg = 'bg-gray-100';
    let gradeText = 'text-gray-600';
    let gradeBorder = 'border-gray-200';

    if (grade === 'PREMIUM') {
      gradeBg = 'bg-jp-primary/10';
      gradeText = 'text-jp-primary';
      gradeBorder = 'border-jp-primary/20';
    } else if (grade === 'MEDIUM') {
      gradeBg = 'bg-jp-action/10';
      gradeText = 'text-jp-action';
      gradeBorder = 'border-jp-action/20';
    } else if (grade === 'REJECT' || grade === 'REJECTED') {
      gradeBg = 'bg-red-50';
      gradeText = 'text-red-700';
      gradeBorder = 'border-red-200';
    }

    return (
      <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-gray-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Hasil Giling:</span>
          <span className={`px-2 py-1 text-[10px] font-bold rounded-md ${gradeBg} ${gradeText} border ${gradeBorder} uppercase tracking-widest`}>
            {grade}
          </span>
        </div>
        {batch.grading.reasons && batch.grading.reasons.length > 0 && (
          <ul className="text-xs text-gray-500 list-disc pl-4 space-y-1">
            {batch.grading.reasons.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        )}
        {batch.iotDataFlag === false && (
          <p className="text-xs text-gray-400 italic">
            *Data sensor tidak tersedia saat penggilingan.
          </p>
        )}
      </div>
    );
  };

  const renderActionButton = (batch, id) => {
    const isQrReady = ['on_chain', 'in_transit', 'delivered'].includes(batch.status);
    const aksi = batch.aksiTersedia || [];
    
    if (aksi.includes('milling')) {
      return (
        <button 
          onClick={() => handleStartMilling(id)} 
          className="bg-jp-primary text-white px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto hover:bg-opacity-90 min-h-[44px] transition-transform hover:-translate-y-0.5 shadow-sm"
        >
          Mulai Giling
        </button>
      );
    }

    if (batch.status === 'milling') {
      return (
        <button 
          onClick={() => handleFinishMilling(id)} 
          className="bg-jp-action text-white px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto hover:bg-opacity-90 min-h-[44px] transition-transform hover:-translate-y-0.5 shadow-sm"
        >
          Giling Selesai
        </button>
      );
    }

    if (aksi.includes('on_chain')) {
      return (
        <button 
          onClick={() => handleCommit(id)} 
          className="bg-jp-primary text-white px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto hover:bg-opacity-90 min-h-[44px] transition-transform hover:-translate-y-0.5 shadow-sm"
        >
          Kunci ke Blockchain
        </button>
      );
    }

    if (isQrReady) {
      return (
        <button 
          onClick={() => setSelectedBatch({ ...batch, displayId: id })} 
          className="bg-white border-2 border-jp-primary text-jp-primary px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto hover:bg-[#EAF0E8] min-h-[44px] transition-transform hover:-translate-y-0.5 shadow-sm"
        >
          Lihat QR
        </button>
      );
    } 
    
    return (
      <button 
        disabled 
        className="bg-gray-100/80 text-gray-400 px-6 py-2.5 rounded-xl font-bold text-sm w-full sm:w-auto cursor-not-allowed min-h-[44px]"
      >
        Belum bisa diproses
      </button>
    );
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
            </div>

            {/* List / Empty State */}
            {isLoading ? (
              <div className="flex justify-center p-14">
                <div className="w-8 h-8 border-4 border-jp-action border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : batches.length === 0 ? (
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
                {batches.map(batch => {
                  const id = batch.id || batch._id || batch.batchId;
                  
                  return (
                    <div key={id} className="group bg-white border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] rounded-[24px] p-6 sm:p-8 transition-all duration-300 hover:-translate-y-1">
                       
                       {/* Top Section: ID & Badge */}
                       <div className="flex justify-between items-start mb-6 gap-2">
                          <div className="min-w-0">
                             <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                               <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest shrink-0">ID Batch</p>
                               {batch.simulated && <SimulatedBadge />}
                             </div>
                             <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-jp-primary tracking-tighter truncate">{id}</p>
                          </div>
                          {renderBadge(batch.status, batch.statusLabel)}
                       </div>
  
                       {/* Stats Grid - "Inner Card" */}
                       <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-2 p-5 bg-[#FAFAFA] rounded-2xl border border-gray-50 group-hover:bg-[#F5F7F5] transition-colors duration-300">
                          <div className="col-span-2 sm:col-span-1">
                             <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-1.5">Varietas</p>
                             <p className="font-bold text-jp-primary text-base">{batch.riceVariety || batch.varietas || '-'}</p>
                          </div>
                          <div>
                             <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-1.5">Tanggal Panen</p>
                             <p className="font-bold text-gray-700 text-base">
                               {batch.harvestDate ? new Date(batch.harvestDate).toLocaleDateString('id-ID') : (batch.tanggalPanen || '-')}
                             </p>
                          </div>
                          <div>
                             <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-1.5">Berat</p>
                             <p className="font-bold text-gray-700 text-base">{batch.weightKg || batch.beratKg || 0} <span className="text-xs font-medium text-gray-400 ml-0.5">kg</span></p>
                          </div>
                       </div>
                       
                       {/* Grading Information */}
                       {renderGrading(batch)}
  
                       {/* Bottom Section: Error & Button */}
                       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-gray-50 pt-6 mt-6">
                          <div className="flex-1">
                             {batch.status === 'rejected' && (
                                <div className="text-xs font-bold text-[#8B3A2E] bg-[#F5E6E3]/50 inline-block px-4 py-2 rounded-xl border border-[#8B3A2E]/10">
                                  Info: {batch.rejectedReason || batch.alasan || 'Tidak ada keterangan tambahan.'}
                                </div>
                             )}
                          </div>
                          <div className="shrink-0 w-full sm:w-auto">
                             {renderActionButton(batch, id)}
                          </div>
                       </div>
  
                    </div>
                  );
                })}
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
            
            <h3 className="font-['Stack_Sans_Headline'] font-bold text-2xl text-jp-primary mb-2 text-center tracking-tight truncate w-full px-2">
              Batch <span className="font-mono tabular-nums text-lg">{selectedBatch.displayId}</span>
            </h3>
            
            <div className="text-sm text-gray-500 text-center mb-8 bg-gray-50 px-4 py-3 rounded-xl w-full border border-gray-100">
              <span className="font-bold text-jp-primary">{selectedBatch.riceVariety || selectedBatch.varietas || '-'}</span> • {selectedBatch.weightKg || selectedBatch.beratKg || 0} kg<br/>
              Dipanen: {selectedBatch.harvestDate ? new Date(selectedBatch.harvestDate).toLocaleDateString('id-ID') : (selectedBatch.tanggalPanen || '-')}
            </div>

            <div className="w-56 h-56 bg-white border border-gray-200 p-3 rounded-2xl mb-8 shadow-sm">
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=https://jejakpangan.id/verify/${selectedBatch.displayId}`} alt="QR Code" className="w-full h-full object-contain" />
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
