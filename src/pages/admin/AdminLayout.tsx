import {
  Database,
  Download,
  ExternalLink,
  Image as ImageIcon,
  LogOut,
  MessageSquare,
  Moon,
  PenSquare,
  Settings,
  Sun,
} from "lucide-react";
import { useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { usePwa } from "../../lib/pwa";
import { useSite } from "../../lib/site";
import { useTheme } from "../../lib/theme";

const NAV_ITEMS = [
  { to: "/admin", end: true, label: "发布与动态", shortLabel: "发布", Icon: PenSquare },
  { to: "/admin/comments", end: false, label: "评论管理", shortLabel: "评论", Icon: MessageSquare },
  { to: "/admin/media", end: false, label: "媒体库", shortLabel: "媒体", Icon: ImageIcon },
  { to: "/admin/settings", end: false, label: "站点设置", shortLabel: "设置", Icon: Settings },
  { to: "/admin/backup", end: false, label: "数据备份", shortLabel: "备份", Icon: Database },
];

export function AdminLayout() {
  const { site, loading, refreshSite } = useSite();
  const { resolvedDark, setTheme } = useTheme();
  const { canInstall, isStandalone, promptInstall } = usePwa();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !site.initialized) {
      navigate("/setup", { replace: true });
      return;
    }
    if (!loading && !site.isAdmin) {
      navigate("/admin/login", { replace: true });
    }
  }, [loading, site.initialized, site.isAdmin, navigate]);

  if (loading || !site.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-50">
        正在验证登录状态...
      </div>
    );
  }

  const handleLogout = async () => {
    await api.logout(false);
    await refreshSite();
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 mx-auto w-full max-w-(--page-width) px-0 md:px-4 safe-top">
        <div className="card-base !rounded-t-none px-3 sm:px-4 h-14 md:h-[4.25rem] flex items-center justify-between gap-2 sm:gap-3 border-b border-(--line-divider)/60">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link to="/admin" className="font-bold text-base sm:text-lg text-(--primary) truncate">
              {site.settings.siteTitle}
            </Link>
            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-(--btn-regular-bg) text-(--btn-content) shrink-0">
              后台
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {canInstall && !isStandalone && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="btn-plain h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer"
                title="安装为 Web App"
                aria-label="安装为 Web App"
              >
                <Download className="w-4 h-4 text-(--primary)" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setTheme(resolvedDark ? "light" : "dark")}
              className="btn-plain h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer"
              title="切换亮暗模式"
              aria-label="切换亮暗模式"
            >
              {resolvedDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <Link
              to="/"
              className="btn-regular h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>前台</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-plain h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              aria-label="退出登录"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-(--page-width) px-2 md:px-4 mt-3 md:mt-4 flex-1 grid grid-cols-1 lg:grid-cols-[14.5rem_minmax(0,1fr)] gap-4 items-start pb-24 lg:pb-10">
        {/* Desktop Sidebar Nav */}
        <aside className="hidden lg:flex card-base p-2.5 flex-col gap-1 sticky top-[5.25rem]">
          {NAV_ITEMS.map(({ to, end, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `h-10 px-3 rounded-xl flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap transition ${
                  isActive ? "bg-(--primary) text-white" : "btn-plain text-75"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </aside>

        {/* Content */}
        <main className="min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="后台导航"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-(--card-bg) border-t border-(--line-divider) safe-bottom"
      >
        <div className="grid grid-cols-5 h-15 px-1">
          {NAV_ITEMS.map(({ to, end, shortLabel, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 rounded-xl mx-0.5 my-1 text-[11px] font-semibold transition ${
                  isActive ? "text-(--primary) bg-(--btn-regular-bg)" : "text-50"
                }`
              }
            >
              <Icon className="w-[1.15rem] h-[1.15rem]" />
              <span>{shortLabel}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
