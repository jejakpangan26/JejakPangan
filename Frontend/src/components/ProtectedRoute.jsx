import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import useAuthStore from '../store/useAuthStore';
import api from '../services/api';

export default function ProtectedRoute({ allowedRoles, children }) {
  const role = useAuthStore((state) => state.role);
  const token = useAuthStore((state) => state.token);
  const [isVerifying, setIsVerifying] = useState(true);

  useEffect(() => {
    let mounted = true;

    const verifyToken = async () => {
      if (!token) {
        if (mounted) setIsVerifying(false);
        return;
      }

      try {
        await api.get('/auth/me');
        if (mounted) setIsVerifying(false);
      } catch (error) {
        if (mounted) setIsVerifying(false);
      }
    };

    verifyToken();

    return () => {
      mounted = false;
    };
  }, [token]);

  if (isVerifying) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-jp-bg">
        <div className="w-8 h-8 border-4 border-jp-action border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!token || !role || !allowedRoles.includes(role)) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
