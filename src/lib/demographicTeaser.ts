export interface DemographicTeaser { group_kind: string; group_label: string; preferred_choice: string }
type T = (key: string, vars?: Record<string, string | number>) => string;
const ages = new Set(['Under 18', '18-24', '25-34', '35-44', '45-54', '45+', '55-64', '65+']);
/** One factual group preference, never figures or a full breakdown. */
export function demographicTeaserText(row: DemographicTeaser | null | undefined, optionA: string, optionB: string, t: T): string | null {
  if (!row || !['A', 'B'].includes(row.preferred_choice)) return null;
  const option = row.preferred_choice === 'A' ? optionA : optionB;
  if (row.group_kind === 'gender') {
    if (row.group_label === 'female') return t('Women picked {option} more', { option });
    if (row.group_label === 'male') return t('Men picked {option} more', { option });
  }
  if (row.group_kind === 'age' && ages.has(row.group_label)) {
    const age = row.group_label === 'Under 18' ? t('Under 18') : row.group_label.replace(/-/g, '–');
    return t('{age} leaned {option}', { age, option });
  }
  return null;
}
