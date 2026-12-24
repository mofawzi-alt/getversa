import { useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { useT } from '@/hooks/useT';
import { trackSignupStep } from '@/lib/visitTracking';
import { AGE_RANGES, COUNTRIES, GENDERS, citiesFor, detectCountry } from '@/lib/demographics';

const selectClass = "flex h-11 w-full rounded-xl border border-border bg-secondary/60 ps-3 pe-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 appearance-none cursor-pointer";

export default function CompleteDemographicsModal() {
  const { t } = useT();
  const { user, profile, refreshProfile } = useAuth();
  const [ageRange, setAgeRange] = useState(profile?.age_range || '');
  const [gender, setGender] = useState(profile?.gender || '');
  const [country, setCountry] = useState(profile?.country || detectCountry());
  const [city, setCity] = useState(profile?.city || '');
  const [adult, setAdult] = useState(false);
  const [loading, setLoading] = useState(false);

  const cities = citiesFor(country);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!ageRange) return toast.error(t('Please select your age range'));
    if (!gender) return toast.error(t('Please select your gender'));
    if (!country) return toast.error(t('Please select your country'));
    if (!city) return toast.error(t('Please select your city'));
    if (!adult) return toast.error(t("Please confirm you're 18 or older"));

    setLoading(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({
          age_range: ageRange, gender, country, city,
          // Same extra fields the sign-up form used to fill; never overwrites an existing answer.
          ...(profile?.nationality ? {} : { nationality: country }),
          ...(profile?.city_of_residence ? {} : { city_of_residence: city }),
        })
        .eq('id', user.id);
      if (error) throw error;
      void trackSignupStep('completed', user.id);
      await refreshProfile();
      toast.success(t('Profile completed!'));
    } catch (err: any) {
      toast.error(err?.message || t('Failed to save profile'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-background flex items-center justify-center p-4 overflow-y-auto" data-testid="required-profile">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-5 py-6">
        <div className="text-center space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{t('Almost there')}</p>
          <h1 className="text-2xl font-bold text-foreground">{t('Tell us about you')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('Takes 10 seconds. Helps us show you what people like you are voting on.')}
          </p>
          <p className="text-sm text-foreground">
            {t('So results can show how ages, cities and men vs women choose')}
          </p>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="profile-age" className="text-xs">{t('Age range')}</Label>
            <div className="relative">
              <select id="profile-age" value={ageRange} onChange={(e) => setAgeRange(e.target.value)} className={selectClass} disabled={loading}>
                <option value="" disabled>{t('Select age range')}</option>
                {AGE_RANGES.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <ChevronDown className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-gender" className="text-xs">{t('Gender')}</Label>
            <div className="relative">
              <select id="profile-gender" value={gender} onChange={(e) => setGender(e.target.value)} className={selectClass} disabled={loading}>
                <option value="" disabled>{t('Select gender')}</option>
                {GENDERS.map(g => <option key={g} value={g}>{t(g)}</option>)}
              </select>
              <ChevronDown className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-country" className="text-xs">{t('Country')}</Label>
            <div className="relative">
              <select id="profile-country" value={country} onChange={(e) => { setCountry(e.target.value); setCity(''); }} className={selectClass} disabled={loading}>
                <option value="" disabled>{t('Select country')}</option>
                {COUNTRIES.map(c => <option key={c} value={c}>{t(c)}</option>)}
              </select>
              <ChevronDown className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-city" className="text-xs">{t('City')}</Label>
            <div className="relative">
              <select id="profile-city" value={city} onChange={(e) => setCity(e.target.value)} className={selectClass} disabled={loading || !country}>
                <option value="" disabled>{country ? t('Select city') : t('Select country first')}</option>
                {cities.map(c => <option key={c} value={c}>{t(c)}</option>)}
              </select>
              <ChevronDown className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox id="profile-adult" checked={adult} onCheckedChange={(checked) => setAdult(checked === true)} disabled={loading} />
          <label htmlFor="profile-adult" className="text-sm text-foreground cursor-pointer">{t("I'm 18 or older")}</label>
        </div>

        <Button type="submit" disabled={loading} className="w-full h-12 rounded-xl font-bold">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t('Continue')}
        </Button>

        <p className="text-[10px] text-center text-muted-foreground">
          {t('Your info is private. Used only to personalize your feed.')}
        </p>
      </form>
    </div>
  );
}
