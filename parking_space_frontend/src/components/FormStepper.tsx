import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Shared step indicator for multi-step forms (QR sticker order, List your
 * space). Same visual treatment in both places so visitors see one pattern
 * across the site: brand circle + label for the current step, filled green
 * circle with a tick for completed ones.
 */
export interface FormStep {
  key: string;
  label: string;
}

export const FormStepper = ({
  steps, current, className,
}: { steps: readonly FormStep[]; current: string; className?: string }) => {
  const idx = steps.findIndex((s) => s.key === current);
  const activeIdx = idx === -1 ? 0 : idx;
  return (
    <div className={cn('mx-auto mb-8 flex max-w-md items-center', className)}>
      {steps.map((s, i) => (
        <div key={s.key} className="flex flex-1 items-center last:flex-none">
          <div className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2 transition-colors',
                i < activeIdx
                  ? 'bg-emerald-500 text-white ring-emerald-500'
                  : i === activeIdx
                  ? 'bg-brand-600 text-white ring-brand-600'
                  : 'bg-white text-slate-400 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700',
              )}
            >
              {i < activeIdx ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
            </span>
            <span
              className={cn(
                'whitespace-nowrap text-[11px] font-semibold',
                i === activeIdx ? 'text-brand-700 dark:text-brand-300' : i < activeIdx ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400',
              )}
            >
              {s.label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <span className={cn('mx-2 mb-4 h-0.5 flex-1 rounded', i < activeIdx ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700')} />
          )}
        </div>
      ))}
    </div>
  );
};
