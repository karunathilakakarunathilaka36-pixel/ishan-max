function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
    })
    .replace(/&#([0-9]+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Raw 11-character YouTube video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  // Extract a YouTube URL even if surrounded by song title text or share copy
  const embeddedUrlMatch = trimmed.match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s]+/i,
  );
  const candidate = embeddedUrlMatch ? embeddedUrlMatch[0] : trimmed;

  try {
    const normalized = candidate.startsWith('http') ? candidate : `https://${candidate}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'music.youtube.com') {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }
      const segments = url.pathname.split('/').filter(Boolean);
      const markerIndex = segments.findIndex((s) =>
        ['embed', 'shorts', 'live', 'v'].includes(s),
      );
      if (markerIndex !== -1 && segments[markerIndex + 1]) {
        const id = segments[markerIndex + 1];
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function isPlaceholderYouTubeTitle(title?: string, videoId?: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^youtube track\s*\(/i.test(clean)) return true;
  if (/^youtube$/i.test(clean)) return true;
  if (/^untitled/i.test(clean)) return true;
  if (videoId) {
    const lowerClean = clean.toLowerCase();
    const lowerId = videoId.trim().toLowerCase();
    if (lowerClean === lowerId || lowerClean.includes(`(${lowerId})`)) {
      return true;
    }
  }
  // Looks like a bare 11-char YouTube ID with no spaces
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return true;
  return false;
}

export interface YouTubeMetadataResult {
  videoId: string;
  title: string;
  artist: string;
  artwork: string;
  resolved: boolean;
}

async function fetchJsonMetadata(
  url: string,
  videoId: string,
): Promise<YouTubeMetadataResult | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      title?: string;
      artist?: string;
      author_name?: string;
      artwork?: string;
      thumbnail_url?: string;
      error?: string;
    };
    if (data.error) return null;
    const rawTitle = data.title ? decodeHtmlEntities(data.title).trim() : '';
    if (isPlaceholderYouTubeTitle(rawTitle, videoId)) return null;
    const rawArtist = data.artist || data.author_name || 'YouTube';
    return {
      videoId,
      title: rawTitle,
      artist: decodeHtmlEntities(rawArtist).trim() || 'YouTube',
      artwork: data.artwork || data.thumbnail_url || getYouTubeThumbnailUrl(videoId),
      resolved: true,
    };
  } catch {
    return null;
  }
}

export async function fetchYouTubeMetadata(videoId: string): Promise<YouTubeMetadataResult> {
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

  // 1. Server-side resolver (official oEmbed -> noembed -> watch page meta tags)
  const fromServer = await fetchJsonMetadata(
    `/api/youtube/oembed?id=${encodeURIComponent(videoId)}`,
    videoId,
  );
  if (fromServer) return fromServer;

  // 2. Direct browser official YouTube oEmbed fallback
  const fromDirectOembed = await fetchJsonMetadata(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    videoId,
  );
  if (fromDirectOembed) return fromDirectOembed;

  // 3. Direct browser noembed.com fallback
  const fromNoembed = await fetchJsonMetadata(
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
    videoId,
  );
  if (fromNoembed) return fromNoembed;

  return {
    videoId,
    title: `Loading title…`,
    artist: 'YouTube',
    artwork: getYouTubeThumbnailUrl(videoId),
    resolved: false,
  };
}
