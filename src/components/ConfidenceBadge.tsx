import type { Locale } from '../types/genealogy';
import { getTranslations } from '../lib/i18n';

export function getConfidenceStyle(confidence: string | undefined): {
  color: string;
  bg: string;
  dot: string;
} {
  switch ((confidence || '').toLowerCase()) {
    case 'fact':
    case 'user_reported':
      return { color: 'var(--fact)', bg: 'var(--fact-bg)', dot: 'var(--fact)' };
    case 'probable':
      return { color: 'var(--probable)', bg: 'var(--probable-bg)', dot: 'var(--probable)' };
    case 'hypothesis':
      return { color: 'var(--hypothesis)', bg: 'var(--hypothesis-bg)', dot: 'var(--hypothesis)' };
    default:
      return { color: 'var(--lead)', bg: 'var(--lead-bg)', dot: 'var(--lead)' };
  }
}

export function getHypothesisStatusStyle(status: string | undefined): {
  color: string;
  bg: string;
} {
  switch ((status || '').toLowerCase()) {
    case 'accepted':
      return { color: 'var(--fact)', bg: 'var(--fact-bg)' };
    case 'open':
    case 'unresolved':
      return { color: 'var(--hypothesis)', bg: 'var(--hypothesis-bg)' };
    case 'rejected':
      return { color: 'var(--rejected)', bg: 'var(--rejected-bg)' };
    default:
      return { color: 'var(--lead)', bg: 'var(--lead-bg)' };
  }
}

export function ConfidenceBadge({
  confidence,
  locale,
  compact = false,
}: {
  confidence?: string;
  locale: Locale;
  compact?: boolean;
}) {
  const t = getTranslations(locale);
  const key = (confidence || 'lead').toLowerCase();
  const label = t.confidence[key] || confidence || key;
  const st = getConfidenceStyle(key);

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full font-medium leading-none whitespace-nowrap"
      style={{
        backgroundColor: st.bg,
        color: st.color,
        padding: compact ? '3px 7px' : '4px 10px',
        fontSize: compact ? '11px' : '12px',
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: st.dot }} />
      {label}
    </span>
  );
}
