import { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useAuthStore from '../store/useAuthStore';
import { default as logo } from '../assets/logo.png';
import api, { getFieldErrors } from '../services/api';
import { getLoginDestination } from '../utils/roles';

// Ditulis ulang untuk dua jalur login (user-flow.md bagian 3.1.B dan L02):
// - Nomor HP + PIN: aktif penuh, dipakai mill_operator, distributor, admin.
// - Wallet (Reown AppKit -> SIWE): dibangun sebagai tab, tapi nonaktif
//   dengan pesan "menunggu konfigurasi" karena Project ID Reown belum
//   dibuat (keputusan.md bagian 12). Belum memanggil
//   POST /auth/wallet/challenge atau /verify sama sekali -- tidak ada
//   alamat wallet sungguhan untuk dikirim tanpa Reown AppKit terpasang.
export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next') || '';
  const setCredentials = useAuthStore((state) => state.setCredentials);

  // GET /auth/methods menentukan tab mana yang ditampilkan (L02: "hanya
  // menampilkan metode yang aktif"). null = masih memuat.
  const [methods, setMethods] = useState(null);
  const [activeTab, setActiveTab] = useState('phone_pin');

  useEffect(() => {
    let mounted = true;
    api
      .get('/auth/methods')
      .then((response) => {
        if (!mounted) return;
        const list = response.data?.data?.methods ?? [];
        setMethods(list);
        if (!list.includes('phone_pin') && list.includes('wallet')) {
          setActiveTab('wallet');
        }
      })
      .catch(() => {
        // Galat jaringan: tampilkan kedua tab sebagai cadangan, daripada
        // mengunci user dari satu-satunya jalur yang bekerja.
        if (mounted) setMethods(['phone_pin', 'wallet']);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const showPhoneTab = methods === null || methods.includes('phone_pin');
  const showWalletTab = methods === null || methods.includes('wallet');

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState(Array(6).fill(''));

  const [phoneError, setPhoneError] = useState('');
  const [pinError, setPinError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [inactiveRoleMessage, setInactiveRoleMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const inputRefs = useRef([]);

  const handlePhoneChange = (e) => {
    const val = e.target.value.replace(/\D/g, '');
    setPhone(val);
    if (val) setPhoneError('');
    setGeneralError('');
  };

  const handlePinChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;

    const newPin = [...pin];
    newPin[index] = value;
    setPin(newPin);

    if (value !== '') {
      setPinError('');
    }
    setGeneralError('');

    if (value !== '' && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && pin[index] === '' && index > 0) {
      inputRefs.current[index - 1].focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('Text').replace(/\D/g, '').slice(0, 6);
    if (!pastedData) return;

    const newPin = [...pin];
    for (let i = 0; i < pastedData.length; i++) {
      newPin[i] = pastedData[i];
    }
    setPin(newPin);
    setPinError('');
    setGeneralError('');

    const nextFocus = Math.min(pastedData.length, 5);
    inputRefs.current[nextFocus].focus();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    let hasError = false;

    setGeneralError('');
    setPhoneError('');
    setPinError('');
    setInactiveRoleMessage('');

    if (!phone) {
      setPhoneError('Nomor HP tidak boleh kosong');
      hasError = true;
    }

    const pinString = pin.join('');
    if (pinString.length < 6) {
      setPinError('PIN harus terisi 6 digit');
      hasError = true;
    }

    if (hasError) return;

    setIsLoading(true);
    try {
      const response = await api.post('/auth/login', { phone, pin: pinString });
      const data = response.data.data || response.data;

      // Role `farmer` tidak punya tujuan (user-flow.md bagian 1: "Tampilkan
      // pesan bahwa akun ini tidak dipakai lagi"). Tidak seharusnya terjadi
      // karena akun farmer dinonaktifkan saat migrasi, tapi ditangani
      // eksplisit sesuai dokumen, bukan diasumsikan tidak akan pernah muncul.
      if (data.user.role === 'farmer') {
        setInactiveRoleMessage('Akun ini tidak dipakai lagi di JejakPangan.');
        setIsLoading(false);
        return;
      }

      setCredentials(data.user, data.token);
      navigate(getLoginDestination(data.user.role, next));
    } catch (error) {
      const fieldErrors = getFieldErrors(error);

      if (Object.keys(fieldErrors).length > 0) {
        if (fieldErrors.phone) setPhoneError(fieldErrors.phone);
        if (fieldErrors.pin) setPinError(fieldErrors.pin);
      } else {
        setGeneralError(error.friendlyMessage || 'Data login tidak valid');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-jp-krem flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm bg-jp-krem rounded-2xl shadow-sm border border-jp-hijau-garis px-6 py-8 sm:px-8 sm:py-10">
        <div className="flex justify-center mb-6">
          <img src={logo} alt="JejakPangan" className="h-12 object-contain" />
        </div>

        <h1 className="font-['Stack_Sans_Headline'] font-bold text-2xl text-center text-jp-hijau-tua mb-6">
          Masuk ke JejakPangan
        </h1>

        {showPhoneTab && showWalletTab && (
          <div className="flex mb-6 rounded-lg border border-jp-hijau-garis overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveTab('phone_pin')}
              className={`flex-1 min-h-[44px] text-sm font-medium transition-colors ${
                activeTab === 'phone_pin'
                  ? 'bg-jp-hijau-tua text-jp-krem'
                  : 'bg-jp-krem text-jp-hijau-tua'
              }`}
            >
              Nomor HP
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wallet')}
              className={`flex-1 min-h-[44px] text-sm font-medium transition-colors ${
                activeTab === 'wallet'
                  ? 'bg-jp-hijau-tua text-jp-krem'
                  : 'bg-jp-krem text-jp-hijau-tua'
              }`}
            >
              Wallet (Admin Pabrik)
            </button>
          </div>
        )}

        {inactiveRoleMessage && (
          <div className="mb-6 p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm text-center">
            {inactiveRoleMessage}
          </div>
        )}

        {activeTab === 'phone_pin' && showPhoneTab && (
          <>
            {generalError && (
              <div className="mb-6 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm text-center">
                {generalError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="phone" className="text-sm font-medium text-jp-hijau-tua">
                  Nomor HP
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={handlePhoneChange}
                  placeholder="08xxxxxxxxxx"
                  className={`w-full min-h-[44px] px-4 rounded-lg border focus:outline-none transition-colors bg-jp-krem text-jp-hijau-tua
                    ${phoneError
                      ? 'border-jp-merah-tanah focus:border-jp-merah-tanah focus:ring-1 focus:ring-jp-merah-tanah'
                      : 'border-jp-hijau-garis focus:border-jp-amber focus:ring-1 focus:ring-jp-amber'}`}
                />
                {phoneError && <p className="text-jp-merah-tanah text-xs mt-0.5 ml-1">{phoneError}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-jp-hijau-tua">PIN 6 Digit</label>
                <div className="flex gap-2 justify-between" onPaste={handlePaste}>
                  {pin.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => (inputRefs.current[index] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handlePinChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      className={`w-full aspect-square min-h-[44px] text-center text-lg font-bold rounded-lg border focus:outline-none transition-colors bg-jp-krem text-jp-hijau-tua
                        ${pinError
                          ? 'border-jp-merah-tanah focus:border-jp-merah-tanah focus:ring-1 focus:ring-jp-merah-tanah'
                          : 'border-jp-hijau-garis focus:border-jp-amber focus:ring-1 focus:ring-jp-amber'}`}
                    />
                  ))}
                </div>
                {pinError && <p className="text-jp-merah-tanah text-xs mt-0.5 ml-1">{pinError}</p>}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[44px] mt-4 bg-jp-hijau-tua text-jp-krem font-medium rounded-lg hover:opacity-90 active:scale-[0.98] transition-all shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Masuk...' : 'Masuk'}
              </button>
            </form>
          </>
        )}

        {activeTab === 'wallet' && showWalletTab && (
          <div className="flex flex-col gap-4">
            <div className="p-4 bg-jp-hijau-muda border border-jp-hijau-garis rounded-lg text-jp-hijau-tua text-sm">
              Login wallet menunggu konfigurasi Project ID Reown. Sampai project
              ini dibuat, Admin Pabrik masuk lewat tab &quot;Nomor HP&quot;.
            </div>
            <button
              type="button"
              disabled
              className="w-full min-h-[44px] bg-jp-hijau-muda text-jp-hijau-nonaktif font-medium rounded-lg cursor-not-allowed"
            >
              Hubungkan Wallet
            </button>
            <details className="text-sm text-jp-hijau-sekunder">
              <summary className="cursor-pointer text-jp-hijau-tua font-medium">
                Belum punya wallet?
              </summary>
              <p className="mt-2">
                Pasang aplikasi MetaMask di HP, buat atau impor wallet, lalu
                berikan alamatnya ke Admin Sistem supaya didaftarkan sebagai
                akun Admin Pabrik. Cara menghubungkan wallet ditangani otomatis
                oleh Reown AppKit begitu fitur ini aktif.
              </p>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
