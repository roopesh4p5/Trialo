'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { FieldError, inputBorderStyle } from '@/components/ui/FieldError';
import { PasswordField } from '@/components/ui/PasswordField';
import { ApiError, extractFieldErrors } from '@/lib/api';
import { validateEmail, validatePasswordInput } from '@/lib/validation';

const REASON_MESSAGES: Record<string, { tone: 'info' | 'ok'; text: string }> = {
  idle: {
    tone: 'info',
    text: 'Your session ended after 30 minutes of inactivity. Please sign in again.',
  },
  signed_out: {
    tone: 'ok',
    text: 'You have been signed out safely.',
  },
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading, login } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string | null; password?: string | null }>({});

  const reason = searchParams.get('reason') || '';
  const reasonBanner = REASON_MESSAGES[reason];

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/dashboard');
    }
  }, [isLoading, user, router]);

  function validateForm(): boolean {
    const emailErr = validateEmail(email);
    const passwordErr = validatePasswordInput(password, 'your password');
    setFieldErrors({ email: emailErr, password: passwordErr });
    return !emailErr && !passwordErr;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      toast.success('Signed in successfully.', 'Welcome back');
      router.push('/dashboard');
    } catch (err) {
      const apiFields = extractFieldErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setFieldErrors((prev) => ({
          ...prev,
          email: apiFields.email || prev.email,
          password: apiFields.password || prev.password,
        }));
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to reach the Trialo server. Please check your connection and try again.';
      toast.error(msg, 'Sign-in Failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      sidebarTitle="Pre-submission regulatory gap analysis for your CRO."
      sidebarDescription="Prepare CDSCO Form CT-04 and FDA IND dossiers with structured document checklists, page-cited AI checks, and human reviewer sign-off."
      policyCardTitle="Authentication & Session Security"
      policyItems={[
        'Access tokens last 15 minutes and refresh automatically while active.',
        'Sessions end after 30 minutes without activity.',
        'Accounts are provisioned by your organisation Administrator.',
      ]}
    >
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Sign in to Trialo</h2>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--text-2)' }}>
          Enter your work email address and password.
        </p>

        {reasonBanner && (
          <div
            className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs font-medium"
            style={
              reasonBanner.tone === 'ok'
                ? {
                    backgroundColor: 'var(--ok-bg)',
                    borderColor: 'var(--ok-bd)',
                    color: 'var(--ok-text)',
                  }
                : {
                    backgroundColor: 'var(--min-bg)',
                    borderColor: 'var(--min-bd)',
                    color: 'var(--min-text)',
                  }
            }
          >
            {reasonBanner.text}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold mb-1.5">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: validateEmail(e.target.value) }));
                }
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, email: validateEmail(email) }))}
              placeholder="name@company.com"
              className="w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
              style={inputBorderStyle(Boolean(fieldErrors.email))}
            />
            <FieldError id="login-email-error" message={fieldErrors.email} />
          </div>

          <PasswordField
            id="password"
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(val) => {
              setPassword(val);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({
                  ...prev,
                  password: validatePasswordInput(val, 'your password'),
                }));
              }
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({
                ...prev,
                password: validatePasswordInput(password, 'your password'),
              }))
            }
            error={fieldErrors.password}
            placeholder="Enter your password"
            rightSlot={
              <Link
                href="/forgot-password"
                className="text-xs font-semibold hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Forgot password?
              </Link>
            }
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-xs" style={{ color: 'var(--text-muted)' }}>
          Need access to your organisation&apos;s workspace? Contact your Administrator.
        </p>
      </div>
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <LoginContent />
    </Suspense>
  );
}
