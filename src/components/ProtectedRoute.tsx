import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';
import { LoadingScreen } from './LoadingScreen';

interface ProtectedRouteProps {
  requiredRole: UserRole;
  children: React.ReactNode;
}

export function ProtectedRoute({ requiredRole, children }: ProtectedRouteProps) {
  const { authReady, user, role, studentProfile, adminFirestoreAuthorized } = useAuth();

  if (!authReady) {
    return <LoadingScreen label="Verifying credentials..." />;
  }

  if (requiredRole === 'admin') {
    if (!user || role !== 'admin' || !adminFirestoreAuthorized) {
      return <Navigate to="/admin/login" replace />;
    }
    return <>{children}</>;
  }

  if (role !== 'student' || !studentProfile || studentProfile.status === 'inactive') {
    return <Navigate to="/student/login" replace />;
  }

  return <>{children}</>;
}
