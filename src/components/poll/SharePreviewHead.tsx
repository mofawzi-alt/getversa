import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { buildSharePreview } from '@/lib/sharePreview';

/**
 * Link-preview tags for one shared question: its own title, a no-results description and its
 * own photo. Reads only what any visitor may read; unpublished or unreleased questions keep
 * the general VERSA preview. A question in an open VERSA editorial collection carries that
 * collection's line (the Ramadan identity) in its description.
 */
const SITE_TITLE = typeof document !== 'undefined' ? document.title : 'Versa';
const SITEWIDE = ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]', 'meta[property="og:type"]',
  'meta[property="og:image"]', 'meta[name="twitter:title"]', 'meta[name="twitter:description"]', 'meta[name="twitter:image"]', 'link[rel="canonical"]'].join(',');

export default function SharePreviewHead({ pollId }: { pollId: string | undefined }) {
  const { data: preview } = useQuery({
    queryKey: ['share-preview', pollId],
    enabled: !!pollId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [{ data: poll }, { data: links }] = await Promise.all([
        supabase.from('polls').select('id, question, option_a, option_b, image_a_url, image_b_url, video_poster_url, is_active, starts_at').eq('id', pollId!).maybeSingle(),
        supabase.from('campaign_polls').select('campaign:poll_campaigns!inner(name, is_editorial, is_active)')
          .eq('poll_id', pollId!).eq('campaign.is_editorial', true).eq('campaign.is_active', true).limit(1),
      ]);
      const collection = ((links as any[]) || [])[0]?.campaign?.name as string | undefined;
      return buildSharePreview(poll, collection, Date.now());
    },
  });
  // The sitewide tags written in the page's static head are not replaced by Helmet, and a crawler
  // reads the first tag it finds. While a question preview is shown, take the sitewide copies
  // out; put them back when leaving the page.
  const active = !!preview;
  useEffect(() => {
    if (!active) return;
    const removed: { node: Element; next: Node | null }[] = [];
    document.head.querySelectorAll(SITEWIDE).forEach(node => {
      if (node.hasAttribute('data-rh')) return;
      removed.push({ node, next: node.nextSibling });
      node.remove();
    });
    const siteTitle = removed.length ? SITE_TITLE : document.title;
    return () => {
      // Helmet leaves the last title in place; give the tab its sitewide title back.
      window.setTimeout(() => { if (/\| VERSA$/.test(document.title)) document.title = siteTitle; }, 0);
      removed.reverse().forEach(({ node, next }) => document.head.insertBefore(node, next && next.parentNode === document.head ? next : null));
    };
  }, [active]);
  if (!preview) return null;
  return (
    <Helmet>
      <title>{preview.title}</title>
      <meta name="description" content={preview.description} />
      <link rel="canonical" href={preview.url} />
      <meta property="og:title" content={preview.title} />
      <meta property="og:description" content={preview.description} />
      <meta property="og:url" content={preview.url} />
      <meta property="og:type" content="article" />
      {preview.image && <meta property="og:image" content={preview.image} />}
      {preview.image && <meta property="og:image:width" content="1200" />}
      {preview.image && <meta property="og:image:height" content="630" />}
      <meta name="twitter:title" content={preview.title} />
      <meta name="twitter:description" content={preview.description} />
      {preview.image && <meta name="twitter:image" content={preview.image} />}
    </Helmet>
  );
}
