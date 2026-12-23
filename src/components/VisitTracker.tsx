import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { trackVisit } from '@/lib/visitTracking';

/** Records one first-party visit per tab per day, and attaches the account once signed in. */
export default function VisitTracker() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (loading) return;
    void trackVisit(userId);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void trackVisit(userId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [userId, loading]);

  return null;
}
