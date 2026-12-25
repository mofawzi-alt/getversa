import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import PersonalizationComparison from './PersonalizationComparison';
import IdentityDistribution from './IdentityDistribution';

interface Row {
  dimension: string;
  label: string;
  visits: number;
  signups: number;
  eligible: number;
  day2: number;
}

const PERIODS = [7, 30, 90];
const SECTIONS: { key: string; title: string; first: string }[] = [
  { key: 'device', title: 'By device', first: 'Device' },
  { key: 'source', title: 'By source (utm_source)', first: 'Source' },
  { key: 'campaign', title: 'By campaign (utm_source / utm_campaign)', first: 'Campaign' },
];

interface StepRow { dimension: string; label: string; shown: number; created: number; completed: number }
const STEP_SECTIONS: { key: string; title: string; first: string }[] = [
  { key: 'total', title: 'All sign-up screens', first: '' },
  { key: 'device', title: 'By device', first: 'Device' },
  { key: 'source', title: 'By source (utm_source)', first: 'Source' },
];
const share = (part: number, whole: number) => (whole > 0 ? `${part} (${Math.round((part / whole) * 100)}%)` : String(part));

const pretty = (label: string) =>
  label.replace(/^android/, 'Android').replace(/^iphone/, 'iPhone').replace(/^desktop/, 'Desktop').replace(/^other/, 'Other');

export default function AcquisitionAnalytics() {
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get('acq_days'));
  const days = PERIODS.includes(requested) ? requested : 30;

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-acquisition', days],
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await supabase.rpc('get_acquisition_stats', { p_days: days });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        dimension: r.dimension,
        label: r.label,
        visits: Number(r.visits),
        signups: Number(r.signups),
        eligible: Number(r.eligible),
        day2: Number(r.day2),
      }));
    },
  });

  const steps = useQuery({
    queryKey: ['admin-signup-funnel', days],
    queryFn: async (): Promise<StepRow[]> => {
      const { data, error } = await supabase.rpc('get_signup_funnel', { p_days: days });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        dimension: r.dimension,
        label: r.label,
        shown: Number(r.shown),
        created: Number(r.created),
        completed: Number(r.completed),
      }));
    },
  });

  return (
    <Card data-testid="acquisition-analytics">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Sign-ups and Day 2 return by device and source</CardTitle>
            <CardDescription>
              Recorded by Versa itself, no ad pixels. Day 2 return = came back or voted the day after signing up (Cairo time);
              people who signed up today or yesterday are not counted yet. Sign-ups from before tracking started show as "Not recorded".
            </CardDescription>
          </div>
          <div className="flex gap-1">
            {PERIODS.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={p === days ? 'default' : 'outline'}
                onClick={() =>
                  setParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.set('acq_days', String(p));
                    return next;
                  })
                }
              >
                {p} days
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading && (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}
        {error && <p className="text-sm text-destructive">Could not load these numbers. Please try again.</p>}
        {data &&
          SECTIONS.map((section) => {
            const rows = data.filter((r) => r.dimension === section.key);
            return (
              <div key={section.key}>
                <h4 className="mb-2 text-sm font-semibold">{section.title}</h4>
                {rows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing recorded in this period yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-xs text-muted-foreground">
                          <th className="py-2 pr-3 font-medium">{section.first}</th>
                          <th className="py-2 pr-3 text-right font-medium">Visits</th>
                          <th className="py-2 pr-3 text-right font-medium">Sign-ups</th>
                          <th className="py-2 text-right font-medium">Day 2 return</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.label} className="border-b last:border-0">
                            <td className="py-2 pr-3">{pretty(r.label)}</td>
                            <td className="py-2 pr-3 text-right tabular-nums">{r.visits}</td>
                            <td className="py-2 pr-3 text-right tabular-nums">{r.signups}</td>
                            <td className="py-2 text-right tabular-nums">
                              {r.eligible > 0 ? `${r.day2} of ${r.eligible} (${Math.round((r.day2 / r.eligible) * 100)}%)` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}

        <div className="border-t pt-6" data-testid="signup-steps">
          <h3 className="text-base font-semibold">Sign-up steps</h3>
          <p className="mb-4 text-sm text-muted-foreground">
            Visits where the sign-up screen was shown, an account was created, and the profile screen was completed.
            Percentages are out of visits that saw the sign-up screen. Recording started 24 Dec 2026.
          </p>
          {steps.isLoading && (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}
          {steps.error && <p className="text-sm text-destructive">Could not load these numbers. Please try again.</p>}
          {steps.data && (
            <div className="space-y-6">
              {STEP_SECTIONS.map((section) => {
                const rows = steps.data.filter((r) => r.dimension === section.key);
                return (
                  <div key={section.key}>
                    <h4 className="mb-2 text-sm font-semibold">{section.title}</h4>
                    {rows.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Nothing recorded in this period yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-xs text-muted-foreground">
                              <th className="py-2 pr-3 font-medium">{section.first}</th>
                              <th className="py-2 pr-3 text-right font-medium">Sign-up shown</th>
                              <th className="py-2 pr-3 text-right font-medium">Account created</th>
                              <th className="py-2 text-right font-medium">Profile completed</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r) => (
                              <tr key={r.label} className="border-b last:border-0">
                                <td className="py-2 pr-3">{section.key === 'total' ? 'All' : pretty(r.label)}</td>
                                <td className="py-2 pr-3 text-right tabular-nums">{r.shown}</td>
                                <td className="py-2 pr-3 text-right tabular-nums">{share(r.created, r.shown)}</td>
                                <td className="py-2 text-right tabular-nums">{share(r.completed, r.shown)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <PersonalizationComparison days={days} />
        <IdentityDistribution />
      </CardContent>
    </Card>
  );
}
