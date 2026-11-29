import type {
  AdminCommentItem,
  AdminStats,
  ArchiveData,
  CommentItem,
  ExportBackupV1,
  MediaLibraryItem,
  MediaType,
  MomentItem,
  PaginatedResponse,
  PublicSiteInfo,
  SiteSettings,
  SocialLink,
  TagSummary,
  ThemeMode,
  Visibility,
} from "../../shared/types";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    let errMsg = `请求失败 (${res.status})`;
    let code: string | undefined;
    try {
      const data = (await res.json()) as { error?: string; code?: string };
      if (data.error) errMsg = data.error;
      if (data.code) code = data.code;
    } catch {
      // ignore non-json
    }
    throw new ApiError(errMsg, res.status, code);
  }

  return (await res.json()) as T;
}

export const api = {
  // Public
  getSite: () => request<PublicSiteInfo>("/api/site"),
  getMoments: (params: {
    page?: number;
    pageSize?: number;
    tag?: string;
    q?: string;
    visibility?: "public" | "private" | "all";
  }) => {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.pageSize) sp.set("pageSize", String(params.pageSize));
    if (params.tag) sp.set("tag", params.tag);
    if (params.q) sp.set("q", params.q);
    if (params.visibility) sp.set("visibility", params.visibility);
    return request<PaginatedResponse<MomentItem>>(`/api/moments?${sp.toString()}`);
  },
  getMoment: (id: string) => request<MomentItem>(`/api/moments/${encodeURIComponent(id)}`),
  toggleLike: (id: string) =>
    request<{ liked: boolean; likeCount: number }>(`/api/moments/${encodeURIComponent(id)}/like`, {
      method: "POST",
    }),
  getTags: () => request<{ items: TagSummary[] }>("/api/tags"),
  getArchive: () => request<ArchiveData>("/api/archive"),
  getComments: (momentId: string) =>
    request<{ items: CommentItem[] }>(`/api/moments/${encodeURIComponent(momentId)}/comments`),
  createComment: (
    momentId: string,
    payload: {
      authorName?: string;
      authorEmail?: string;
      authorUrl?: string;
      content: string;
      parentId?: string | null;
    },
  ) =>
    request<CommentItem>(`/api/moments/${encodeURIComponent(momentId)}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Auth
  login: (password: string) =>
    request<{ ok: boolean; isAdmin: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  logout: (allDevices = false) =>
    request<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({ allDevices }),
    }),
  me: () => request<{ isAdmin: boolean; r2Enabled: boolean }>("/api/auth/me"),

  // Admin
  getAdminStats: () => request<AdminStats>("/api/admin/stats"),
  createMoment: (payload: {
    content: string;
    visibility: Visibility;
    isPinned: boolean;
    allowComment: boolean;
    tags: string[];
    media: Array<{
      type: MediaType;
      url: string;
      storageKey?: string | null;
      width?: number | null;
      height?: number | null;
      alt?: string;
      sortOrder?: number;
    }>;
    createdAt?: number;
  }) =>
    request<MomentItem>("/api/admin/moments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateMoment: (
    id: string,
    payload: {
      content: string;
      visibility: Visibility;
      isPinned: boolean;
      allowComment: boolean;
      tags: string[];
      media: Array<{
        id?: string;
        type: MediaType;
        url: string;
        storageKey?: string | null;
        width?: number | null;
        height?: number | null;
        alt?: string;
        sortOrder?: number;
      }>;
      createdAt?: number;
    },
  ) =>
    request<MomentItem>(`/api/admin/moments/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  patchMoment: (
    id: string,
    patch: { visibility?: Visibility; isPinned?: boolean; allowComment?: boolean },
  ) =>
    request<MomentItem>(`/api/admin/moments/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteMoment: (id: string, deleteMedia = false) =>
    request<{ ok: boolean }>(
      `/api/admin/moments/${encodeURIComponent(id)}?deleteMedia=${deleteMedia ? "1" : "0"}`,
      { method: "DELETE" },
    ),

  getAdminComments: (params: { status?: string; page?: number }) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set("status", params.status);
    if (params.page) sp.set("page", String(params.page));
    return request<PaginatedResponse<AdminCommentItem>>(`/api/admin/comments?${sp.toString()}`);
  },
  updateCommentStatus: (id: string, status: "approved" | "pending") =>
    request<{ ok: boolean; status: "approved" | "pending" }>(
      `/api/admin/comments/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      },
    ),
  deleteComment: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/comments/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  getAdminMedia: () => request<{ items: MediaLibraryItem[]; r2Enabled: boolean }>("/api/admin/media"),
  uploadMedia: (file: File, dims?: { width?: number; height?: number }) => {
    const form = new FormData();
    form.append("file", file);
    if (dims?.width) form.append("width", String(dims.width));
    if (dims?.height) form.append("height", String(dims.height));
    return request<{
      key: string;
      url: string;
      type: MediaType;
      contentType: string;
      size: number;
      width: number | null;
      height: number | null;
    }>("/api/admin/media/upload", {
      method: "POST",
      body: form,
    });
  },
  deleteMedia: (key: string) =>
    request<{ ok: boolean }>(`/api/admin/media/${encodeURI(key)}`, {
      method: "DELETE",
    }),

  getSettings: () => request<SiteSettings>("/api/admin/settings"),
  saveSettings: (settings: SiteSettings) =>
    request<SiteSettings>("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>("/api/admin/password", {
      method: "PUT",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // First-run Setup Wizard
  setupStatus: () => request<{ initialized: boolean; r2Enabled: boolean }>("/api/setup/status"),
  uploadSetupAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ key: string; url: string }>("/api/setup/upload-avatar", {
      method: "POST",
      body: form,
    });
  },
  completeSetup: (payload: {
    password: string;
    siteTitle: string;
    siteSubtitle: string;
    siteDescription: string;
    defaultHue: number;
    defaultTheme: ThemeMode;
    authorName: string;
    authorBio: string;
    authorAvatar: string;
    socialLinks: SocialLink[];
    commentsEnabled: boolean;
    commentsRequireApproval: boolean;
  }) =>
    request<{ ok: boolean; initialized: boolean; isAdmin: boolean }>("/api/setup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  importBackup: (data: ExportBackupV1 & { importSettings?: boolean; overwrite?: boolean }) =>
    request<{
      ok: boolean;
      importedMoments: number;
      skippedMoments: number;
      importedComments: number;
    }>("/api/admin/import", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};
