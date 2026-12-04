import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { api } from '../api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  selectedHospitalId: number | null;
  setSelectedHospitalId: (id: number | null) => void;
  login: (u: string, p: string) => Promise<void>;
  demoLogin: (key: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('medistockiq_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | null>(null);

  useEffect(() => {
    async function loadUser() {
      const savedToken = localStorage.getItem('medistockiq_token');
      if (savedToken) {
        try {
          const profile = await api.getMe();
          setUser(profile);
          if (profile.role === 'hospital_staff' && profile.organization_id) {
            setSelectedHospitalId(profile.organization_id);
          }
        } catch {
          // invalid token
          localStorage.removeItem('medistockiq_token');
          setToken(null);
          setUser(null);
        }
      }
      setIsLoading(false);
    }
    loadUser();
  }, []);

  const login = async (u: string, p: string) => {
    const res = await api.login(u, p);
    localStorage.setItem('medistockiq_token', res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    if (res.user.role === 'hospital_staff' && res.user.organization_id) {
      setSelectedHospitalId(res.user.organization_id);
    } else {
      setSelectedHospitalId(null);
    }
  };

  const demoLogin = async (key: string) => {
    const res = await api.demoLogin(key);
    localStorage.setItem('medistockiq_token', res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    if (res.user.role === 'hospital_staff' && res.user.organization_id) {
      setSelectedHospitalId(res.user.organization_id);
    } else {
      setSelectedHospitalId(null);
    }
  };

  const logout = () => {
    localStorage.removeItem('medistockiq_token');
    setToken(null);
    setUser(null);
    setSelectedHospitalId(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        selectedHospitalId,
        setSelectedHospitalId,
        login,
        demoLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
