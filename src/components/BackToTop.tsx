import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

export function BackToTop({ offsetForFab = false }: { offsetForFab?: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 360);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={`btn-card fixed right-4 md:right-8 z-30 h-12 w-12 rounded-2xl shadow-md border border-(--line-divider) flex items-center justify-center text-(--primary) cursor-pointer ${
        offsetForFab ? "bottom-21 lg:bottom-16" : "bottom-6 md:bottom-16"
      }`}
      aria-label="回到顶部"
      title="回到顶部"
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
}
