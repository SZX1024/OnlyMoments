import { ArrowLeft, KeyRound, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError, api } from "../../lib/api";
import { useSite } from "../../lib/site";

export function AdminLoginPage() {
  const { site, loading, refreshSite } = useSite();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (site.isAdmin) {
      navigate("/admin", { replace: true });
    }
  }, [site.isAdmin, navigate]);

  if (!loading && !site.initialized) {
    return <Navigate to="/setup" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    setError("");

    try {
      await api.login(password);
      await refreshSite();
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "登录失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="card-base w-full max-w-md p-7 sm:p-8 onload-animation">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="h-14 w-14 rounded-2xl bg-(--btn-regular-bg) text-(--primary) flex items-center justify-center mb-3">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-90">管理后台登录</h1>
          <p className="text-sm text-50 mt-1">{site.settings.siteTitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-password" className="block text-sm font-semibold text-75 mb-1.5">
              管理员密码
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-password"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入 ADMIN_PASSWORD"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-90 placeholder:text-50 focus:outline-none focus:border-(--primary)"
              />
            </div>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 text-red-500 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-(--primary) text-white font-semibold hover:opacity-90 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "验证中..." : "登录后台"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-dashed border-(--line-color) text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-50 hover:text-(--primary) transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回前台首页</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
