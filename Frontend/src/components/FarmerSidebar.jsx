import React from 'react';
import { useNavigate } from 'react-router-dom';
import { X, LogOut } from 'lucide-react';
import useAuthStore from '../store/useAuthStore';

export default function FarmerSidebar({ active, isSidebarOpen, setIsSidebarOpen }) {
  const navigate = useNavigate();
  const logout = useAuthStore(state => state.logout);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navItems = [
    { id: 'input', label: 'Input Batch', path: '/input' },
    { id: 'riwayat', label: 'Riwayat', path: '/riwayat' },
    { id: 'settings', label: 'Settings', path: '' }, // placeholder
  ];

  return (
    <>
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
          <button className="md:hidden text-gray-500 p-2 -mr-2" onClick={() => setIsSidebarOpen(false)}>
            <X className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex-1 px-4 flex flex-col gap-2">
          {navItems.map(item => {
            const isActive = active === item.id;
            return (
              <div 
                key={item.id}
                onClick={() => {
                   setIsSidebarOpen(false);
                   if(item.path) navigate(item.path);
                }}
                className={`px-4 py-3 min-h-[44px] rounded-lg flex items-center cursor-pointer transition-colors ${isActive ? 'bg-[#EAF0E8] text-jp-primary font-bold' : 'text-gray-500 font-medium hover:bg-gray-100'}`}
              >
                {item.label}
              </div>
            );
          })}
        </nav>

        <div className="p-4 mt-auto">
          <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100 shadow-sm">
            <img src="https://ui-avatars.com/api/?name=Sam&background=EAF0E8&color=243E1F" className="w-10 h-10 rounded-full" alt="Avatar" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm text-jp-primary truncate">Halo, Pak Sam</p>
              <p className="text-xs text-gray-500">Petani</p>
            </div>
            <button onClick={handleLogout} className="text-gray-400 hover:text-red-500 p-2 -mr-1 transition-colors">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
