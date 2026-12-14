/**
 * Skill Dashboard number and text formatting helpers.
 * Adheres to SRS Sections 5.2 and 5.3:
 * - Missing values return '-'
 * - Rounded to at most 1 decimal place at display layer
 * - Negative gaps highlighted with warning colors
 */

export type GapBadgeVariant = 'negative' | 'positive' | 'neutral';

/**
 * Format skill levels (Target, Actual).
 * Returns '-' for null, undefined, or NaN.
 * Otherwise returns value rounded to 1 decimal place.
 */
export function formatSkillLevel(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '-';
  }
  const rounded = Math.round(value * 10) / 10;
  return rounded.toFixed(1);
}

/**
 * Format skill gap (Actual - Target).
 * Returns '-' for null, undefined, or NaN.
 * Formats positive values with '+' prefix, e.g. '+1.5'.
 * Formats negative values, e.g. '-1.5'.
 * Formats zero as '0.0'.
 */
export function formatSkillGap(gap: number | null | undefined): string {
  if (gap === null || gap === undefined || Number.isNaN(gap)) {
    return '-';
  }
  const rounded = Math.round(gap * 10) / 10;
  const normalized = rounded === 0 ? 0 : rounded;

  if (normalized > 0) {
    return `+${normalized.toFixed(1)}`;
  }
  if (normalized < 0) {
    return `${normalized.toFixed(1)}`;
  }
  return '0.0';
}

/**
 * Determine badge variant based on gap value.
 * - 'negative': gap < 0 (warning state)
 * - 'positive': gap > 0 (exceeds target)
 * - 'neutral': gap === 0 or missing
 */
export function getGapBadgeVariant(gap: number | null | undefined): GapBadgeVariant {
  if (gap === null || gap === undefined || Number.isNaN(gap)) {
    return 'neutral';
  }
  const rounded = Math.round(gap * 10) / 10;
  if (rounded < 0) {
    return 'negative';
  }
  if (rounded > 0) {
    return 'positive';
  }
  return 'neutral';
}

/**
 * Returns Tailwind CSS class names for gap badge based on variant.
 */
export function getGapBadgeClass(gap: number | null | undefined): string {
  const variant = getGapBadgeVariant(gap);
  switch (variant) {
    case 'negative':
      return 'bg-red-50 text-red-600 border-red-200';
    case 'positive':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'neutral':
    default:
      return 'bg-gray-50 text-gray-600 border-gray-200';
  }
}
