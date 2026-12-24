import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { clearReturnSpot, isReturnable, rememberReturnSpot } from '@/lib/authReturn';
import { profileComplete } from '@/lib/demographics';
import { migrateGuestVotesToUser } from '@/lib/guestVoteMigration';
import { trackSignupStep } from '@/lib/visitTracking';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * One sign-up flow for every entry point: remembers the screen a guest was on, and once the account
 * has its four profile details, turns the saved guest picks into votes wherever the person lands.
 */
export default function AuthFlowBridge() {
  const { user, profile, loading } = useAuth();
  const { pathname, search } = useLocation();
  const qc = useQueryClient();
  const wasSignedIn = useRef(false);
  const skipPath = useRef<string | null>(null);

  useEffect(() => {
    if (loading) return;
    const path = `${pathname}${search}`;
    if (user) {
      wasSignedIn.current = true;
      if (isReturnable(path)) clearReturnSpot();
      return;
    }
    // Signing out is not a sign-up entry point: the screen a member signed out from is not remembered.
    if (wasSignedIn.current) { wasSignedIn.current = false; skipPath.current = pathname; clearReturnSpot(); }
    if (skipPath.current === pathname) return;
    skipPath.current = null;
    rememberReturnSpot(path);
  }, [loading, user, pathname, search]);

  const userId = user?.id;
  const complete = profileComplete(profile);
  const createdAt = typeof profile?.created_at === 'string' ? profile.created_at : null;
  useEffect(() => {
    if (!userId || !createdAt) return;
    if (Date.now() - new Date(createdAt).getTime() < DAY_MS) void trackSignupStep('created', userId);
  }, [userId, createdAt]);

  useEffect(() => {
    if (!userId || !complete) return;
    let cancelled = false;
    void migrateGuestVotesToUser(userId, profile).then(inserted => { if (!cancelled && inserted) void qc.invalidateQueries(); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, complete, qc]);

  return null;
}
