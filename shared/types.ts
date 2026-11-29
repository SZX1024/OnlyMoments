export type MediaType = "image" | "video" | "audio";
export type Visibility = "public" | "private";
export type ThemeMode = "light" | "dark" | "system";
export type CommentStatus = "approved" | "pending";

export interface MomentMedia {
  id: string;
  type: MediaType;
  url: string;
  storageKey?: string | null;
  width?: number | null;
  height?: number | null;
  alt: string;
  sortOrder: number;
}

export interface TagSummary {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface MomentItem {
  id: string;
  content: string;
  visibility: Visibility;
  isPinned: boolean;
  allowComment: boolean;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  createdAt: number;
  updatedAt: number;
  tags: string[];
  media: MomentMedia[];
}

export interface CommentItem {
  id: string;
  momentId: string;
  parentId: string | null;
  authorName: string;
  authorEmailHash: string | null;
  authorUrl: string | null;
  isAdmin: boolean;
  content: string;
  status: CommentStatus;
  createdAt: number;
}

export interface AdminCommentItem extends CommentItem {
  momentExcerpt: string;
}

export interface SocialLink {
  label: string;
  icon: "github" | "bilibili" | "steam" | "mail" | "twitter" | "globe" | "rss";
  url: string;
}

export interface NavLink {
  label: string;
  url: string;
  external: boolean;
}

export interface SiteSettings {
  siteTitle: string;
  siteSubtitle: string;
  siteDescription: string;
  defaultHue: number;
  defaultTheme: ThemeMode;
  pageSize: number;
  bannerEnabled: boolean;
  bannerUrl: string;
  authorName: string;
  authorBio: string;
  authorAvatar: string;
  socialLinks: SocialLink[];
  navLinks: NavLink[];
  footerText: string;
  icpText: string;
  icpUrl: string;
  commentsEnabled: boolean;
  commentsRequireApproval: boolean;
}

export interface PublicSiteInfo {
  initialized: boolean;
  settings: SiteSettings;
  r2Enabled: boolean;
  totalMoments: number;
  totalTags: number;
  isAdmin: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface MediaLibraryItem {
  key: string;
  url: string;
  contentType: string;
  size: number;
  width: number | null;
  height: number | null;
  createdAt: number;
  refCount: number;
}

export interface HeatmapDay {
  date: string;
  count: number;
}

export interface ArchiveData {
  heatmap: HeatmapDay[];
  months: { month: string; count: number }[];
  totalPublic: number;
}

export interface AdminStats {
  publicMoments: number;
  privateMoments: number;
  totalLikes: number;
  approvedComments: number;
  pendingComments: number;
  mediaCount: number;
  mediaBytes: number;
  r2Enabled: boolean;
}

export interface ExportBackupV1 {
  version: 1;
  exportedAt: number;
  settings: SiteSettings;
  moments: Array<{
    id: string;
    content: string;
    visibility: Visibility;
    isPinned: boolean;
    allowComment: boolean;
    likeCount: number;
    commentCount: number;
    createdAt: number;
    updatedAt: number;
    tags: string[];
    media: Array<{
      id: string;
      type: MediaType;
      url: string;
      storageKey?: string | null;
      width?: number | null;
      height?: number | null;
      alt: string;
      sortOrder: number;
    }>;
  }>;
  comments: CommentItem[];
}
