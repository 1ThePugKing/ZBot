const GIPHY_SEARCH_URL = 'https://api.giphy.com/v1/gifs/search';

export function extractGifDirective(content) {
  const match = String(content || '').match(/\[\[GIF:\s*(.{1,100}?)\s*\]\]/i);
  if (!match) return { text: String(content || '').trim(), query: null };

  return {
    text: String(content || '').replace(match[0], '').trim(),
    query: match[1].trim(),
  };
}

export function isGifSearchConfigured() {
  return Boolean(process.env.GIPHY_API_KEY?.trim());
}

export async function searchGif(query) {
  const apiKey = process.env.GIPHY_API_KEY?.trim();
  if (!apiKey || !query?.trim()) return null;

  const params = new URLSearchParams({
    api_key: apiKey,
    q: query.trim().slice(0, 100),
    limit: '10',
    rating: 'pg-13',
    lang: 'en',
    bundle: 'messaging_non_clips',
  });

  const response = await fetch(`${GIPHY_SEARCH_URL}?${params}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    throw new Error(`GIPHY search failed with HTTP ${response.status}`);
  }

  const payload = await response.json();
  const results = Array.isArray(payload?.data) ? payload.data : [];
  if (!results.length) return null;

  const selected = results[Math.floor(Math.random() * Math.min(results.length, 5))];
  const url = selected?.images?.original?.url || selected?.images?.fixed_height?.url;
  return typeof url === 'string' && url.startsWith('https://')
    ? { url, title: selected.title || query.trim() }
    : null;
}
