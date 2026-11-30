'use client';

import React from 'react';

export function FieldError({ message, id }: { message?: string | null; id?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1.5 text-xs font-medium"
      style={{ color: 'var(--crit-text)' }}
    >
      {message}
    </p>
  );
}

export function inputBorderStyle(hasError: boolean): React.CSSProperties {
  return {
    backgroundColor: 'var(--surface)',
    borderColor: hasError ? 'var(--crit)' : 'var(--border-strong)',
    color: 'var(--text)',
  };
}
