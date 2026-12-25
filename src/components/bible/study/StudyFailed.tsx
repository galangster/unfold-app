import { WarningCircleIcon } from '@/components/icons';
import { EmptyState } from '@/components/ui/EmptyState';

/** The study data didn't open. */
export function StudyFailed({ onRetry }: { onRetry: () => void }) {
  return <EmptyState icon={WarningCircleIcon} title="This didn’t open" actionLabel="Try again" onAction={onRetry} />;
}
