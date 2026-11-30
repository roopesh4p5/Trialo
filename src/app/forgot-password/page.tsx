'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { useToast } from '@/components/ui/ToastProvider';
import { FieldError, inputBorderStyle } from '@/components/ui/FieldError';
import { apiFetch, ApiError, extractFieldErrors } from '@/lib/api';
import { validateEmail } from '@/lib/validation';
import { CheckCircleIcon } from '@/components/ui/Icons';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateEmail(email);
    setEmailError(err);
    if (err) return;

    setSubmitting(true);
    try {
      await apiFetch<void>('/auth/forgot-password', {
        method: 'POST',
        skipAuthRefresh: true,
        body: JSON.stringify({ email: email.trim() }),
      });
      setSubmitted(true);
    } catch (err) {
      const apiFields = extractFieldErrors(err);
      if (apiFields.email) {
        setEmailError(apiFields.email);
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to send request. Please check your connection and try again.';
      toast.error(msg, 'Request Failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      sidebarTitle="Recover access to your Trialo account."
      sidebarDescription="Request a time-limited password reset link sent to your registered work email."
      policyCardTitle="Password Reset Policy"
      policyItems={[
        'Reset links are valid for 30 minutes and single use.',
        'For security, the response never discloses whether an email is registered.',
        'Completing a reset signs out all devices.',
      ]}
    >
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Forgot password</h2>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--text-2)' }}>
          Enter your email address and we will send a reset link if your account is active.
        </p>

        {submitted ? (
          <div className="mt-6 space-y-5">
            <div
              className="rounded-lg border px-4 py-3 text-xs flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--brand-soft)',
                borderColor: 'var(--brand-tint)',
                color: 'var(--text)',
              }}
            >
              <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Check your inbox</div>
                <p className="mt-1" style={{ color: 'var(--text-2)' }}>
                  If that address has an account, we have sent a reset link. The link expires in 30 minutes.
                </p>
              </div>
            </div>

            <Link
              href="/login"
              className="inline-block text-xs font-semibold hover:underline"
              style={{ color: 'var(--brand-primary)' }}
            >
              Back to Sign in
            </Link>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-semibold mb-1.5">
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? 'forgot-email-error' : undefined}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(validateEmail(e.target.value));
                }}
                onBlur={() => setEmailError(validateEmail(email))}
                placeholder="name@company.com"
                className="w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
                style={inputBorderStyle(Boolean(emailError))}
              />
              <FieldError id="forgot-email-error" message={emailError} />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Sending link...' : 'Send reset link'}
            </button>

            <div className="pt-2">
              <Link
                href="/login"
                className="text-xs font-semibold hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Back to Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthSplitLayout>
  );
}
