import { evaluatePasswordPolicy } from '@/lib/passwordPolicy';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Please enter your email address.';
  }
  if (trimmed.length < 3 || trimmed.length > 320 || !EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address (for example, name@company.com).';
  }
  return null;
}

export function validatePasswordInput(value: string, fieldLabel = 'your password'): string | null {
  if (!value) {
    return `Please enter ${fieldLabel}.`;
  }
  if (value.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function validateNewPassword(password: string, currentPassword?: string): string | null {
  if (!password) {
    return 'Please enter a new password.';
  }
  const policy = evaluatePasswordPolicy(password);
  if (!policy.minLength) {
    return 'Password must be at least 8 characters long.';
  }
  if (!policy.maxLength) {
    return 'Password must be 128 characters or fewer.';
  }
  if (currentPassword && password === currentPassword) {
    return 'New password cannot be the same as your current password.';
  }
  return null;
}

export function validateConfirmPassword(password: string, confirmPassword: string): string | null {
  if (!confirmPassword) {
    return 'Please confirm your password.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match. Re-enter both fields identically.';
  }
  return null;
}
