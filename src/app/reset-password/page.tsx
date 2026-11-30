'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { useToast } from '@/components/ui/ToastProvider';
import { PasswordField } from '@/components/ui/PasswordField';
import { apiFetch, ApiError, extractFieldErrors } from '@/lib/api';
import { validateConfirmPassword, validateNewPassword } from '@/lib/validation';
import { PasswordPolicyChecklist } from '@/components/ui/PasswordPolicyChecklist';
import { AlertCircleIcon } from '@/components/ui/Icons';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const token = (searchParams.get('token') || '').trim();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string | null; confirm?: string | null }>({});

  const invalidTokenParam = !token || token.length > 200;

  function validateForm(): boolean {
    const pwErr = validateNewPassword(password);
    const confirmErr = validateConfirmPassword(password, confirmPassword);
    setFieldErrors({ password: pwErr, confirm: confirmErr });
    return !pwErr && !confirmErr;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (invalidTokenParam) return;
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      await apiFetch<void>('/auth/reset-password', {
        method: 'POST',
        skipAuthRefresh: true,
        body: JSON.stringify({ token, new_password: password }),
      });
      toast.success('Your password has been updated. Please sign in.', 'Password Reset');
      router.push('/login');
    } catch (err) {
      const apiFields = extractFieldErrors(err);
      if (apiFields.new_password) {
        setFieldErrors((prev) => ({ ...prev, password: apiFields.new_password }));
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to reset password. Please try again.';
      toast.error(msg, 'Reset Failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      sidebarTitle="Choose a new Trialo password."
      sidebarDescription="Set a new password for your account. Resetting signs out every active device."
      policyCardTitle="Password Requirements"
      policyItems={[
        '8 to 128 characters in length.',
        'Reset link works once and expires after 30 minutes.',
        'Ends all existing active sessions across devices.',
      ]}
    >
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Reset password</h2>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--text-2)' }}>
          Enter your new password below.
        </p>

        {invalidTokenParam ? (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              className="rounded-lg border px-4 py-3 text-xs flex items-start gap-2"
              style={{
                backgroundColor: 'var(--crit-bg)',
                borderColor: 'var(--crit-bd)',
                color: 'var(--crit-text)',
              }}
            >
              <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This password reset link is missing or invalid. Request a new reset link to continue.
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <Link
                href="/forgot-password"
                className="hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Request new reset link
              </Link>
              <Link href="/login" className="hover:underline" style={{ color: 'var(--text-2)' }}>
                Back to Sign in
              </Link>
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
            <PasswordField
              id="new-password"
              label="New password"
              autoComplete="new-password"
              value={password}
              onChange={(next) => {
                setPassword(next);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: validateNewPassword(next) }));
                }
                if (confirmPassword && fieldErrors.confirm) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    confirm: validateConfirmPassword(next, confirmPassword),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({ ...prev, password: validateNewPassword(password) }))
              }
              error={fieldErrors.password}
              placeholder="8 to 128 characters"
            >
              <PasswordPolicyChecklist password={password} />
            </PasswordField>

            <PasswordField
              id="confirm-new-password"
              label="Confirm new password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(val) => {
                setConfirmPassword(val);
                if (fieldErrors.confirm) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    confirm: validateConfirmPassword(password, val),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  confirm: validateConfirmPassword(password, confirmPassword),
                }))
              }
              error={fieldErrors.confirm}
              placeholder="Re-enter password"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Updating password...' : 'Save new password'}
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
