import React, { useState } from 'react';
import { UploadCloud, Menu, X, LogOut, MapPin, Cpu, ArrowRight, QrCode } from 'lucide-react';

export default function InputBatch() {
  // --- States ---
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [qrState, setQrState] = useState('waiting'); // 'waiting' | 'ready'
  const [photos, setPhotos] = useState([]);
  const [formData, setFormData] = useState({
    namaPetani: '',
    varietas: '',
    tanggalPanen: '',
    beratBatch: '',
    lokasiSawah: '',
    catatan: '',
    namaPenggilingan: '',
    nomorBatch: ''
  });

  // --- Handlers ---
  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleAmbilDataIoT = () => {
    const randomBerat = Math.floor(Math.random() * (300 - 100 + 1)) + 100;
    setFormData((prev) => ({ ...prev, beratBatch: randomBerat.toString() }));
  };

  const handleLacakGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setFormData((prev) => ({
            ...prev,
            lokasiSawah: `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`
          }));
        },
        () => {
          setFormData((prev) => ({ ...prev, lokasiSawah: 'Gagal mengambil lokasi GPS' }));
        }
      );
    } else {
      setFormData((prev) => ({ ...prev, lokasiSawah: 'Geolokasi tidak didukung browser' }));
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    const validFiles = files.filter(f => {
       const isImage = f.type === 'image/jpeg' || f.type === 'image/png';
       const isUnder5MB = f.size <= 5 * 1024 * 1024;
       return isImage && isUnder5MB;
    });

    if (validFiles.length + photos.length > 5) {
       alert('Maksimal 5 foto kemasan yang diizinkan.');
       return;
    }

    const newPhotos = validFiles.map(f => ({
       file: f,
       url: URL.createObjectURL(f)
    }));

    setPhotos(prev => [...prev, ...newPhotos]);
    e.target.value = null; // Reset input so same file can be re-selected if deleted
  };

  const removePhoto = (indexToRemove) => {
    setPhotos(photos.filter((_, i) => i !== indexToRemove));
  };

  const handleSubmit = () => {
    const payload = {
      ...formData,
      photos: photos.map(p => p.file.name) // Simpan nama file saja untuk mock log
    };
    console.log("Simpan Batch Payload:", payload);
    alert('Data form berhasil dikumpulkan. Silakan cek Console Log browser Anda.');
  };

  return (
    <div className="flex min-h-screen bg-white font-sans text-jp-primary">
      {/* Overlay Mobile */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        ></div>
      )}

      {/* Sidebar */}
      <aside className={`fixed md:sticky top-0 left-0 h-screen w-64 bg-[#FAFAFA] border-r border-gray-100 z-50 flex flex-col transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        <div className="p-6 pb-8 flex justify-between items-center">
          <h1 className="font-['Stack_Sans_Headline'] font-bold text-2xl text-jp-primary">JejakPangan</h1>
          <button className="md:hidden text-gray-500" onClick={() => setIsSidebarOpen(false)}>
            <X className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex-1 px-4 flex flex-col gap-2">
          <div className="bg-[#EAF0E8] text-jp-primary font-bold px-4 py-3 rounded-lg flex items-center cursor-pointer">
            Input Batch
          </div>
          <div className="text-gray-500 font-medium px-4 py-3 rounded-lg hover:bg-gray-100 cursor-pointer flex items-center transition-colors">
            Riwayat
          </div>
          <div className="text-gray-500 font-medium px-4 py-3 rounded-lg hover:bg-gray-100 cursor-pointer flex items-center transition-colors">
            Settings
          </div>
        </nav>

        <div className="p-4 mt-auto">
          <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100 shadow-sm">
            <img src="https://ui-avatars.com/api/?name=Sam&background=EAF0E8&color=243E1F" className="w-10 h-10 rounded-full" alt="Avatar" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm text-jp-primary truncate">Halo, Pak Sam</p>
              <p className="text-xs text-gray-500">Petani</p>
            </div>
            <button className="text-gray-400 hover:text-red-500 p-1 transition-colors">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 bg-white relative">
        {/* Mobile Header (Hamburger) */}
        <div className="md:hidden flex items-center p-4 border-b border-gray-100 bg-white sticky top-0 z-30">
          <button onClick={() => setIsSidebarOpen(true)} className="text-jp-primary p-2 -ml-2">
            <Menu className="w-6 h-6" />
          </button>
          <span className="ml-2 font-['Stack_Sans_Headline'] font-bold text-jp-primary text-xl">JejakPangan</span>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-auto p-5 sm:p-8 lg:p-12">
          <div className="max-w-6xl mx-auto w-full">
            
            {/* Breadcrumbs */}
            <div className="flex items-center text-sm mb-8 sm:mb-10 text-gray-400">
              <span>Beranda</span>
              <span className="mx-2">›</span>
              <span className="font-bold text-gray-700">Input Data Panen</span>
            </div>

            {/* Layout 2 Kolom (Desktop) / 1 Kolom (Mobile) */}
            <div className="flex flex-col xl:flex-row gap-8 lg:gap-12">
              
              {/* KOLOM KIRI (FORM) */}
              <div className="flex-1 w-full xl:max-w-3xl flex flex-col gap-6">
                
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Nama Petani / Operator</label>
                  <input type="text" name="namaPetani" value={formData.namaPetani} onChange={handleChange} placeholder="Masukkan nama" className="w-full min-h-[44px] px-4 rounded-lg border border-gray-200 focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors" />
                  <span className="text-[11px] text-gray-400 italic mt-0.5">*wajib diisi</span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Varietas Padi</label>
                  <input type="text" name="varietas" value={formData.varietas} onChange={handleChange} placeholder="Pilih varietas" className="w-full min-h-[44px] px-4 rounded-lg border border-gray-200 focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors" />
                </div>

                {/* Koreksi 1: Input Type Date */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Tanggal Panen</label>
                  <input type="date" name="tanggalPanen" value={formData.tanggalPanen} onChange={handleChange} className="w-full min-h-[44px] px-4 rounded-lg border border-gray-200 focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors text-gray-700" />
                </div>

                {/* Koreksi 3: Ambil Data IoT */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Berat Batch (kg)</label>
                  <div className="flex">
                    <input type="number" name="beratBatch" value={formData.beratBatch} onChange={handleChange} placeholder="contoh: 120" className="flex-1 min-w-0 min-h-[44px] px-4 border border-gray-200 border-r-0 rounded-l-lg focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors" />
                    <button type="button" onClick={handleAmbilDataIoT} className="bg-jp-action text-white px-4 min-h-[44px] rounded-r-lg font-bold flex items-center gap-2 text-sm hover:bg-opacity-90 transition-colors whitespace-nowrap shadow-sm">
                      <Cpu className="w-4 h-4" /> Ambil Data IoT
                    </button>
                  </div>
                </div>

                {/* Koreksi 4: Lacak GPS */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Lokasi Sawah</label>
                  <div className="flex">
                    <input type="text" name="lokasiSawah" value={formData.lokasiSawah} onChange={handleChange} placeholder="Koordinat GPS" className="flex-1 min-w-0 min-h-[44px] px-4 border border-gray-200 border-r-0 rounded-l-lg focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors" />
                    <button type="button" onClick={handleLacakGPS} className="bg-jp-action text-white px-4 min-h-[44px] rounded-r-lg font-bold flex items-center gap-2 text-sm hover:bg-opacity-90 transition-colors whitespace-nowrap shadow-sm">
                      <MapPin className="w-4 h-4" /> Lacak GPS
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Catatan Kondisi (Opsional)</label>
                  <textarea name="catatan" value={formData.catatan} onChange={handleChange} placeholder="Tuliskan kondisi panen atau kemasan..." rows="4" className="w-full p-4 rounded-lg border border-gray-200 focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors resize-y"></textarea>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-bold text-gray-800">Nama Penggilingan (Opsional)</label>
                    <input type="text" name="namaPenggilingan" value={formData.namaPenggilingan} onChange={handleChange} placeholder="Nama mitra" className="w-full min-h-[44px] px-4 rounded-lg border border-gray-200 focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-bold text-gray-800">Nomor Batch (Opsional)</label>
                    <input type="text" name="nomorBatch" value={formData.nomorBatch} onChange={handleChange} placeholder="ID Internal" className="w-full min-h-[44px] px-4 rounded-lg border border-gray-200 focus:outline-none focus:border-jp-action focus:ring-1 focus:ring-jp-action bg-white transition-colors" />
                  </div>
                </div>

                {/* Bottom Button Area */}
                <div className="flex justify-end mt-4 sm:mt-8 border-t border-gray-100 pt-6">
                  <button type="button" onClick={handleSubmit} className="w-full sm:w-auto bg-jp-primary text-white px-8 min-h-[44px] rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-opacity-90 transition-all shadow-md">
                    Simpan Batch <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </div>

              {/* KOLOM KANAN (UPLOAD & QR) */}
              <div className="w-full xl:w-[400px] shrink-0 flex flex-col gap-6 xl:-mt-2">
                
                {/* Koreksi 5: Upload Dropzone & Thumbnails */}
                <div className="border border-gray-100 shadow-sm rounded-2xl p-6 bg-white flex flex-col">
                   <label className="cursor-pointer flex flex-col items-center justify-center py-10 px-4 border-2 border-dashed border-gray-200 rounded-xl bg-[#FAFAFA] hover:bg-gray-50 transition-colors">
                       <div className="w-12 h-12 bg-white rounded-full shadow-sm border border-gray-100 flex items-center justify-center mb-4">
                           <UploadCloud className="text-jp-primary w-6 h-6" />
                       </div>
                       <h3 className="font-bold text-gray-800 text-base mb-1">Upload Foto Kemasan</h3>
                       <p className="text-sm text-gray-500 mb-1">Tarik & lepas foto di sini</p>
                       <p className="text-[11px] text-gray-400 font-medium">(Maks. 5 foto, JPG/PNG, Maks 5MB)</p>
                       <input type="file" multiple accept="image/jpeg, image/png" className="hidden" onChange={handleFileChange} />
                   </label>

                   {/* Thumbnails Grid */}
                   {photos.length > 0 && (
                       <div className="grid grid-cols-5 gap-2 mt-4">
                           {photos.map((p, i) => (
                               <div key={i} className="relative group aspect-square">
                                   <img src={p.url} alt="Preview" className="w-full h-full object-cover rounded-lg border border-gray-200" />
                                   <button 
                                      type="button" 
                                      onClick={() => removePhoto(i)} 
                                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 shadow-md opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                                   >
                                       <X className="w-3 h-3" />
                                   </button>
                               </div>
                           ))}
                       </div>
                   )}
                </div>

                {/* Koreksi 2: QR Code Preview Card */}
                <div className="border border-gray-100 shadow-sm rounded-2xl p-6 bg-white">
                   <div className="flex justify-between items-center mb-8">
                      <h3 className="font-bold text-xs tracking-widest text-gray-800 uppercase">QR Code Preview</h3>
                      {/* Tombol rahasia untuk toggle state demi keperluan demo */}
                      <button type="button" onClick={() => setQrState(s => s === 'waiting' ? 'ready' : 'waiting')} className="text-gray-300 hover:text-jp-primary transition-colors cursor-pointer" title="Klik untuk ubah state QR (Mock)">
                         <QrCode className="w-5 h-5" />
                      </button>
                   </div>

                   {qrState === 'waiting' ? (
                      <div className="flex flex-col items-center">
                         <div className="w-48 h-48 bg-[#F5F5F5] rounded-2xl flex flex-col items-center justify-center text-gray-300 mb-6">
                            <QrCode className="w-14 h-14 mb-3" />
                            <span className="text-xs font-bold tracking-widest uppercase">Pratinjau QR</span>
                         </div>
                         <p className="text-xs text-gray-400 text-center max-w-xs leading-relaxed">
                            QR Code akan otomatis terbuat setelah batch disimpan dan disinkronkan ke blockchain.
                         </p>
                      </div>
                   ) : (
                      <div className="flex flex-col items-center">
                         <div className="w-48 h-48 bg-white border border-gray-200 p-3 rounded-2xl mb-6 shadow-sm">
                            <img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=MockQR_JejakPangan" alt="QR Code Mock" className="w-full h-full object-contain" />
                         </div>
                         <div className="flex gap-3 w-full">
                            <button type="button" className="flex-1 border border-jp-primary text-jp-primary min-h-[40px] rounded-lg text-sm font-bold hover:bg-[#EAF0E8] transition-colors">
                              Cetak
                            </button>
                            <button type="button" className="flex-1 bg-jp-primary text-white min-h-[40px] rounded-lg text-sm font-bold hover:bg-opacity-90 transition-colors shadow-sm">
                              Unduh PNG
                            </button>
                         </div>
                      </div>
                   )}
                </div>

              </div>

            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
