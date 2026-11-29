import {
  CheckCircle2,
  KeyRound,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import type { SocialLink, ThemeMode } from "../../shared/types";
import { ApiError, api } from "../lib/api";
import { useSite } from "../lib/site";
import { useTheme } from "../lib/theme";

export function SetupPage() {
  const { site, loading, refreshSite, refreshTags } = useSite();
  const { hue, setHue, setTheme } = useTheme();
  const navigate = useNavigate();
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Security
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Step 2: Site & Theme
  const [siteTitle, setSiteTitle] = useState("OnlyMoments");
  const [siteSubtitle, setSiteSubtitle] = useState("瞬间");
  const [siteDescription, setSiteDescription] = useState("记录生活里的每一个闪光瞬间");
  const [defaultHue, setDefaultHue] = useState(hue);
  const [defaultTheme, setDefaultTheme] = useState<ThemeMode>("system");
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [commentsRequireApproval, setCommentsRequireApproval] = useState(false);

  // Step 3: Profile
  const [authorName, setAuthorName] = useState("");
  const [authorBio, setAuthorBio] = useState("");
  const [authorAvatar, setAuthorAvatar] = useState("");
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!loading && site.initialized) {
    return <Navigate to="/" replace />;
  }

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    setError("");
    try {
      const res = await api.uploadSetupAvatar(file);
      setAuthorAvatar(res.url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "头像上传失败");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleNextFromStep1 = () => {
    setError("");
    if (password.length < 6) {
      setError("管理员密码至少需要 6 位字符");
      return;
    }
    if (password !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setError("");
    if (!siteTitle.trim() || !siteSubtitle.trim()) {
      setError("请填写站点名称与主标题");
      return;
    }
    setStep(3);
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!authorName.trim()) {
      setError("请填写博主昵称");
      return;
    }
    setSubmitting(true);
    try {
      await api.completeSetup({
        password,
        siteTitle: siteTitle.trim(),
        siteSubtitle: siteSubtitle.trim(),
        siteDescription: siteDescription.trim(),
        defaultHue,
        defaultTheme,
        authorName: authorName.trim(),
        authorBio: authorBio.trim(),
        authorAvatar: authorAvatar.trim(),
        socialLinks: socialLinks.filter((s) => s.label.trim() && s.url.trim()),
        commentsEnabled,
        commentsRequireApproval,
      });
      setTheme(defaultTheme);
      setHue(defaultHue);
      await Promise.all([refreshSite(), refreshTags()]);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "初始化提交失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  const stepsMeta = [
    { num: 1 as const, label: "管理员密码", Icon: KeyRound },
    { num: 2 as const, label: "站点与外观", Icon: Palette },
    { num: 3 as const, label: "个人资料", Icon: User },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center px-3 py-8 sm:py-12">
      <div className="card-base w-full max-w-2xl p-5 sm:p-8 onload-animation space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto h-13 w-13 rounded-2xl bg-(--btn-regular-bg) text-(--primary) flex items-center justify-center">
            <Sparkles className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-90">欢迎使用 OnlyMoments</h1>
          <p className="text-sm text-50">
            首次访问初始化配置向导 · 完成后即可开始发布动态
          </p>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2">
          {stepsMeta.map(({ num, label, Icon }) => {
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => {
                  if (num < step) setStep(num);
                }}
                className={`p-2.5 sm:px-3 sm:py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold transition ${
                  active
                    ? "bg-(--primary) text-white"
                    : done
                      ? "bg-(--btn-regular-bg) text-(--btn-content) cursor-pointer"
                      : "bg-black/[0.03] dark:bg-white/[0.04] text-50"
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Icon className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleComplete} className="space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-75 mb-1.5">
                  设置管理员密码 *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="至少 6 位字符（将使用 PBKDF2-SHA256 加盐哈希存储）"
                  className="w-full h-11 px-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90 focus:outline-none focus:border-(--primary)"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-75 mb-1.5">
                  确认管理员密码 *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入密码"
                  className="w-full h-11 px-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90 focus:outline-none focus:border-(--primary)"
                />
              </div>

              <div className="p-3 rounded-xl bg-(--btn-plain-bg-hover) text-xs text-50 leading-relaxed">
                系统已连接 D1 数据库{site.r2Enabled ? "与 Cloudflare R2 存储桶" : ""}。初始化时将自动在服务端生成独立的会话签名密钥与防刷盐值。
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-75 mb-1">站点名称 *</label>
                  <input
                    type="text"
                    required
                    value={siteTitle}
                    onChange={(e) => setSiteTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-75 mb-1">动态页主标题 *</label>
                  <input
                    type="text"
                    required
                    value={siteSubtitle}
                    onChange={(e) => setSiteSubtitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-75 mb-1">站点简介</label>
                <input
                  type="text"
                  value={siteDescription}
                  onChange={(e) => setSiteDescription(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center justify-between text-xs font-semibold text-75 mb-1.5">
                    <span>主题色相（拖动实时预览）</span>
                    <span className="px-2 py-0.5 rounded bg-(--btn-regular-bg) text-(--btn-content)">
                      {defaultHue}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={defaultHue}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDefaultHue(val);
                      setHue(val);
                    }}
                    className="hue-slider"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-75 mb-1">默认明暗模式</label>
                  <select
                    value={defaultTheme}
                    onChange={(e) => {
                      const m = e.target.value as ThemeMode;
                      setDefaultTheme(m);
                      setTheme(m);
                    }}
                    className="w-full h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                  >
                    <option value="system">跟随系统</option>
                    <option value="light">亮色模式</option>
                    <option value="dark">暗色模式</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-90 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={commentsEnabled}
                    onChange={(e) => setCommentsEnabled(e.target.checked)}
                    className="accent-(--primary)"
                  />
                  <span>开启评论功能</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-90 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={commentsRequireApproval}
                    onChange={(e) => setCommentsRequireApproval(e.target.checked)}
                    className="accent-(--primary)"
                  />
                  <span>访客评论需先审核</span>
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-75 mb-1">博主昵称 *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="例如：SZX10246"
                    className="w-full h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-75 mb-1">
                    头像 URL{site.r2Enabled ? " 或直传到 R2" : ""}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={authorAvatar}
                      onChange={(e) => setAuthorAvatar(e.target.value)}
                      placeholder="https://... 或右侧上传"
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                    />
                    {site.r2Enabled && (
                      <>
                        <input
                          ref={avatarFileRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                        />
                        <button
                          type="button"
                          disabled={uploadingAvatar}
                          onClick={() => avatarFileRef.current?.click()}
                          className="btn-regular h-10 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingAvatar ? "上传中" : "上传"}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-75 mb-1">个性签名</label>
                <input
                  type="text"
                  value={authorBio}
                  onChange={(e) => setAuthorBio(e.target.value)}
                  placeholder="一句话介绍自己"
                  className="w-full h-10 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-base sm:text-sm text-90"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-75">社交链接（可选，后续也可在后台修改）</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSocialLinks((prev) => [
                        ...prev,
                        { label: "GitHub", icon: "github", url: "https://github.com/" },
                      ])
                    }
                    className="btn-plain h-7 px-2 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加
                  </button>
                </div>

                {socialLinks.map((s, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[auto_1fr_auto] sm:flex sm:flex-nowrap items-center gap-2"
                  >
                    <select
                      value={s.icon}
                      onChange={(e) => {
                        const next = [...socialLinks];
                        next[idx] = { ...s, icon: e.target.value as SocialLink["icon"] };
                        setSocialLinks(next);
                      }}
                      className="h-9 px-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-xs text-90"
                    >
                      <option value="github">GitHub</option>
                      <option value="bilibili">Bilibili</option>
                      <option value="steam">Steam</option>
                      <option value="twitter">X / Twitter</option>
                      <option value="mail">Email</option>
                      <option value="rss">RSS</option>
                      <option value="globe">网站</option>
                    </select>
                    <input
                      type="text"
                      value={s.label}
                      onChange={(e) => {
                        const next = [...socialLinks];
                        next[idx] = { ...s, label: e.target.value };
                        setSocialLinks(next);
                      }}
                      placeholder="名称"
                      className="w-full sm:w-28 h-9 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-xs text-90"
                    />
                    <button
                      type="button"
                      onClick={() => setSocialLinks((prev) => prev.filter((_, i) => i !== idx))}
                      className="btn-plain h-9 w-9 rounded-lg flex items-center justify-center hover:text-red-500 cursor-pointer sm:order-last"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      value={s.url}
                      onChange={(e) => {
                        const next = [...socialLinks];
                        next[idx] = { ...s, url: e.target.value };
                        setSocialLinks(next);
                      }}
                      placeholder="https://..."
                      className="col-span-3 sm:flex-1 h-9 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-xs text-90"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 text-red-500 text-sm">
              {error}
            </div>
          )}

          <div className="pt-3 border-t border-dashed border-(--line-color) flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep((s) => (s === 3 ? 2 : 1));
                }}
                className="btn-plain h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer"
              >
                上一步
              </button>
            ) : (
              <div />
            )}

            {step === 1 ? (
              <button
                type="button"
                onClick={handleNextFromStep1}
                className="h-10 px-5 rounded-xl bg-(--primary) text-white text-sm font-semibold hover:opacity-90 transition cursor-pointer"
              >
                下一步
              </button>
            ) : step === 2 ? (
              <button
                type="button"
                onClick={handleNextFromStep2}
                className="h-10 px-5 rounded-xl bg-(--primary) text-white text-sm font-semibold hover:opacity-90 transition cursor-pointer"
              >
                下一步
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="h-10 px-6 rounded-xl bg-(--primary) text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "正在初始化..." : "完成配置并进入后台"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
