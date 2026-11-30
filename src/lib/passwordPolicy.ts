export interface PasswordRuleStatus {
  minLength: boolean;
  maxLength: boolean;
  valid: boolean;
}

export function evaluatePasswordPolicy(password: string): PasswordRuleStatus {
  const minLength = password.length >= 8;
  const maxLength = password.length <= 128;
  return {
    minLength,
    maxLength,
    valid: minLength && maxLength,
  };
}
