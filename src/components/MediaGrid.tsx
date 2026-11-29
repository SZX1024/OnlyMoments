import PhotoSwipeLightbox from "photoswipe/lightbox";
import { useEffect, useId, useRef } from "react";
import type { MomentMedia } from "../../shared/types";

export function MediaGrid({ media }: { media: MomentMedia[] }) {
  const galleryId = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);

  const visualMedia = media.filter((m) => m.type === "image" || m.type === "video");
  const audioMedia = media.filter((m) => m.type === "audio");
  const hasImages = visualMedia.some((m) => m.type === "image");

  useEffect(() => {
    if (!hasImages || !containerRef.current) return;
    const lightbox = new PhotoSwipeLightbox({
      gallery: containerRef.current,
      children: "a[data-pswp-src]",
      pswpModule: () => import("photoswipe"),
      bgOpacity: 0.88,
      showHideAnimationType: "zoom",
    });
    lightbox.init();
    return () => {
      lightbox.destroy();
    };
  }, [hasImages, visualMedia.length]);

  if (media.length === 0) return null;

  return (
    <div ref={containerRef} id={`gallery-${galleryId}`}>
      {visualMedia.length > 0 && (
        <div className="moment-media" data-count={visualMedia.length}>
          {visualMedia.map((item, idx) => {
            const isWideFive = visualMedia.length === 5 && idx < 2;
            const isPortraitSingle =
              visualMedia.length === 1 &&
              item.width &&
              item.height &&
              item.height > item.width;

            if (item.type === "video") {
              return (
                <div
                  key={item.id}
                  className={`moment-media-item ${isWideFive ? "moment-media-item-wide" : ""}`}
                >
                  <video
                    src={item.url}
                    controls
                    preload="metadata"
                    className="w-full h-full object-cover bg-black"
                  />
                </div>
              );
            }

            const w = item.width || 1600;
            const h = item.height || 1200;

            return (
              <a
                key={item.id}
                href={item.url}
                data-pswp-src={item.url}
                data-pswp-width={w}
                data-pswp-height={h}
                target="_blank"
                rel="noreferrer"
                data-portrait={isPortraitSingle ? "true" : undefined}
                className={`moment-media-item group block cursor-zoom-in ${
                  isWideFive ? "moment-media-item-wide" : ""
                }`}
              >
                <img
                  src={item.url}
                  alt={item.alt || "动态图片"}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </a>
            );
          })}
        </div>
      )}

      {audioMedia.length > 0 && (
        <div className="space-y-2 mt-3 max-w-[44rem]">
          {audioMedia.map((audio) => (
            <div key={audio.id} className="moment-media-audio">
              {audio.alt && <div className="text-xs text-75 mb-1 font-medium">{audio.alt}</div>}
              <audio src={audio.url} controls preload="metadata" className="w-full h-9" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
