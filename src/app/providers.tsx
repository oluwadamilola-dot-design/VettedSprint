import { createContext, useContext, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UserRole } from '../types/sprint';

const SESSION_STORAGE_KEY = 'vettedsprint_auth_session';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      refetchOnWindowFocus: false,
    },
  },
});

interface AuthSessionContextValue {
  isAuthenticated: boolean;
  role: UserRole;
  userName: string;
  loginAs: (role: UserRole, userName?: string) => void;
  logout: () => void;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

function readInitialSession(): {
  isAuthenticated: boolean;
  role: UserRole;
  userName: string;
} {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        isAuthenticated: boolean;
        role: UserRole;
        userName: string;
      }>;
      if (
        parsed.role === 'candidate' ||
        parsed.role === 'employer' ||
        parsed.role === 'admin'
      ) {
        return {
          isAuthenticated: Boolean(parsed.isAuthenticated),
          role: parsed.role,
          userName: parsed.userName || 'Demo User',
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  // Defaulted to authenticated 'candidate' so you can immediately preview screens during dev
  return {
    isAuthenticated: true,
    role: 'candidate',
    userName: 'Demo User',
  };
}

function writeSession(next: {
  isAuthenticated: boolean;
  role: UserRole;
  userName: string;
}) {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function AppProviders({ children }: { children: ReactNode }) {
  const initial = readInitialSession();
  const [isAuthenticated, setIsAuthenticated] = useState(
    initial.isAuthenticated,
  );
  const [role, setRole] = useState<UserRole>(initial.role);
  const [userName, setUserName] = useState(initial.userName);

  const loginAs = (nextRole: UserRole, nextName = 'Demo User') => {
    setRole(nextRole);
    setUserName(nextName);
    setIsAuthenticated(true);
    writeSession({
      isAuthenticated: true,
      role: nextRole,
      userName: nextName,
    });
  };

  const logout = () => {
    setIsAuthenticated(false);
    writeSession({
      isAuthenticated: false,
      role,
      userName,
    });
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionContext.Provider
        value={{ isAuthenticated, role, userName, loginAs, logout }}
      >
        {children}
      </AuthSessionContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuthSession() {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used inside AppProviders');
  }
  return ctx;
}