import { useSite } from "../lib/site";

export function Banner() {
  const { site } = useSite();
  if (!site.settings.bannerEnabled || !site.settings.bannerUrl) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-(--page-width) px-0 md:px-4 mt-4">
      <div className="relative h-48 sm:h-64 md:h-72 w-full overflow-hidden rounded-[var(--radius-large)] bg-(--card-bg)">
        <img
          src={site.settings.bannerUrl}
          alt={site.settings.siteTitle}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent flex items-end p-6">
          <div className="text-white">
            <h2 className="text-2xl font-bold tracking-tight">{site.settings.siteTitle}</h2>
            {site.settings.siteDescription && (
              <p className="text-sm text-white/85 mt-1">{site.settings.siteDescription}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
