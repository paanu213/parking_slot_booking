import { LogIn } from 'lucide-react';
import { EmailOtpForm } from '@/components/EmailOtpForm';
import { OAuthButtons } from '@/components/OAuthButtons';

/**
 * Sign-in prompt shown in front of forms that need an account (List your space,
 * QR sticker order). The email-code flow runs inline, so the visitor never
 * leaves the form: once the code is verified the session is set and the page's
 * form unlocks in place. An email with no account is offered a new one right
 * here. Google is the secondary option and returns to `returnTo`.
 *
 * `returnTo` is a same-site path (and optional #hash) for the Google round trip.
 */
export const SignInGate = ({
  title = 'Sign in to unlock this form',
  description = 'Your request is linked to your account so our team can reach you.',
  returnTo,
}: {
  title?: string;
  description?: string;
  returnTo: string;
}) => (
  <div className="rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50 p-5 dark:border-brand-500/40 dark:bg-brand-500/10">
    <div className="flex items-start gap-3">
      <span className="icon-tile h-11 w-11 shrink-0 bg-white text-brand-600 shadow ring-1 ring-brand-100 dark:bg-slate-900 dark:ring-slate-700">
        <LogIn className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {description} New here? Enter your email and we'll create your account.
        </p>
      </div>
    </div>

    <div className="mt-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-brand-100 dark:bg-slate-900 dark:ring-slate-800">
      <EmailOtpForm intent="login" />
      <OAuthButtons returnTo={returnTo} dividerBg="bg-white dark:bg-slate-900" />
    </div>
  </div>
);
