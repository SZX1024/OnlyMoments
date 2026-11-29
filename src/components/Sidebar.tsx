import { Link, useParams } from "react-router-dom";
import { useSite } from "../lib/site";
import { SocialIcon } from "./SocialIcon";

export function Sidebar() {
  const { site, tags } = useSite();
  const { tag: activeTagParam } = useParams<{ tag?: string }>();
  const activeTag = activeTagParam ? decodeURIComponent(activeTagParam) : "";

  const avatarSrc = site.settings.authorAvatar;
  const initial = (site.settings.authorName || "M").slice(0, 1).toUpperCase();

  return (
    <aside className="flex flex-col gap-4 w-full lg:w-[17.5rem] shrink-0">
      {/* Profile Card */}
      <div className="card-base p-3 onload-animation">
        <div className="relative mx-auto max-w-[14.5rem] lg:max-w-none aspect-square overflow-hidden rounded-xl mb-3 bg-(--btn-regular-bg) flex items-center justify-center">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={site.settings.authorName}
              className="w-full h-full object-cover"
              loading="eager"
            />
          ) : (
            <span className="text-5xl font-bold text-(--primary) select-none">{initial}</span>
          )}
        </div>

        <div className="px-2 pb-1">
          <div className="font-bold text-xl text-center text-90 mb-1">
            {site.settings.authorName}
          </div>
          <div className="h-1 w-5 rounded-full bg-(--primary) mx-auto mb-2.5" />
          {site.settings.authorBio && (
            <p className="text-center text-sm text-50 leading-relaxed mb-3.5">
              {site.settings.authorBio}
            </p>
          )}

          {site.settings.socialLinks.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {site.settings.socialLinks.map((s) => (
                <a
                  key={s.label + s.url}
                  href={s.url}
                  target={s.url.startsWith("mailto:") ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  aria-label={s.label}
                  title={s.label}
                  className="btn-regular size-10 rounded-lg flex items-center justify-center"
                >
                  <SocialIcon icon={s.icon} className="w-[1.15rem] h-[1.15rem]" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tags Card */}
      <div className="card-base pb-4 onload-animation" style={{ animationDelay: "60ms" }}>
        <div className="font-bold text-lg text-90 relative ml-8 mt-4 mb-2 flex items-center justify-between pr-4">
          <span className="relative before:content-[''] before:w-1 before:h-4 before:rounded-md before:bg-(--primary) before:absolute before:left-[-16px] before:top-1/2 before:-translate-y-1/2">
            标签
          </span>
          {activeTag && (
            <Link to="/" className="text-xs font-medium text-(--primary) hover:underline">
              全部
            </Link>
          )}
        </div>

        <div className="px-4 flex flex-col gap-0.5">
          {tags.length === 0 ? (
            <p className="px-2 py-3 text-sm text-50 text-center">暂无标签</p>
          ) : (
            tags.map((t) => {
              const isActive = activeTag === t.name || activeTag === t.slug;
              return (
                <Link
                  key={t.id}
                  to={`/tag/${encodeURIComponent(t.name)}`}
                  className={`group h-10 rounded-lg px-2.5 flex items-center justify-between transition ${
                    isActive
                      ? "bg-(--btn-regular-bg) text-(--btn-content) font-semibold"
                      : "btn-plain"
                  }`}
                >
                  <span className="text-sm truncate mr-2 group-hover:translate-x-0.5 transition-transform">
                    {t.name}
                  </span>
                  <span className="h-7 min-w-[2rem] px-2 rounded-lg text-xs font-bold flex items-center justify-center bg-(--btn-regular-bg) text-(--btn-content)">
                    {t.count}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
