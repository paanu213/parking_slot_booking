import { Link } from 'react-router-dom';
import { useQrPrice } from '@/hooks/useQrPrice';
import {
  Mail, Phone, MapPin,
  Shield, BadgeCheck, HeartHandshake,
  Lock, Truck,
  Instagram, Facebook, Twitter, Youtube, Linkedin,
} from 'lucide-react';
import {
  BRAND_NAME,
  LOGO_URL,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  SUPPORT_PHONE_DISPLAY,
  VENDOR_URL,
} from '@/lib/config';
import { cn } from '@/lib/cn';

interface FooterLink {
  label: string;
  to: string;
  onClick?: () => void;
  newTab?: boolean;
}

const isHttp   = (to: string) => /^https?:\/\//i.test(to);
const isScheme = (to: string) => /^(mailto:|tel:)/i.test(to);

const LinkItem = ({ item }: { item: FooterLink }) => {
  const className =
    'group inline-flex items-center whitespace-nowrap text-[13.5px] text-white/75 transition-colors hover:text-white';
  const Underline = () => (
    <span className="relative inline-block">
      <span>{item.label}</span>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -bottom-0.5 h-px origin-left scale-x-0 bg-white/80 transition-transform duration-200 group-hover:scale-x-100"
      />
    </span>
  );

  if (isHttp(item.to)) {
    return (
      <a href={item.to} target="_blank" rel="noreferrer" className={className}>
        <Underline />
      </a>
    );
  }
  if (isScheme(item.to)) {
    return (
      <a href={item.to} className={className}>
        <Underline />
      </a>
    );
  }
  return (
    <Link
      to={item.to}
      onClick={item.onClick}
      {...(item.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={className}
    >
      <Underline />
    </Link>
  );
};

const Column = ({ title, items }: { title: string; items: FooterLink[] }) => (
  <nav aria-label={title}>
    <h4 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
      {title}
    </h4>
    <ul className="mt-5 space-y-3">
      {items.map((i) => (
        <li key={i.label}><LinkItem item={i} /></li>
      ))}
    </ul>
  </nav>
);

const scrollTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });

const TRUST = [
  { icon: Shield,         title: 'Verified spaces only', desc: 'Every slot is verified before it goes live.' },
  { icon: BadgeCheck,     title: 'Secure payments',       desc: 'Bank-grade encryption and instant refunds.' },
  { icon: HeartHandshake, title: '24×7 support',          desc: 'Talk to a human in under a minute.' },
];

const qrTrust = (price: number) => [
  { icon: Lock,       title: 'Your number stays private', desc: 'Every call is masked, your number is never shown.' },
  { icon: BadgeCheck, title: `Pay once, ₹${price}`,       desc: 'Secure checkout. Valid for 10 years, no renewals.' },
  { icon: Truck,      title: 'Delivered to your door',    desc: 'Dispatched in 1 to 2 days, delivered in 3 to 7.' },
];

// Social placeholders — swap `href` values once real accounts are live.
const SOCIALS: { icon: React.ComponentType<{ className?: string }>; label: string; href: string }[] = [
  { icon: Instagram, label: 'Instagram', href: 'https://instagram.com/autosahay' },
  { icon: Facebook,  label: 'Facebook',  href: 'https://facebook.com/autosahay' },
  { icon: Twitter,   label: 'X',         href: 'https://x.com/autosahay' },
  { icon: Linkedin,  label: 'LinkedIn',  href: 'https://linkedin.com/company/autosahay' },
  { icon: Youtube,   label: 'YouTube',   href: 'https://youtube.com/@autosahay' },
];

