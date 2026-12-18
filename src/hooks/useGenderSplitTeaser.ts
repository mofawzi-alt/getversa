import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { fetchGenderTeaser } from '@/lib/genuineCounts';

interface GenderTeaser {
  text: string;
}

const MIN_DIFF_FROM_OVERALL = 0;
const MIN_DIFF_BETWEEN_GENDERS = 0;

export function useGenderSplitTeaser(
  pollId: string,
  optionA: string,
  optionB: string,
  overallPercentA: number,
  overallPercentB: number
) {
  const { user } = useAuth();
  return useQuery<GenderTeaser | null>({
    queryKey: [
      'gender-split-teaser',
      user?.id ?? null,
      pollId,
      Math.round(overallPercentA),
      Math.round(overallPercentB),
    ],
    enabled: !!user && !!pollId && pollId.length > 10,
    queryFn: async () => {
      // The server decides: signed-in voters only, both groups at least 10 genuine votes.
      const split = await fetchGenderTeaser(pollId);
      if (!split) return null;
      const malePercentA = split.maleA;
      const femalePercentA = split.femaleA;
      const malePercentB = 100 - malePercentA;
      const femalePercentB = 100 - femalePercentA;

      const candidates = [
        {
          gender: 'men',
          option: optionA,
          percent: malePercentA,
          diffFromOverall: Math.abs(malePercentA - overallPercentA),
          diffFromOtherGender: Math.abs(malePercentA - femalePercentA),
        },
        {
          gender: 'men',
          option: optionB,
          percent: malePercentB,
          diffFromOverall: Math.abs(malePercentB - overallPercentB),
          diffFromOtherGender: Math.abs(malePercentB - femalePercentB),
        },
        {
          gender: 'women',
          option: optionA,
          percent: femalePercentA,
          diffFromOverall: Math.abs(femalePercentA - overallPercentA),
          diffFromOtherGender: Math.abs(femalePercentA - malePercentA),
        },
        {
          gender: 'women',
          option: optionB,
          percent: femalePercentB,
          diffFromOverall: Math.abs(femalePercentB - overallPercentB),
          diffFromOtherGender: Math.abs(femalePercentB - malePercentB),
        },
      ];

      const best = [...candidates].sort((a, b) => {
        const signalA = Math.max(a.diffFromOverall, a.diffFromOtherGender);
        const signalB = Math.max(b.diffFromOverall, b.diffFromOtherGender);
        if (signalB !== signalA) return signalB - signalA;
        return b.percent - a.percent;
      })[0];

      if (!best) return null;

      if (
        best.diffFromOverall < MIN_DIFF_FROM_OVERALL &&
        best.diffFromOtherGender < MIN_DIFF_BETWEEN_GENDERS
      ) {
        return null;
      }

      return { text: `👀 ${best.percent}% of ${best.gender} chose ${best.option}` };
    },
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
  });
}
