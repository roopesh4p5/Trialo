'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { PasswordField } from '@/components/ui/PasswordField';
import { apiFetch, ApiError, extractFieldErrors } from '@/lib/api';
import {
  validateConfirmPassword,
  validateNewPassword,
  validatePasswordInput,
} from '@/lib/validation';
import { PasswordPolicyChecklist } from '@/components/ui/PasswordPolicyChecklist';
import { ROLE_LABELS } from '@/types/api';

export default function SettingsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    current?: string | null;
    newPw?: string | null;
    confirm?: string | null;
  }>({});

  function validatePasswordForm(): boolean {
    const currentErr = validatePasswordInput(currentPassword, 'your current password');
    const newPwErr = validateNewPassword(newPassword, currentPassword);
    const confirmErr = validateConfirmPassword(newPassword, confirmPassword);
    setFieldErrors({ current: currentErr, newPw: newPwErr, confirm: confirmErr });
    return !currentErr && !newPwErr && !confirmErr;
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!validatePasswordForm()) return;

    setPwSubmitting(true);
    try {
      await apiFetch<void>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      toast.success(
        'Password updated. This session stays signed in and all other devices have been signed out.',
        'Password Updated'
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
    } catch (err) {
      const apiFields = extractFieldErrors(err);
      if (apiFields.current_password || apiFields.new_password) {
        setFieldErrors((prev) => ({
          ...prev,
          current: apiFields.current_password || prev.current,
          newPw: apiFields.new_password || prev.newPw,
        }));
      }
      const msg = err instanceof ApiError ? err.message : 'Unable to change password.';
      toast.error(msg, 'Update Failed');
    } finally {
      setPwSubmitting(false);
    }
  }

  return (
    <AppShell title="Profile & Security Settings">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Change Password */}
        <section
          className="rounded-lg border p-5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-bold">Change Password</h2>
          <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
            Enter your current password to set a new one. Your current session stays signed in while every other device is signed out.
          </p>

          <form noValidate onSubmit={handleChangePassword} className="mt-4 space-y-3.5">
            <PasswordField
              id="settings-current-pw"
              label="Current password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(val) => {
                setCurrentPassword(val);
                setFieldErrors((prev) => ({
                  ...prev,
                  current: prev.current
                    ? validatePasswordInput(val, 'your current password')
                    : prev.current,
                  newPw:
                    newPassword && (prev.newPw || (val && val === newPassword))
                      ? validateNewPassword(newPassword, val)
                      : prev.newPw,
                }));
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  current: validatePasswordInput(currentPassword, 'your current password'),
                }))
              }
              error={fieldErrors.current}
            />

            <PasswordField
              id="settings-new-pw"
              label="New password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(next) => {
                setNewPassword(next);
                setFieldErrors((prev) => ({
                  ...prev,
                  newPw:
                    prev.newPw || (currentPassword && next === currentPassword)
                      ? validateNewPassword(next, currentPassword)
                      : prev.newPw,
                  confirm:
                    confirmPassword && prev.confirm
                      ? validateConfirmPassword(next, confirmPassword)
                      : prev.confirm,
                }));
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  newPw: validateNewPassword(newPassword, currentPassword),
                }))
              }
              error={fieldErrors.newPw}
            >
              <PasswordPolicyChecklist
                password={newPassword}
                currentPassword={currentPassword}
              />
            </PasswordField>

            <PasswordField
              id="settings-confirm-pw"
              label="Confirm new password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(val) => {
                setConfirmPassword(val);
                if (fieldErrors.confirm) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    confirm: validateConfirmPassword(newPassword, val),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  confirm: validateConfirmPassword(newPassword, confirmPassword),
                }))
              }
              error={fieldErrors.confirm}
            />

            <button
              type="submit"
              disabled={pwSubmitting}
              className="rounded-md px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {pwSubmitting ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </section>

        {/* Signed-in Account Profile (from GET /auth/me) */}
        <section
          className="rounded-lg border p-5 self-start"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-bold">Signed-in Profile</h2>
          <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
            Account details returned by the authentication service.
          </p>

          <dl className="mt-4 divide-y text-xs" style={{ borderColor: 'var(--border)' }}>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt style={{ color: 'var(--text-muted)' }}>Full name</dt>
              <dd className="font-semibold">{user?.full_name}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt style={{ color: 'var(--text-muted)' }}>Email address</dt>
              <dd className="font-medium">{user?.email}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt style={{ color: 'var(--text-muted)' }}>Role</dt>
              <dd>
                <span
                  className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold border"
                  style={{
                    backgroundColor: 'var(--brand-soft)',
                    color: 'var(--brand-primary)',
                    borderColor: 'var(--brand-tint)',
                  }}
                >
                  {user ? ROLE_LABELS[user.role] : ''}
                </span>
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt style={{ color: 'var(--text-muted)' }}>User ID</dt>
              <dd className="font-mono text-[11px]" style={{ color: 'var(--text-2)' }}>
                {user?.id}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt style={{ color: 'var(--text-muted)' }}>Member since</dt>
              <dd className="font-mono text-[11px]" style={{ color: 'var(--text-2)' }}>
                {user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </AppShell>
  );
}
