'use client';

import React from 'react';
import { evaluatePasswordPolicy } from '@/lib/passwordPolicy';
import { CheckCircleIcon } from '@/components/ui/Icons';

export function PasswordPolicyChecklist({
  password,
  currentPassword,
}: {
  password: string;
  currentPassword?: string;
}) {
  const status = evaluatePasswordPolicy(password);

  const items = [
    { label: '8 to 128 characters', ok: status.minLength && status.maxLength },
    ...(currentPassword !== undefined
      ? [
          {
            label: 'Different from current password',
            ok: Boolean(password) && (!currentPassword || password !== currentPassword),
          },
        ]
      : []),
  ];

  return (
    <ul className="mt-2 space-y-1 text-xs">
      {items.map((item) => (
        <li
          key={item.label}
          className="flex items-center gap-1.5"
          style={{ color: item.ok ? 'var(--ok-text)' : 'var(--text-muted)' }}
        >
          <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
