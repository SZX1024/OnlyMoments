import {
  Download,
  Home,
  Laptop,
  Menu,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { MomentItem, ThemeMode } from "../../shared/types";
import { api } from "../lib/api";
import { usePwa } from "../lib/pwa";
import { useSite } from "../lib/site";
import { useTheme } from "../lib/theme";
import { formatMomentDate } from "../lib/time";

function stripExcerpt(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#>*_`[\]()!-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function Navbar() {
  const { site } = useSite();
  const { theme, resolvedDark, setTheme, hue, defaultHue, setHue, resetHue } = useTheme();
  const { canInstall, isStandalone, isIos, promptInstall } = usePwa();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<MomentItem[]>([]);
  const [searching, setSearching] = useState(false);

  const [showHuePanel, setShowHuePanel] = useState(false);
  const [showThemePanel, setShowThemePanel] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (hueRef.current && !hueRef.current.contains(target)) {
        setShowHuePanel(false);
      }
      if (themeRef.current && !themeRef.current.contains(target)) {
        setShowThemePanel(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.getMoments({ q: trimmed, pageSize: 6 });
        setSearchResults(res.items);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [query]);

  const handleInstallClick = async () => {
    const res = await promptInstall();
    if (res === "ios-hint") {
      setShowIosHint((v) => !v);
    } else if (res === "accepted") {
      setShowMobileNav(false);
      setShowHuePanel(false);
    }
  };

  const showInstallAction = !isStandalone && (canInstall || isIos);

  const themeOptions: { mode: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { mode: "light", label: "亮色", Icon: Sun },
    { mode: "dark", label: "暗色", Icon: Moon },
    { mode: "system", label: "系统", Icon: Laptop },
  ];

  return (
    <header className="sticky top-0 z-40 mx-auto w-full max-w-(--page-width) px-0 md:px-4 safe-top">
      <div className="card-base !rounded-t-none px-3 sm:px-4 h-14 md:h-[4.5rem] flex items-center justify-between gap-2 sm:gap-3 border-b border-(--line-divider)/60">
        {/* Left: Brand */}
        <Link
          to="/"
          className="btn-plain h-10 md:h-[3rem] px-2.5 sm:px-3.5 rounded-lg flex items-center gap-2 font-bold shrink-0 min-w-0"
        >
          <Home className="w-5 h-5 text-(--primary) shrink-0" />
          <span className="text-[1rem] md:text-[1.05rem] text-(--primary) truncate max-w-[9.5rem] sm:max-w-none">
            {site.settings.siteTitle}
          </span>
        </Link>

        {/* Center: Nav Links */}
        <nav className="hidden md:flex items-center gap-1">
          {site.settings.navLinks.map((item) =>
            item.external || /^https?:\/\//i.test(item.url) ? (
              <a
                key={item.label + item.url}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-plain h-11 px-4 rounded-lg flex items-center font-semibold text-[0.95rem]"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label + item.url}
                to={item.url}
                className="btn-plain h-11 px-4 rounded-lg flex items-center font-semibold text-[0.95rem]"
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>

        {/* Right: Search + Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Expandable Search Bar */}
          <div ref={searchRef} className="relative hidden sm:block">
            <div
              className={`flex items-center h-10 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] px-3 transition-all duration-200 ${
                searchFocused || query ? "w-52 lg:w-64 ring-1 ring-(--primary)/40" : "w-36 lg:w-40"
              }`}
            >
              <Search className="w-4 h-4 text-50 shrink-0 mr-2" />
              <input
                type="text"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && query.trim()) {
                    setSearchFocused(false);
                    navigate(`/?q=${encodeURIComponent(query.trim())}`);
                  }
                  if (e.key === "Escape") {
                    setSearchFocused(false);
                  }
                }}
                placeholder="搜索动态..."
                className="w-full bg-transparent text-sm text-90 placeholder:text-50 focus:outline-none"
                aria-label="搜索动态"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSearchResults([]);
                  }}
                  className="text-50 hover:text-90 ml-1"
                  aria-label="清除搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Search Dropdown */}
            {searchFocused && query.trim() && (
              <div className="float-panel absolute right-0 top-12 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] p-2 max-h-[26rem] overflow-y-auto z-50">
                <div className="px-2.5 py-1.5 text-xs text-50 flex items-center justify-between">
                  <span>{searching ? "正在搜索..." : `匹配到 ${searchResults.length} 条结果`}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      navigate(`/?q=${encodeURIComponent(query.trim())}`);
                    }}
                    className="text-(--primary) hover:underline"
                  >
                    在列表查看全部
                  </button>
                </div>
                {!searching && searchResults.length === 0 ? (
                  <div className="py-6 text-center text-sm text-50">未找到相关瞬间</div>
                ) : (
                  <div className="space-y-1">
                    {searchResults.map((item) => (
                      <Link
                        key={item.id}
                        to={`/m/${item.id}`}
                        onClick={() => setSearchFocused(false)}
                        className="block p-2.5 rounded-xl hover:bg-(--btn-plain-bg-hover) transition"
                      >
                        <div className="flex items-center justify-between text-xs text-50 mb-1">
                          <span className="font-semibold text-(--primary)">
                            {site.settings.authorName}
                          </span>
                          <span>{formatMomentDate(item.createdAt)}</span>
                        </div>
                        <p className="text-sm text-75 line-clamp-2">
                          {stripExcerpt(item.content) || "[媒体动态]"}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Hue Display Settings Popover */}
          <div ref={hueRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowHuePanel((v) => !v);
                setShowThemePanel(false);
              }}
              className="btn-plain h-10 w-10 rounded-lg flex items-center justify-center cursor-pointer"
              aria-label="显示设置"
              title="主题色设置"
            >
              <Palette className="w-[1.15rem] h-[1.15rem]" />
            </button>

            {showHuePanel && (
              <div className="float-panel absolute right-0 top-12 w-72 max-w-[calc(100vw-1.5rem)] p-4 z-50">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-1 h-4 rounded-md bg-(--primary)" />
                    <span className="font-bold text-sm text-90">主题色彩</span>
                    {hue !== defaultHue && (
                      <button
                        type="button"
                        onClick={resetHue}
                        className="btn-regular h-6 w-6 rounded-md flex items-center justify-center cursor-pointer"
                        title="重置为默认值"
                        aria-label="重置主题色"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-(--btn-regular-bg) text-(--btn-content)">
                    {hue}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={hue}
                  onChange={(e) => setHue(Number(e.target.value))}
                  className="hue-slider"
                  aria-label="色相滑块"
                />
                <div className="mt-2 flex justify-between text-[11px] text-50">
                  <span>0</span>
                  <span>默认 {defaultHue}</span>
                  <span>360</span>
                </div>

                {showInstallAction && (
                  <div className="mt-3 pt-3 border-t border-dashed border-(--line-color)">
                    <button
                      type="button"
                      onClick={handleInstallClick}
                      className="btn-regular w-full h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>安装为桌面 / 手机应用</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Light / Dark / System Switcher */}
          <div ref={themeRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowThemePanel((v) => !v);
                setShowHuePanel(false);
              }}
              className="btn-plain h-10 w-10 rounded-lg flex items-center justify-center cursor-pointer"
              aria-label="亮暗模式"
              title="切换亮暗模式"
            >
              {resolvedDark ? (
                <Moon className="w-[1.15rem] h-[1.15rem]" />
              ) : (
                <Sun className="w-[1.15rem] h-[1.15rem]" />
              )}
            </button>

            {showThemePanel && (
              <div className="float-panel absolute right-0 top-12 w-36 max-w-[calc(100vw-1.5rem)] p-1.5 z-50 space-y-1">
                {themeOptions.map(({ mode, label, Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setTheme(mode);
                      setShowThemePanel(false);
                    }}
                    className={`w-full px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition cursor-pointer ${
                      theme === mode
                        ? "bg-(--btn-regular-bg) text-(--btn-content) font-semibold"
                        : "btn-plain"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Admin Entry */}
          <Link
            to={site.isAdmin ? "/admin" : "/admin/login"}
            className="btn-plain h-10 w-10 rounded-lg flex items-center justify-center"
            title={site.isAdmin ? "进入管理后台" : "管理员登录"}
            aria-label="管理后台"
          >
            <Settings className="w-[1.1rem] h-[1.1rem]" />
          </Link>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setShowMobileNav((v) => !v)}
            className="btn-plain md:hidden h-10 w-10 rounded-lg flex items-center justify-center cursor-pointer"
            aria-label="打开导航菜单"
          >
            {showMobileNav ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {showMobileNav && (
        <div className="float-panel md:hidden mt-2 mx-2 p-3 space-y-2">
          <div className="flex items-center h-10 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] px-3">
            <Search className="w-4 h-4 text-50 mr-2 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && query.trim()) {
                  setShowMobileNav(false);
                  navigate(`/?q=${encodeURIComponent(query.trim())}`);
                }
              }}
              placeholder="搜索动态后回车..."
              className="w-full bg-transparent text-base sm:text-sm text-90 placeholder:text-50 focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            {site.settings.navLinks.map((item) =>
              item.external || /^https?:\/\//i.test(item.url) ? (
                <a
                  key={item.label + item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowMobileNav(false)}
                  className="btn-plain px-3 py-2.5 rounded-lg text-sm font-semibold"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label + item.url}
                  to={item.url}
                  onClick={() => setShowMobileNav(false)}
                  className="btn-plain px-3 py-2.5 rounded-lg text-sm font-semibold"
                >
                  {item.label}
                </Link>
              ),
            )}
          </div>

          {showInstallAction && (
            <div className="pt-2 border-t border-dashed border-(--line-color) space-y-2">
              <button
                type="button"
                onClick={handleInstallClick}
                className="btn-regular w-full h-10 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>安装为手机 Web App</span>
              </button>
              {showIosHint && (
                <p className="text-xs text-50 text-center leading-relaxed px-2">
                  Safari 请点击底部「分享」图标，然后选择「添加到主屏幕」即可像原生 App 一样使用。
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {showIosHint && !showMobileNav && (
        <div className="float-panel mt-2 mx-2 p-3 text-xs text-75 flex items-center justify-between gap-2">
          <span>iOS Safari：点击底部分享图标 →「添加到主屏幕」即可安装。</span>
          <button
            type="button"
            onClick={() => setShowIosHint(false)}
            className="text-50 hover:text-90 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </header>
  );
}
