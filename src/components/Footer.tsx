import { useSite } from "../lib/site";

export function Footer() {
  const { site } = useSite();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-6 mb-6 pt-6 border-t border-dashed border-(--line-color) text-center text-sm text-50 space-y-1.5 onload-animation">
      <div>
        © {year} {site.settings.siteTitle}. 保留所有权利。{" "}
        <span className="mx-1.5 text-30">/</span>
        <a
          href="/rss.xml"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-(--primary) hover:underline"
        >
          RSS
        </a>
      </div>
      {site.settings.icpText && (
        <div>
          {site.settings.icpUrl ? (
            <a
              href={site.settings.icpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-(--primary) transition"
            >
              {site.settings.icpText}
            </a>
          ) : (
            <span>{site.settings.icpText}</span>
          )}
        </div>
      )}
      {site.settings.footerText && <div className="text-xs text-50">{site.settings.footerText}</div>}
    </footer>
  );
}
