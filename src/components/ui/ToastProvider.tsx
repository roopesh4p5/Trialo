'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon, XIcon } from '@/components/ui/Icons';

export type ToastVariant = 'error' | 'success' | 'warning' | 'info';

export interface ToastInput {
  variant?: ToastVariant;
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'variant' | 'message'>> {
  id: string;
  title?: string;
}

interface ToastContextValue {
  notify: (input: ToastInput) => string;
  error: (message: string, title?: string) => string;
  success: (message: string, title?: string) => string;
  warning: (message: string, title?: string) => string;
  info: (message: string, title?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const DEFAULT_TITLES: Record<ToastVariant, string> = {
  error: 'Error',
  success: 'Success',
  warning: 'Warning',
  info: 'Notice',
};

const VARIANT_STYLES: Record<
  ToastVariant,
  { bg: string; border: string; accent: string; titleColor: string }
> = {
  error: {
    bg: 'var(--surface)',
    border: 'var(--crit-bd)',
    accent: 'var(--crit)',
    titleColor: 'var(--crit-text)',
  },
  success: {
    bg: 'var(--surface)',
    border: 'var(--ok-bd)',
    accent: 'var(--ok)',
    titleColor: 'var(--ok-text)',
  },
  warning: {
    bg: 'var(--surface)',
    border: 'var(--maj-bd)',
    accent: 'var(--maj)',
    titleColor: 'var(--maj-text)',
  },
  info: {
    bg: 'var(--surface)',
    border: 'var(--min-bd)',
    accent: 'var(--min)',
    titleColor: 'var(--min-text)',
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    ({ variant = 'info', title, message, durationMs = 5000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-4), { id, variant, title, message }]);

      if (durationMs > 0) {
        setTimeout(() => {
          dismiss(id);
        }, durationMs);
      }
      return id;
    },
    [dismiss]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      error: (message, title) => notify({ variant: 'error', title, message, durationMs: 6500 }),
      success: (message, title) => notify({ variant: 'success', title, message, durationMs: 4500 }),
      warning: (message, title) => notify({ variant: 'warning', title, message, durationMs: 5500 }),
      info: (message, title) => notify({ variant: 'info', title, message, durationMs: 4500 }),
      dismiss,
    }),
    [notify, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Top-Right Accessible Toast Viewport */}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          return (
            <div
              key={item.id}
              role={item.variant === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto rounded-lg border shadow-lg overflow-hidden flex items-stretch"
              style={{
                backgroundColor: style.bg,
                borderColor: style.border,
              }}
            >
              <div className="w-1 shrink-0" style={{ backgroundColor: style.accent }} />
              <div className="flex-1 px-3.5 py-3 flex items-start gap-2.5 min-w-0">
                <div className="shrink-0 mt-0.5" style={{ color: style.titleColor }}>
                  {item.variant === 'error' && <AlertCircleIcon className="w-4 h-4" />}
                  {item.variant === 'success' && <CheckCircleIcon className="w-4 h-4" />}
                  {(item.variant === 'warning' || item.variant === 'info') && (
                    <InfoIcon className="w-4 h-4" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs font-bold leading-tight"
                    style={{ color: style.titleColor }}
                  >
                    {item.title || DEFAULT_TITLES[item.variant]}
                  </div>
                  <p
                    className="text-xs mt-1 leading-relaxed break-words"
                    style={{ color: 'var(--text-2)' }}
                  >
                    {item.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="shrink-0 p-1 rounded hover:bg-slate-100 cursor-pointer transition-colors"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <XIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
