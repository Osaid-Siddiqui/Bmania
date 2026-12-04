import React, { createContext, useContext, useEffect, useState } from 'react';
import { dataService } from '../services/dataService';
import type { UserAccount, UserRole } from '../types/domain';

interface AuthContextValue {
  user: UserAccount | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<UserAccount | null>;
  logout: () => void;
  getRoleHome: (role?: UserRole) => string;
  canAccess: (moduleKey: string) => boolean;
}

const SESSION_KEY = 'bmania_crm_session';

const ROLE_MODULES: Record<UserRole, string[]> = {
  admin: [
    'dashboard',
    'orders',
    'pos',
    'kitchen',
    'customers',
    'products',
    'inventory',
    'suppliers',
    'sales',
    'accounts',
    'employees',
    'salaries',
    'marketing',
    'feedback',
    'notifications',
    'activity',
    'settings',
  ],
  manager: [
    'dashboard',
    'orders',
    'pos',
    'kitchen',
    'customers',
    'products',
    'inventory',
    'suppliers',
    'sales',
    'accounts',
    'employees',
    'marketing',
    'feedback',
    'notifications',
  ],
  cashier: ['pos', 'orders', 'customers', 'notifications'],
  kitchen: ['kitchen', 'notifications'],
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      await dataService.init();
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (raw && active) {
          const parsed = JSON.parse(raw) as UserAccount;
          setUser(parsed);
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = async (username: string, password: string): Promise<UserAccount | null> => {
    const account = await dataService.authenticate(username, password);
    if (account) {
      setUser(account);
      localStorage.setItem(SESSION_KEY, JSON.stringify(account));
    }
    return account;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(SESSION_KEY);
  };

  const getRoleHome = (role?: UserRole): string => {
    const target = role ?? user?.role ?? 'admin';
    switch (target) {
      case 'admin':
        return '/crm/admin';
      case 'manager':
        return '/crm/manager';
      case 'cashier':
        return '/crm/cashier';
      case 'kitchen':
        return '/crm/kitchen';
    }
  };

  const canAccess = (moduleKey: string): boolean => {
    if (!user) return false;
    return ROLE_MODULES[user.role]?.includes(moduleKey) ?? false;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, getRoleHome, canAccess }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
