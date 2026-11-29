import { KeyRound, LogOut, Plus, Save, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { NavLink, SiteSettings, SocialLink, ThemeMode } from "../../../shared/types";
import { ApiError, api } from "../../lib/api";
import { useSite } from "../../lib/site";

export function AdminSettingsPage() {
  const { site, refreshSite } = useSite();
  const navigate = useNavigate();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<SiteSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    api.getSettings().then(setForm).catch(console.error);
  }, []);

  if (!form) {
    return <div className="card-base p-6 text-sm text-50">正在加载设置...</div>;
  }

  const updateField = <K extends keyof SiteSettings>(key: K, val: SiteSettings[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const res = await api.uploadMedia(file);
      updateField("authorAvatar", res.url);
    } catch (err) {
      setMsg({ type: "err", text: err instanceof ApiError ? err.message : "头像上传失败" });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const saved = await api.saveSettings(form);
      setForm(saved);
      await refreshSite();
      setMsg({ type: "ok", text: "站点设置已保存" });
    } catch (err) {
      setMsg({ type: "err", text: err instanceof ApiError ? err.message : "保存失败" });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    if (!window.confirm("确定要使所有设备的管理员登录会话立即失效吗？")) return;
    await api.logout(true);
    await refreshSite();
    navigate("/admin/login", { replace: true });
  };

  const handleChangePassword = async () => {
    setPwMsg(null);
    if (!currentPassword || newPassword.length < 6) {
      setPwMsg({ type: "err", text: "请输入当前密码，且新密码至少 6 位" });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwMsg({ type: "err", text: "两次输入的新密码不一致" });
      return;
    }
    setChangingPw(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPwMsg({ type: "ok", text: "密码已更新（其他设备需重新登录）" });
    } catch (err) {
      setPwMsg({ type: "err", text: err instanceof ApiError ? err.message : "密码修改失败" });
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 onload-animation">
      {/* Basic & Appearance */}
      <div className="card-base p-5 md:p-6 space-y-4">
        <h1 className="text-xl font-bold text-90 pb-3 border-b border-dashed border-(--line-color)">
          站点与外观设置
        </h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-75 mb-1">站点标题</label>
            <input
              type="text"
              required
              value={form.siteTitle}
              onChange={(e) => updateField("siteTitle", e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-75 mb-1">动态页主标题</label>
            <input
              type="text"
              required
              value={form.siteSubtitle}
              onChange={(e) => updateField("siteSubtitle", e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-75 mb-1">站点简介 (SEO / RSS)</label>
          <input
            type="text"
            value={form.siteDescription}
            onChange={(e) => updateField("siteDescription", e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-75 mb-1.5">
              <span>默认主题色相 (--hue)</span>
              <span className="px-2 py-0.5 rounded bg-(--btn-regular-bg) text-(--btn-content)">
                {form.defaultHue}
              </span>
            </label>
            <input
              type="range"
              min={0}
              max={360}
              step={5}
              value={form.defaultHue}
              onChange={(e) => updateField("defaultHue", Number(e.target.value))}
              className="hue-slider"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-75 mb-1">默认明暗模式</label>
            <select
              value={form.defaultTheme}
              onChange={(e) => updateField("defaultTheme", e.target.value as ThemeMode)}
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            >
              <option value="system">跟随系统</option>
              <option value="light">亮色模式</option>
              <option value="dark">暗色模式</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-75 mb-1">每页显示条数</label>
            <input
              type="number"
              min={1}
              max={50}
              value={form.pageSize}
              onChange={(e) => updateField("pageSize", Number(e.target.value) || 10)}
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            />
          </div>
        </div>

        {/* Optional Banner */}
        <div className="pt-2 space-y-2">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-90 cursor-pointer">
            <input
              type="checkbox"
              checked={form.bannerEnabled}
              onChange={(e) => updateField("bannerEnabled", e.target.checked)}
              className="accent-(--primary)"
            />
            <span>启用顶部 Banner 横幅图</span>
          </label>
          {form.bannerEnabled && (
            <input
              type="text"
              value={form.bannerUrl}
              onChange={(e) => updateField("bannerUrl", e.target.value)}
              placeholder="Banner 图片地址 (https://... 或 /media/...)"
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            />
          )}
        </div>
      </div>

      {/* Author Profile */}
      <div className="card-base p-5 md:p-6 space-y-4">
        <h2 className="text-lg font-bold text-90 pb-3 border-b border-dashed border-(--line-color)">
          个人资料卡片
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-75 mb-1">博主昵称</label>
            <input
              type="text"
              required
              value={form.authorName}
              onChange={(e) => updateField("authorName", e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-75 mb-1">头像 URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.authorAvatar}
                onChange={(e) => updateField("authorAvatar", e.target.value)}
                placeholder="https://... 或上传"
                className="flex-1 h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
              />
              {site.r2Enabled && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="btn-regular h-10 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>上传</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-75 mb-1">个人简介</label>
          <input
            type="text"
            value={form.authorBio}
            onChange={(e) => updateField("authorBio", e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
          />
        </div>

        {/* Social Links */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-75">社交图标链接</span>
            <button
              type="button"
              onClick={() =>
                updateField("socialLinks", [
                  ...form.socialLinks,
                  { label: "GitHub", icon: "github", url: "https://github.com" },
                ])
              }
              className="btn-plain h-7 px-2 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 添加
            </button>
          </div>
          <div className="space-y-2">
            {form.socialLinks.map((s, idx) => (
              <div key={idx} className="grid grid-cols-[auto_1fr_auto] sm:flex sm:flex-nowrap items-center gap-2">
                <select
                  value={s.icon}
                  onChange={(e) => {
                    const next = [...form.socialLinks];
                    next[idx] = { ...s, icon: e.target.value as SocialLink["icon"] };
                    updateField("socialLinks", next);
                  }}
                  className="h-9 px-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-xs text-90"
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
                    const next = [...form.socialLinks];
                    next[idx] = { ...s, label: e.target.value };
                    updateField("socialLinks", next);
                  }}
                  placeholder="名称"
                  className="w-full sm:w-28 h-9 px-2.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-xs text-90"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateField(
                      "socialLinks",
                      form.socialLinks.filter((_, i) => i !== idx),
                    )
                  }
                  className="btn-plain h-9 w-9 rounded-lg flex items-center justify-center hover:text-red-500 cursor-pointer sm:order-last"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <input
                  type="text"
                  value={s.url}
                  onChange={(e) => {
                    const next = [...form.socialLinks];
                    next[idx] = { ...s, url: e.target.value };
                    updateField("socialLinks", next);
                  }}
                  placeholder="https://... 或 mailto:..."
                  className="col-span-3 sm:flex-1 h-9 px-2.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-xs text-90"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Nav, Footer & Comments */}
      <div className="card-base p-5 md:p-6 space-y-4">
        <h2 className="text-lg font-bold text-90 pb-3 border-b border-dashed border-(--line-color)">
          导航、页脚与评论
        </h2>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-75">顶部导航项</span>
            <button
              type="button"
              onClick={() =>
                updateField("navLinks", [
                  ...form.navLinks,
                  { label: "主站", url: "https://", external: true },
                ])
              }
              className="btn-plain h-7 px-2 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 添加
            </button>
          </div>
          {form.navLinks.map((n, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_auto_auto] sm:flex sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                value={n.label}
                onChange={(e) => {
                  const next = [...form.navLinks];
                  next[idx] = { ...n, label: e.target.value };
                  updateField("navLinks", next);
                }}
                placeholder="导航名称"
                className="w-full sm:w-28 h-9 px-2.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-xs text-90"
              />
              <label className="inline-flex items-center gap-1 text-xs text-75 cursor-pointer sm:order-2">
                <input
                  type="checkbox"
                  checked={n.external}
                  onChange={(e) => {
                    const next = [...form.navLinks];
                    next[idx] = { ...n, external: e.target.checked };
                    updateField("navLinks", next);
                  }}
                  className="accent-(--primary)"
                />
                外链
              </label>
              <button
                type="button"
                onClick={() =>
                  updateField(
                    "navLinks",
                    form.navLinks.filter((_, i) => i !== idx),
                  )
                }
                className="btn-plain h-9 w-9 rounded-lg flex items-center justify-center hover:text-red-500 cursor-pointer sm:order-3"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <input
                type="text"
                value={n.url}
                onChange={(e) => {
                  const next = [...form.navLinks];
                  next[idx] = { ...n, url: e.target.value } as NavLink;
                  updateField("navLinks", next);
                }}
                placeholder="/archive 或 https://..."
                className="col-span-3 sm:flex-1 h-9 px-2.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-xs text-90 sm:order-1"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-75 mb-1">页脚补充文案</label>
            <input
              type="text"
              value={form.footerText}
              onChange={(e) => updateField("footerText", e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-75 mb-1">备案号文字</label>
              <input
                type="text"
                value={form.icpText}
                onChange={(e) => updateField("icpText", e.target.value)}
                placeholder="可选"
                className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-75 mb-1">备案链接</label>
              <input
                type="text"
                value={form.icpUrl}
                onChange={(e) => updateField("icpUrl", e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-sm text-90"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="inline-flex items-center gap-2 text-sm text-90 cursor-pointer">
            <input
              type="checkbox"
              checked={form.commentsEnabled}
              onChange={(e) => updateField("commentsEnabled", e.target.checked)}
              className="accent-(--primary)"
            />
            <span>全站开启评论功能</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-90 cursor-pointer">
            <input
              type="checkbox"
              checked={form.commentsRequireApproval}
              onChange={(e) => updateField("commentsRequireApproval", e.target.checked)}
              className="accent-(--primary)"
            />
            <span>访客评论需先审核后展示</span>
          </label>
        </div>

        <div className="pt-4 border-t border-dashed border-(--line-color) flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleLogoutAll}
            className="btn-plain h-9 px-3 rounded-lg text-xs font-semibold text-red-500 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>使所有设备登录失效</span>
          </button>

          <div className="flex items-center gap-3">
            {msg && (
              <span className={`text-xs ${msg.type === "err" ? "text-red-500" : "text-(--primary)"}`}>
                {msg.text}
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-xl bg-(--primary) text-white text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "保存中..." : "保存全部设置"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Change Admin Password */}
      <div className="card-base p-5 md:p-6 space-y-4">
        <h2 className="text-lg font-bold text-90 pb-3 border-b border-dashed border-(--line-color) flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-(--primary)" />
          <span>修改管理员密码</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="当前密码"
            className="h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="新密码（至少 6 位）"
            className="h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90"
          />
          <input
            type="password"
            value={confirmNewPassword}
            onChange={(e) => setConfirmNewPassword(e.target.value)}
            placeholder="确认新密码"
            className="h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="text-xs">
            {pwMsg && (
              <span className={pwMsg.type === "err" ? "text-red-500" : "text-(--primary)"}>
                {pwMsg.text}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={changingPw}
            onClick={handleChangePassword}
            className="btn-regular h-9 px-4 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {changingPw ? "更新中..." : "更新密码"}
          </button>
        </div>
      </div>
    </form>
  );
}
