'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      router.replace(user ? '/dashboard' : '/login');
    }
  }, [isLoading, user, router]);

  return (
    <div
      className="min-h-screen flex items-center justify-center text-sm"
      style={{ backgroundColor: 'var(--app-bg)', color: 'var(--text-muted)' }}
    >
      Redirecting...
    </div>
  );
}
