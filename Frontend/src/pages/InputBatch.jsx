import { useState } from 'react';
import { UploadCloud, Menu, X, MapPin, ArrowRight } from 'lucide-react';
import FarmerSidebar from '../components/FarmerSidebar';
import { useNavigate } from 'react-router-dom';
import api, { getFieldErrors } from '../services/api';

export default function InputBatch() {
  const navigate = useNavigate();

  // --- States ---
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [photos, setPhotos] = useState([]);
  
  const [formData, setFormData] = useState({
    farmerName: '',
    riceVariety: '',
    harvestDate: '',
    weightKg: '',
    locationLat: '',
    locationLng: '',
    notes: '',
    millName: '',
    partnerBatchNo: ''
  });

  const [formErrors, setFormErrors] = useState({});
  const [submitStatus, setSubmitStatus] = useState(''); // '' | 'saving' | 'uploading'
  const [toastMessage, setToastMessage] = useState('');

  // --- Handlers ---
  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setFormErrors(prev => ({ ...prev, [e.target.name]: '' }));
  };

  const handleLacakGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setFormData((prev) => ({
            ...prev,
            locationLat: position.coords.latitude,
            locationLng: position.coords.longitude
          }));
          setFormErrors(prev => ({ ...prev, locationLat: '', locationLng: '' }));
        },
        () => {
          alert('Gagal mengambil lokasi GPS. Pastikan izin lokasi diaktifkan.');
        }
      );
    } else {
      alert('Geolokasi tidak didukung browser ini.');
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

  const handleSubmit = async () => {
    setFormErrors({});
    
    // Parse weightKg to float
    const weightParsed = parseFloat(formData.weightKg);
    
    const payload = {
      ...formData,
      weightKg: isNaN(weightParsed) ? formData.weightKg : weightParsed,
      locationLat: formData.locationLat !== '' ? parseFloat(formData.locationLat) : undefined,
      locationLng: formData.locationLng !== '' ? parseFloat(formData.locationLng) : undefined
    };

    setSubmitStatus('saving');

    try {
      // 1. POST /batches
      const batchRes = await api.post('/batches', payload);
      const batchData = batchRes.data?.data || batchRes.data;
      const batchId = batchData?.id || batchData?._id;

      // 2. Upload photos if any
      if (photos.length > 0 && batchId) {
        setSubmitStatus('uploading');
        
        const photoFormData = new FormData();
        photos.forEach(p => {
          photoFormData.append('photos', p.file);
        });

        await api.post(`/batches/${batchId}/photos`, photoFormData);
      }

      setToastMessage('Batch berhasil dibuat');
      setTimeout(() => {
         navigate('/riwayat');
      }, 1500);

    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      if (Object.keys(fieldErrors).length > 0) {
        setFormErrors(fieldErrors);
      } else {
        alert(error.friendlyMessage || 'Terjadi kesalahan saat menyimpan batch.');
      }
      setSubmitStatus('');
    }
  };

  return (
    <div className="flex min-h-screen bg-white font-sans text-jp-primary">
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg font-bold">
          {toastMessage}
        </div>
      )}

      <FarmerSidebar 
        active="input" 
        isSidebarOpen={isSidebarOpen} 
        setIsSidebarOpen={setIsSidebarOpen} 
      />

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
                  <input type="text" name="farmerName" maxLength={255} value={formData.farmerName} onChange={handleChange} placeholder="Masukkan nama" className={`w-full min-h-[44px] px-4 rounded-lg border ${formErrors.farmerName ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors`} />
                  {formErrors.farmerName ? (
                    <p className="text-red-500 text-xs mt-0.5">{formErrors.farmerName}</p>
                  ) : (
                    <span className="text-[11px] text-gray-400 italic mt-0.5">*wajib diisi</span>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Varietas Padi</label>
                  <select name="riceVariety" value={formData.riceVariety} onChange={handleChange} className={`w-full min-h-[44px] px-4 rounded-lg border ${formErrors.riceVariety ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors ${!formData.riceVariety ? 'text-gray-400' : 'text-gray-700'}`}>
                    <option value="" disabled>Pilih varietas</option>
                    <option value="IR64">IR64</option>
                    <option value="Ciherang">Ciherang</option>
                    <option value="Pandan Wangi">Pandan Wangi</option>
                    <option value="Rojolele">Rojolele</option>
                    <option value="Mentik Wangi">Mentik Wangi</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                  {formErrors.riceVariety && <p className="text-red-500 text-xs mt-0.5">{formErrors.riceVariety}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Tanggal Panen</label>
                  <input type="date" name="harvestDate" value={formData.harvestDate} onChange={handleChange} className={`w-full min-h-[44px] px-4 rounded-lg border ${formErrors.harvestDate ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors text-gray-700`} />
                  {formErrors.harvestDate && <p className="text-red-500 text-xs mt-0.5">{formErrors.harvestDate}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Berat Batch (kg)</label>
                  <input type="number" step="any" name="weightKg" value={formData.weightKg} onChange={handleChange} placeholder="contoh: 120" className={`w-full min-h-[44px] px-4 rounded-lg border ${formErrors.weightKg ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors`} />
                  {formErrors.weightKg && <p className="text-red-500 text-xs mt-0.5">{formErrors.weightKg}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Lokasi Sawah</label>
                  <div className="flex">
                    <input type="text" value={formData.locationLat !== '' && formData.locationLng !== '' ? `${formData.locationLat}, ${formData.locationLng}` : ''} readOnly placeholder="Koordinat GPS (Otomatis dari tombol Lacak)" className={`flex-1 min-w-0 min-h-[44px] px-4 border ${formErrors.locationLat || formErrors.locationLng ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-gray-50'} border-r-0 rounded-l-lg focus:outline-none text-gray-600`} />
                    <button type="button" onClick={handleLacakGPS} className="bg-jp-action text-white px-4 min-h-[44px] rounded-r-lg font-bold flex items-center gap-2 text-sm hover:bg-opacity-90 transition-colors whitespace-nowrap shadow-sm">
                      <MapPin className="w-4 h-4" /> Lacak GPS
                    </button>
                  </div>
                  {(formErrors.locationLat || formErrors.locationLng) && <p className="text-red-500 text-xs mt-0.5">{formErrors.locationLat || formErrors.locationLng}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-bold text-gray-800">Catatan Kondisi (Opsional)</label>
                  <textarea name="notes" maxLength={500} value={formData.notes} onChange={handleChange} placeholder="Tuliskan kondisi panen atau kemasan..." rows="4" className={`w-full p-4 rounded-lg border ${formErrors.notes ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors resize-y`}></textarea>
                  <div className="flex justify-between mt-0.5">
                    {formErrors.notes ? (
                      <p className="text-red-500 text-xs">{formErrors.notes}</p>
                    ) : (
                      <span></span>
                    )}
                    <span className="text-xs text-gray-400">{formData.notes.length}/500</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-bold text-gray-800">Nama Penggilingan (Opsional)</label>
                    <input type="text" name="millName" value={formData.millName} onChange={handleChange} placeholder="Nama mitra" className={`w-full min-h-[44px] px-4 rounded-lg border ${formErrors.millName ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors`} />
                    {formErrors.millName && <p className="text-red-500 text-xs mt-0.5">{formErrors.millName}</p>}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-bold text-gray-800">Nomor Batch (Opsional)</label>
                    <input type="text" name="partnerBatchNo" value={formData.partnerBatchNo} onChange={handleChange} placeholder="ID Internal" className={`w-full min-h-[44px] px-4 rounded-lg border ${formErrors.partnerBatchNo ? 'border-red-500 bg-red-50/20' : 'border-gray-200 bg-white focus:border-jp-action focus:ring-jp-action'} focus:outline-none focus:ring-1 transition-colors`} />
                    {formErrors.partnerBatchNo && <p className="text-red-500 text-xs mt-0.5">{formErrors.partnerBatchNo}</p>}
                  </div>
                </div>

                {/* Bottom Button Area */}
                <div className="flex justify-end mt-4 sm:mt-8 border-t border-gray-100 pt-6">
                  <button type="button" onClick={handleSubmit} disabled={submitStatus !== ''} className="w-full sm:w-auto bg-jp-primary text-white px-8 min-h-[44px] rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-opacity-90 transition-all shadow-md disabled:opacity-70 disabled:cursor-not-allowed">
                    {submitStatus === 'saving' ? 'Menyimpan data...' : submitStatus === 'uploading' ? 'Mengunggah foto...' : (
                      <>Simpan Batch <ArrowRight className="w-4 h-4" /></>
                    )}
                  </button>
                </div>

              </div>

              {/* KOLOM KANAN (UPLOAD & TAHAP SELANJUTNYA) */}
              <div className="w-full xl:w-[400px] shrink-0 flex flex-col gap-6 xl:-mt-2">
                
                {/* Upload Dropzone & Thumbnails */}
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

                {/* Tahap Selanjutnya Info */}
                <div className="border border-gray-100 shadow-sm rounded-2xl p-6 bg-white">
                   <div className="flex justify-between items-center mb-6">
                      <h3 className="font-bold text-xs tracking-widest text-gray-800 uppercase">Tahap Selanjutnya</h3>
                   </div>
                   <ol className="text-sm text-gray-600 list-decimal pl-4 space-y-3 font-medium">
                     <li>Upload Foto</li>
                     <li>Mulai Giling</li>
                     <li>Giling Selesai</li>
                     <li>Kunci ke Blockchain</li>
                     <li>QR Siap</li>
                   </ol>
                </div>

              </div>

            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
