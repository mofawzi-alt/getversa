import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { getCategoryIcon, mapToVersaCategory } from '@/lib/categoryMeta';
import { categoryLabel } from '@/lib/pollText';
import { CATEGORY_DESCRIPTION, categorySlug } from './categoryIdentity';
import './category-tiles.css';

interface CategoryTileProps {
  category: string;
  lang: 'en' | 'ar';
  t: (key: string, vars?: Record<string, string | number>) => string;
  selected?: boolean;
  onSelect: () => void;
  /** Optional line under the description, e.g. a question count. */
  meta?: ReactNode;
  children?: ReactNode;
}

/** Shared category tile used by the Home discovery sheet and the Categories page. */
export default function CategoryTile({ category, lang, t, selected = false, onSelect, meta, children }: CategoryTileProps) {
  const mapped = mapToVersaCategory(category);
  const Icon = getCategoryIcon(mapped);
  return (
    <button type="button" className="cat-tile" data-cat={categorySlug(mapped)} aria-pressed={selected} onClick={onSelect}>
      <span className="cat-tile-head">
        <span className="cat-tile-icon" aria-hidden="true"><Icon className="h-[18px] w-[18px]" /></span>
        <span className="cat-tile-name">{categoryLabel(category, lang)}</span>
        {selected && <span className="cat-tile-check" aria-hidden="true"><Check className="h-3 w-3" strokeWidth={3} /></span>}
      </span>
      <span className="cat-tile-desc">{t(CATEGORY_DESCRIPTION[mapped])}</span>
      {meta && <span className="cat-tile-meta">{meta}</span>}
      {children}
    </button>
  );
}
