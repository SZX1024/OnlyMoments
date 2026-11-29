import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { PublicSiteInfo, SiteSettings, TagSummary } from "../../shared/types";
import { api } from "./api";
import { useTheme } from "./theme";

const FALLBACK_SETTINGS: SiteSettings = {
  siteTitle: "OnlyMoments",
  siteSubtitle: "瞬间",
  siteDescription: "记录生活里的每一个闪光瞬间",
  defaultHue: 345,
  defaultTheme: "system",
  pageSize: 10,
  bannerEnabled: false,
  bannerUrl: "",
  authorName: "SZX10246",
  authorBio: "记录日常、想法与闪光瞬间",
  authorAvatar: "",
  socialLinks: [{ label: "GitHub", icon: "github", url: "https://github.com" }],
  navLinks: [
    { label: "瞬间", url: "/", external: false },
    { label: "归档", url: "/archive", external: false },
  ],
  footerText: "Powered by OnlyMoments & Cloudflare",
  icpText: "",
  icpUrl: "",
  commentsEnabled: true,
  commentsRequireApproval: false,
};

interface SiteContextValue {
  site: PublicSiteInfo;
  tags: TagSummary[];
  loading: boolean;
  refreshSite: () => Promise<void>;
  refreshTags: () => Promise<void>;
}

const SiteContext = createContext<SiteContextValue | null>(null);

export function SiteProvider({ children }: { children: ReactNode }) {
  const { syncServerDefaults } = useTheme();
  const [site, setSite] = useState<PublicSiteInfo>({
    initialized: true,
    settings: FALLBACK_SETTINGS,
    r2Enabled: false,
    totalMoments: 0,
    totalTags: 0,
    isAdmin: false,
  });
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSite = useCallback(async () => {
    try {
      const data = await api.getSite();
      setSite(data);
      syncServerDefaults(data.settings.defaultHue, data.settings.defaultTheme);
    } catch (e) {
      console.error("Failed to fetch site info:", e);
    } finally {
      setLoading(false);
    }
  }, [syncServerDefaults]);

  const refreshTags = useCallback(async () => {
    try {
      const res = await api.getTags();
      setTags(res.items);
    } catch (e) {
      console.error("Failed to fetch tags:", e);
    }
  }, []);

  useEffect(() => {
    void refreshSite();
    void refreshTags();
  }, [refreshSite, refreshTags]);

  useEffect(() => {
    document.title = `${site.settings.siteSubtitle} - ${site.settings.siteTitle}`;
  }, [site.settings.siteSubtitle, site.settings.siteTitle]);

  return (
    <SiteContext.Provider value={{ site, tags, loading, refreshSite, refreshTags }}>
      {children}
    </SiteContext.Provider>
  );
}

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSite must be used within SiteProvider");
  return ctx;
}
