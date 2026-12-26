import { env, isGoogleOAuthConfigured } from '../config/env.js';
import { hashPayload } from '../utils/crypto.js';
import type { YouTubeUploadRecord } from './stateStore.js';

export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];

export const YOUTUBE_QUOTA_COSTS: Record<string, number> = {
  'channels.list': 1,
  'playlists.list': 1,
  'playlists.insert': 50,
  'playlistItems.insert': 50,
  'videos.insert': 1600,
  'videos.update': 50,
  'thumbnails.set': 50,
  'search.list': 100,
  'analytics.reports.query': 0, // YouTube Analytics API uses separate request quotas
};

export interface ApiCapabilities {
  oauthConfigured: boolean;
  dataApiV3: {
    available: boolean;
    features: { name: string; status: 'supported' | 'requires_oauth' | 'unavailable'; note: string }[];
  };
  analyticsApiV2: {
    available: boolean;
    note: string;
  };
  dailyQuotaLimit: number;
}

export function getApiCapabilities(): ApiCapabilities {
  const oauthConfigured = isGoogleOAuthConfigured();
  return {
    oauthConfigured,
    dataApiV3: {
      available: oauthConfigured,
      features: [
        {
          name: 'Channel Sync & Metadata',
          status: oauthConfigured ? 'supported' : 'requires_oauth',
          note: 'Uses official channels.list endpoint (1 quota unit).',
        },
        {
          name: 'Approval-Gated Video Upload',
          status: oauthConfigured ? 'supported' : 'requires_oauth',
          note: 'Uses official videos.insert endpoint (1,600 quota units). Requires explicit user approval.',
        },
        {
          name: 'Playlists Management',
          status: oauthConfigured ? 'supported' : 'requires_oauth',
          note: 'Uses official playlists.list and playlists.insert endpoints.',
        },
        {
          name: 'Video Scheduling (publishAt)',
          status: oauthConfigured ? 'supported' : 'requires_oauth',
          note: 'Supported for private videos via status.publishAt in videos.insert/update.',
        },
        {
          name: 'Community Posts',
          status: 'unavailable',
          note: 'Official YouTube Data API v3 does not expose a public endpoint for creating Community Posts. Manage Community Posts directly in YouTube Studio.',
        },
      ],
    },
    analyticsApiV2: {
      available: oauthConfigured,
      note: oauthConfigured
        ? 'Official YouTube Analytics API v2 ready for views, watch time, retention, and Shorts metrics.'
        : 'Connect Google OAuth 2.0 to fetch real YouTube Analytics data. No mock analytics are displayed as real data.',
    },
    dailyQuotaLimit: env.youtubeDailyQuotaLimit,
  };
}

export function buildGoogleOAuthUrl(state: string): string | null {
  if (!isGoogleOAuthConfigured()) return null;
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleRedirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: YOUTUBE_SCOPES.join(' '),
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function computeUploadApprovalHash(upload: Pick<
  YouTubeUploadRecord,
  'title' | 'description' | 'tags' | 'categoryId' | 'privacyStatus' | 'scheduledPublishAt'
>): string {
  return hashPayload({
    title: upload.title,
    description: upload.description,
    tags: [...upload.tags].sort(),
    categoryId: upload.categoryId,
    privacyStatus: upload.privacyStatus,
    scheduledPublishAt: upload.scheduledPublishAt ?? null,
  });
}

export function verifyUploadApproval(upload: YouTubeUploadRecord): { ok: boolean; reason?: string } {
  if (upload.approvalStatus !== 'approved' || !upload.approvedByUserAt) {
    return { ok: false, reason: 'Upload blocked: explicit user approval is required before publishing.' };
  }
  const currentHash = computeUploadApprovalHash(upload);
  if (upload.approvedPayloadHash !== currentHash) {
    return {
      ok: false,
      reason: 'Upload blocked: metadata changed after approval. Please review and re-approve before publishing.',
    };
  }
  return { ok: true };
}
