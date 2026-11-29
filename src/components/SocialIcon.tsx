import { Globe, Mail, Rss } from "lucide-react";
import type { SocialLink } from "../../shared/types";

export function SocialIcon({ icon, className = "w-4 h-4" }: { icon: SocialLink["icon"]; className?: string }) {
  switch (icon) {
    case "github":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
        </svg>
      );
    case "bilibili":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M7 4l2.5 2.5M17 4l-2.5 2.5" />
          <rect x="3" y="6.5" width="18" height="12.5" rx="3" />
          <path d="M9 11.5v2M15 11.5v2" />
        </svg>
      );
    case "steam":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-9.96 9.15l5.35 2.21a2.84 2.84 0 0 1 1.61-.5l2.39-3.46v-.05a3.79 3.79 0 1 1 3.79 3.79h-.09l-3.41 2.44c0 .06 0 .12 0 .18a2.84 2.84 0 0 1-5.64.45l-3.83-1.58A10 10 0 1 0 12 2Zm-3.9 14.35a2.13 2.13 0 0 0 2.79-1.15 2.13 2.13 0 0 0-1.15-2.79l-.9-.37a1.61 1.61 0 0 1 2.09.85 1.6 1.6 0 0 1-.86 2.09l-.9-.37Zm7.08-4.78a2.53 2.53 0 1 0 0-5.06 2.53 2.53 0 0 0 0 5.06Zm0-3.8a1.27 1.27 0 1 1 0 2.54 1.27 1.27 0 0 1 0-2.54Z" />
        </svg>
      );
    case "twitter":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "mail":
      return <Mail className={className} />;
    case "rss":
      return <Rss className={className} />;
    case "globe":
    default:
      return <Globe className={className} />;
  }
}
