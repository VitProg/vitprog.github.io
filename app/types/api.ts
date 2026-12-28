import type { CvLocaleProjection, Locale, PortfolioPage, PortfolioPageSummary } from './content';

export interface AdminCvRevision {
  id: string;
  createdAt: string;
  actorEmail: string | null;
}

export interface AdminCvResponse {
  document: { revision: number; updatedAt: string };
  sources: Partial<Record<Locale, string>>;
  projections: Partial<Record<Locale, CvLocaleProjection>>;
  revisions: AdminCvRevision[];
}

export interface CvPreviewLink {
  locale: Locale;
  url: string;
}

export interface CvActionResponse {
  previewId?: string;
  previews?: CvPreviewLink[];
  changedBlockCount?: number;
  revision?: number;
  updatedAt?: string;
  cacheWarning?: string;
}

export interface CvEditorPreviewResponse {
  previewId: string;
  previews?: CvPreviewLink[];
  changedBlockCount?: number;
}

export interface CvEditorPublishResponse {
  revision: number;
  cacheWarning?: string;
}

export interface AdminRecommendationItem {
  avatarAssetId?: string;
  authorProfileUrl?: string;
  relationship?: string;
  id: string;
  authorName: string;
  authorRole: string | null;
  text: string;
  locale: Locale;
  linkedinUrl: string;
  date: string | null;
  visible: boolean;
  sortOrder: number;
  updatedAt: string;
  revision: number;
}

export interface AdminRecommendationListResponse {
  recommendations: AdminRecommendationItem[];
}

export interface AdminRecommendationActionResponse {
  ok: true;
  recommendation: AdminRecommendationItem;
}

export interface AdminPortfolioListResponse {
  pages: PortfolioPageSummary[];
}

export interface AdminIdentityResponse {
  email: string;
}

export interface CvPreviewResponse {
  projection: CvLocaleProjection;
  locale: Locale;
}

export interface AdminDashboardResponse {
  document: { revision: number; updatedAt: string };
}

export interface PortfolioRevisionSummary {
  id: string;
  createdAt: string;
  actorEmail: string;
}

export interface AdminPortfolioPageResponse {
  page: PortfolioPage;
  revisions: PortfolioRevisionSummary[];
}

export interface PortfolioAssetResponse {
  ok: true;
  id: string;
  mimeType: string;
  originalName: string;
  width: number;
  height: number;
  byteSize: number;
}
