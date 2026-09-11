import { Routes, Route } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import InputBatch from './pages/InputBatch';
import Verify from './pages/Verify';
import Dashboard from './pages/Dashboard';
import Riwayat from './pages/Riwayat';
import Overview from './pages/dashboard/Overview';
import ManajemenBatch from './pages/dashboard/ManajemenBatch';
import MonitoringIot from './pages/dashboard/MonitoringIot';
import Pengguna from './pages/dashboard/Pengguna';
import Settings from './pages/dashboard/Settings';
import ProtectedRoute from './components/ProtectedRoute';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route 
        path="/input" 
        element={
          <ProtectedRoute allowedRoles={['farmer']}>
            <InputBatch />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/riwayat" 
        element={
          <ProtectedRoute allowedRoles={['farmer']}>
            <Riwayat />
          </ProtectedRoute>
        } 
      />
      <Route path="/verify/:batchId" element={<Verify />} />
      
      <Route 
        path="/dashboard" 
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <Dashboard />
          </ProtectedRoute>
        }
      >
        <Route index element={<Overview />} />
        <Route path="batches" element={<ManajemenBatch />} />
        <Route path="iot" element={<MonitoringIot />} />
        <Route path="users" element={<Pengguna />} />
        <Route path="settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}

export default App;
