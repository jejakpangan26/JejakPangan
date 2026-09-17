import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/useAuthStore';
import { default as logo } from '../assets/logo.png';
import api, { getFieldErrors } from '../services/api';

export default function Login() {
  const navigate = useNavigate();
  const setCredentials = useAuthStore((state) => state.setCredentials);

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState(Array(6).fill(''));
  
  const [phoneError, setPhoneError] = useState('');
  const [pinError, setPinError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const inputRefs = useRef([]);

  const handlePhoneChange = (e) => {
    // Only allow numbers
    const val = e.target.value.replace(/\D/g, '');
    setPhone(val);
    if (val) setPhoneError('');
    setGeneralError('');
  };

  const handlePinChange = (index, value) => {
    // Only allow numeric input
    if (!/^\d*$/.test(value)) return;
    
    // For normal typing (1 char max due to maxLength)
    const newPin = [...pin];
    newPin[index] = value;
    setPin(newPin);
    
    if (value !== '') {
      setPinError('');
    }
    setGeneralError('');

    // Auto focus next input
    if (value !== '' && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handleKeyDown = (index, e) => {
    // Auto backspace to previous input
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
      
      setCredentials(data.user, data.token);

      // Routing sesuai role
      if (data.user.role === 'farmer') {
        navigate('/input');
      } else if (data.user.role === 'distributor') {
        navigate('/verify/BCH-DEMO');
      } else {
        navigate('/dashboard');
      }
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      
      if (Object.keys(fieldErrors).length > 0) {
        if (fieldErrors.phone) setPhoneError(fieldErrors.phone);
        if (fieldErrors.pin) setPinError(fieldErrors.pin);
      } else {
        setGeneralError('Data login tidak valid');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-jp-bg flex flex-col items-center justify-center p-4">
      {/* Mobile-first card (terpusat, width penuh sampai max-w-sm) */}
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 px-6 py-8 sm:px-8 sm:py-10">
        
        <div className="flex justify-center mb-6">
          <img src={logo} alt="JejakPangan" className="h-12 object-contain" />
        </div>
        
        <h1 className="font-['Stack_Sans_Headline'] font-bold text-2xl text-center text-jp-primary mb-8">
          Masuk ke JejakPangan
        </h1>

        {generalError && (
          <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm text-center">
            {generalError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* NOMOR HP */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="phone" className="text-sm font-medium text-jp-primary">
              Nomor HP
            </label>
            <input 
              id="phone"
              type="tel"
              value={phone}
              onChange={handlePhoneChange}
              placeholder="08xxxxxxxxxx"
              className={`w-full min-h-[44px] px-4 rounded-lg border focus:outline-none transition-colors bg-gray-50/50 text-jp-primary
                ${phoneError ? 'border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500 bg-red-50/20' 
                : 'border-gray-200 focus:border-jp-action focus:ring-1 focus:ring-jp-action'}`}
            />
            {phoneError && <p className="text-red-500 text-xs mt-0.5 ml-1">{phoneError}</p>}
          </div>

          {/* PIN */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-jp-primary">
              PIN 6 Digit
            </label>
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
                  className={`w-full aspect-square min-h-[44px] text-center text-lg font-bold rounded-lg border focus:outline-none transition-colors bg-gray-50/50 text-jp-primary
                    ${pinError ? 'border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500 bg-red-50/20' 
                    : 'border-gray-200 focus:border-jp-action focus:ring-1 focus:ring-jp-action'}`}
                />
              ))}
            </div>
            {pinError && <p className="text-red-500 text-xs mt-0.5 ml-1">{pinError}</p>}
          </div>

          <button 
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[44px] mt-4 bg-jp-action text-white font-medium rounded-lg hover:bg-opacity-90 active:scale-[0.98] transition-all shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Masuk...' : 'Masuk'}
          </button>
        </form>

      </div>
    </div>
  );
}
