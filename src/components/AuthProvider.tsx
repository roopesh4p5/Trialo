'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  registerAuthFailureListener,
  setStoredTokens,
} from '@/lib/api';
import { useToast } from '@/components/ui/ToastProvider';
import type { AuthTokenResponse, User } from '@/types/api';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: (reason?: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handlingAuthFailureRef = useRef(false);

  const logout = useCallback(
    async (reason?: string) => {
      try {
        const { accessToken } = getStoredTokens();
        if (accessToken) {
          await apiFetch<void>('/auth/logout', { method: 'POST' });
        }
      } catch {
        // Clear local session regardless of server logout outcome
      } finally {
        clearStoredTokens();
        setUser(null);
        router.push(reason ? `/login?reason=${encodeURIComponent(reason)}` : '/login');
      }
    },
    [router]
  );

  const refreshUser = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await apiFetch<User>('/auth/me');
      setUser(me);
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    registerAuthFailureListener(({ code, message }) => {
      if (handlingAuthFailureRef.current) return;
      handlingAuthFailureRef.current = true;
      setUser(null);
      if (code === 'ACCOUNT_DISABLED' || code === 'SESSION_EXPIRED' || code === 'INVALID_REFRESH_TOKEN') {
        toast.error(message, 'Session Ended');
      }
      router.replace('/login');
    });
    return () => registerAuthFailureListener(null);
  }, [router, toast]);

  useEffect(() => {
    let active = true;
    async function bootstrapSession() {
      const { accessToken } = getStoredTokens();
      if (!accessToken) {
        if (active) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }
      try {
        const me = await apiFetch<User>('/auth/me');
        if (active) setUser(me);
      } catch {
        clearStoredTokens();
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }

    const resetIdleTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        void logout('idle');
      }, IDLE_TIMEOUT_MS);
    };

    resetIdleTimer();
    const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [user, logout]);

  async function login(email: string, password: string): Promise<User> {
    handlingAuthFailureRef.current = false;
    const tokens = await apiFetch<AuthTokenResponse>('/auth/login', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ email, password }),
    });
    setStoredTokens(tokens.access_token, tokens.refresh_token);

    try {
      const me = await apiFetch<User>('/auth/me');
      setUser(me);
      return me;
    } catch (err) {
      clearStoredTokens();
      setUser(null);
      throw err;
    }
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
