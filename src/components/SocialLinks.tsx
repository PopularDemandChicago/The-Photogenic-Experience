import { SOCIAL_LINKS } from "@/lib/seo";

type SocialLabel = (typeof SOCIAL_LINKS)[number]["label"];

function SocialIcon({ label }: { label: SocialLabel }) {
  const shared = {
    viewBox: "0 0 24 24",
    "aria-hidden": true,
    width: 18,
    height: 18,
    className: "h-[18px] w-[18px] shrink-0",
  } as const;

  if (label === "Instagram") {
    return (
      <svg {...shared} fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (label === "Facebook") {
    return (
      <svg {...shared} fill="currentColor">
        <path d="M15.1 8.5H18V4.8h-2.9C12.4 4.8 10.5 6.7 10.5 9.4v2.1H8v3.4h2.5V22h3.5v-7.1h2.9l.5-3.4h-3.4V9.6c0-.7.5-1.1 1.1-1.1z" />
      </svg>
    );
  }

  return (
    <svg {...shared} fill="currentColor">
      <path d="M15 4.1c.5 2.6 2 4.4 4.5 4.8v2.8a8.4 8.4 0 0 1-4.2-1.2v6.7c0 3.5-2.8 6.3-6.3 6.3S2.7 20.7 2.7 17.2 5.5 10.9 9 10.9c.4 0 .7 0 1 .1v2.9a3.4 3.4 0 0 0-1-.2 3.4 3.4 0 1 0 3.4 3.4V4.1H15z" />
    </svg>
  );
}

export default function SocialLinks({ className }: { className?: string }) {
  return (
    <ul className={className}>
      {SOCIAL_LINKS.map((social) => (
        <li key={social.label}>
          <a
            href={social.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-light text-luxury-platinum/70 transition-colors hover:text-white"
          >
            <SocialIcon label={social.label} />
            {social.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
