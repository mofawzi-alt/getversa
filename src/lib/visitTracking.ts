// First-party visit and sign-up source tracking. No ad pixels, no third parties:
// one row per visit goes to our own backend through record_visit.
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';
import { isPreviewOrDevHost } from '@/lib/registerServiceWorker';

export type DeviceType = 'android' | 'iphone' | 'desktop' | 'other';

export function deviceType(userAgent: string, nativePlatform?: string): DeviceType {
  if (nativePlatform === 'ios') return 'iphone';
  if (nativePlatform === 'android') return 'android';
  if (/Android/i.test(userAgent)) return 'android';
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'iphone';
  if (/Mobi|Tablet/i.test(userAgent)) return 'other';
  return 'desktop';
}

export interface LinkTags {
  source: string | null;
  campaign: string | null;
}

const clean = (value: string | null, max: number) => {
  const text = (value ?? '').trim().slice(0, max);
  return text ? text : null;
};

export function readLinkTags(search: string): LinkTags {
  const params = new URLSearchParams(search);
  return {
    source: clean(params.get('utm_source'), 80)?.toLowerCase() ?? null,
    campaign: clean(params.get('utm_campaign'), 120),
  };
}

export function isBot(userAgent: string): boolean {
  return /bot|crawl|spider|headless|lighthouse|preview/i.test(userAgent);
}

const VISIT_TAGS_KEY = 'versa_visit_tags';
const LAST_TAGS_KEY = 'versa_last_tags';
const VISIT_KEY = 'versa_visit';
const LAST_TAGS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Call once at startup, before any redirect drops the link's tags. */
export function captureLinkTags() {
  try {
    const tags = readLinkTags(window.location.search);
    if (!tags.source && !tags.campaign) return;
    sessionStorage.setItem(VISIT_TAGS_KEY, JSON.stringify(tags));
    localStorage.setItem(LAST_TAGS_KEY, JSON.stringify({ ...tags, at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

function storedTags(): { visit: LinkTags; last: LinkTags } {
  const empty: LinkTags = { source: null, campaign: null };
  let visit = empty;
  let last = empty;
  try {
    const rawVisit = sessionStorage.getItem(VISIT_TAGS_KEY);
    if (rawVisit) visit = { ...empty, ...JSON.parse(rawVisit) };
    const rawLast = localStorage.getItem(LAST_TAGS_KEY);
    if (rawLast) {
      const parsed = JSON.parse(rawLast);
      if (Date.now() - Number(parsed.at ?? 0) < LAST_TAGS_MAX_AGE_MS) last = { ...empty, ...parsed };
    }
  } catch {
    /* ignore */
  }
  return { visit, last };
}

/** One visit per tab per calendar day. */
function visitId(): string {
  const day = new Date().toDateString();
  try {
    const raw = sessionStorage.getItem(VISIT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.day === day && parsed.id) return parsed.id;
    }
    const id = crypto.randomUUID();
    sessionStorage.setItem(VISIT_KEY, JSON.stringify({ id, day }));
    try { sessionStorage.removeItem(VISIT_TAGS_KEY); } catch { /* ignore */ }
    captureLinkTags();
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

const sent = new Set<string>();

export async function trackVisit(userId: string | null) {
  try {
    const native = Capacitor?.isNativePlatform?.() === true;
    if (!native && isPreviewOrDevHost(window.location.hostname)) return;
    if (isBot(navigator.userAgent)) return;

    const id = visitId();
    const key = `${id}:${userId ?? ''}`;
    if (sent.has(key)) return;
    sent.add(key);

    const { visit, last } = storedTags();
    const { error } = await supabase.rpc('record_visit', {
      p_session_id: id,
      p_device: deviceType(navigator.userAgent, native ? Capacitor.getPlatform() : undefined),
      p_surface: native ? 'app' : 'web',
      p_utm_source: visit.source ?? undefined,
      p_utm_campaign: visit.campaign ?? undefined,
      p_signup_utm_source: (visit.source ?? last.source) ?? undefined,
      p_signup_utm_campaign: (visit.campaign ?? last.campaign) ?? undefined,
    });
    if (error) sent.delete(key);
  } catch {
    /* tracking must never break the app */
  }
}

export type SignupStep = 'shown' | 'created' | 'completed';
const stepsSent = new Set<string>();

/** Sign-up funnel for Admin analytics: sign-up screen shown, account created, profile completed. */
export async function trackSignupStep(step: SignupStep, userId: string | null = null) {
  try {
    const native = Capacitor?.isNativePlatform?.() === true;
    if (!native && isPreviewOrDevHost(window.location.hostname)) return;
    if (isBot(navigator.userAgent)) return;
    const id = visitId();
    const key = `${id}:${step}`;
    if (stepsSent.has(key)) return;
    stepsSent.add(key);
    await trackVisit(userId);
    const { error } = await supabase.rpc('record_signup_step', { p_session_id: id, p_step: step });
    if (error) stepsSent.delete(key);
  } catch {
    /* tracking must never break the app */
  }
}