/** `variant="qr"` swaps the parking trust strip for QR Calling trust points. */
export const Footer = ({ variant = 'parking' }: { variant?: 'parking' | 'qr' }) => {
  const price = useQrPrice();

  return (
    <footer
      className={cn(
        'relative mt-20 overflow-hidden text-white',
        // Deep brand-green canvas. Uses the project's `accent` palette so it
        // stays green regardless of per-page brand theme (QR / amber overrides).
        'bg-[rgb(var(--accent-900))]',
      )}
    >
      {/* Soft top gradient lift so the footer meets the page cleanly */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      {/* Subtle noise + accent glow for depth */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[720px] -translate-x-1/2 rounded-full bg-[rgb(var(--accent-400))]/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 right-0 h-80 w-[520px] rounded-full bg-[rgb(var(--accent-500))]/10 blur-3xl"
      />

      {/* ── Trust strip ── */}
      <div className="relative border-b border-white/10">
        <div className="mx-auto grid max-w-6xl gap-5 px-4 py-7 sm:grid-cols-3 sm:gap-6">
          {(variant === 'qr' ? qrTrust(price) : TRUST).map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/15 backdrop-blur-sm">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{title}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-white/70">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Main — brand + 3 link columns ── */}
      <div className="relative mx-auto max-w-6xl px-4 py-14 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Brand block — spans 5 of 12 on desktop */}
          <div className="lg:col-span-5">
            <Link to="/" className="inline-flex items-center gap-3" aria-label={BRAND_NAME}>
              <img
                src={LOGO_URL}
                alt=""
                className="h-11 w-auto object-contain drop-shadow-sm"
                loading="lazy"
                decoding="async"
              />
              <span className="font-display text-2xl font-bold tracking-tight text-white">
                {BRAND_NAME}
              </span>
            </Link>

            <p className="mt-5 max-w-sm text-[14px] leading-relaxed text-white/75">
              India's friendliest parking marketplace. Hourly, daily, and monthly spots, verified,
              covered, and cashless. Wherever you're headed, we've saved you a space.
            </p>

            {/* Contact rows */}
            <address className="not-italic mt-6 flex flex-col gap-2 text-[13.5px]">
              <ContactRow icon={Mail}  href={`mailto:${SUPPORT_EMAIL}`} label={SUPPORT_EMAIL} />
              <ContactRow icon={Phone} href={`tel:+91${SUPPORT_PHONE}`} label={`+91 ${SUPPORT_PHONE_DISPLAY}`} />
              <ContactRow icon={MapPin} label="Hyderabad, Telangana, India" />
            </address>

            {/* Social row */}
            <div className="mt-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                Follow us
              </p>
              <ul className="mt-3 flex flex-wrap items-center gap-2">
                {SOCIALS.map(({ icon: Icon, label, href }) => (
                  <li key={label}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={label}
                      title={label}
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-full',
                        'bg-white/10 text-white/85 ring-1 ring-white/15 backdrop-blur-sm',
                        'transition hover:-translate-y-0.5 hover:bg-white hover:text-[rgb(var(--accent-800))] hover:ring-white',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Link columns — 7 of 12, split into 3 equal sub-columns */}
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:col-span-7 lg:gap-8">
            <Column
              title="Product"
              items={[
                { label: 'Find parking',   to: '/',          onClick: scrollTop },
                { label: 'Explore spaces', to: '/spaces' },
                { label: 'QR Calling',     to: '/qr-calling' },
                { label: 'My bookings',    to: '/bookings' },
                { label: 'Saved spaces',   to: '/saved' },
              ]}
            />
            <Column
              title="Partners"
              items={[
                { label: 'List your space',  to: '/list-your-space' },
                { label: 'Become a partner', to: '/become-partner' },
                { label: 'Partner portal',   to: VENDOR_URL },
              ]}
            />
            <Column
              title="Support"
              items={[
                { label: 'Help centre',  to: '/help' },
                { label: 'Contact us',   to: `mailto:${SUPPORT_EMAIL}` },
                { label: 'Call support', to: `tel:+91${SUPPORT_PHONE}` },
                { label: 'Privacy',      to: '/privacy',         newTab: true },
                { label: 'Terms',        to: '/terms',           newTab: true },
                { label: 'Shipping',     to: '/shipping-policy', newTab: true },
              ]}
            />
          </div>
        </div>
      </div>

      {/* ── Bottom bar ── */}
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-5 text-[12px] text-white/60 sm:flex-row sm:items-center">
          <p className="order-2 sm:order-1">
            © {new Date().getFullYear()} {BRAND_NAME} Technologies Pvt. Ltd. All rights reserved.
          </p>
          <p className="order-1 flex items-center gap-1.5 sm:order-2">
            <span>Designed &amp; developed by</span>
            <a
              href="https://craftxdesignlabs.in"
              target="_blank"
              rel="noopener"
              className="font-semibold text-white/85 underline-offset-2 transition-colors hover:text-white hover:underline"
            >
              CraftX Design Labs
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
};

const ContactRow = ({
  icon: Icon, href, label,
}: {
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  label: string;
}) => {
  const inner = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/85 ring-1 ring-white/15 backdrop-blur-sm">
        <Icon className="h-4 w-4" />
      </span>
      <span className="truncate">{label}</span>
    </>
  );
  const className =
    'group inline-flex items-center gap-2.5 text-white/80 transition hover:text-white';
  if (href) {
    return <a href={href} className={className}>{inner}</a>;
  }
  return <span className={cn(className, 'cursor-default hover:text-white/80')}>{inner}</span>;
};
