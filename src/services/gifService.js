import { AttachmentBuilder } from 'discord.js';

const GIPHY_SEARCH_URL = 'https://api.giphy.com/v1/gifs/search';
const MAX_SAVED_GIFS = 10;
const MAX_GIF_BYTES = 5 * 1024 * 1024;

function getGifLibraryKey(guildId) {
  return `guild:${guildId}:ai:gifs`;
}

export async function saveCustomGif(client, guildId, url, name, keywords = '') {
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error('That is not a valid URL.');
  }

  if (parsedUrl.protocol !== 'https:' || !['cdn.discordapp.com', 'media.discordapp.net'].includes(parsedUrl.hostname)) {
    throw new Error('For safety, saved GIFs must use a Discord attachment URL.');
  }

  const response = await fetch(parsedUrl, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`I could not download that GIF (HTTP ${response.status}).`);
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const declaredSize = Number(response.headers.get('content-length') || 0);
  if (contentType !== 'image/gif' || (declaredSize && declaredSize > MAX_GIF_BYTES)) {
    throw new Error('That link must point to a GIF smaller than 5 MB.');
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_GIF_BYTES || bytes.toString('ascii', 0, 3) !== 'GIF') {
    throw new Error('The downloaded file is not a valid GIF under 5 MB.');
  }

  const key = getGifLibraryKey(guildId);
  const saved = await client.db.get(key, []);
  const gifs = Array.isArray(saved) ? saved : [];
  if (gifs.length >= MAX_SAVED_GIFS) throw new Error('The saved GIF library is full (10 GIFs). Remove one before adding another.');

  const cleanName = String(name || 'Saved GIF').trim().slice(0, 50) || 'Saved GIF';
  const cleanKeywords = String(keywords || cleanName).trim().slice(0, 100);
  if (gifs.some((gif) => gif.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error('A GIF with that name is already saved.');
  }

  const entry = {
    id: Date.now().toString(36),
    name: cleanName,
    keywords: cleanKeywords,
    data: bytes.toString('base64'),
    createdAt: new Date().toISOString(),
  };
  await client.db.set(key, [...gifs, entry]);
  return { name: cleanName, count: gifs.length + 1 };
}

export async function getCustomGifs(client, guildId) {
  const saved = await client.db.get(getGifLibraryKey(guildId), []);
  return Array.isArray(saved) ? saved : [];
}

export async function removeCustomGif(client, guildId, number) {
  const gifs = await getCustomGifs(client, guildId);
  if (!Number.isInteger(number) || number < 1 || number > gifs.length) return null;
  const [removed] = gifs.splice(number - 1, 1);
  await client.db.set(getGifLibraryKey(guildId), gifs);
  return removed;
}

function findSavedGif(gifs, query) {
  const terms = String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
  if (!terms.length) return null;
  const ranked = gifs.map((gif) => {
    const haystack = `${gif.name} ${gif.keywords}`.toLowerCase();
    return { gif, score: terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0) };
  }).sort((a, b) => b.score - a.score);
  return ranked[0]?.score > 0 ? ranked[0].gif : (gifs.length === 1 ? gifs[0] : null);
}

export function createSavedGifAttachment(gif) {
  return new AttachmentBuilder(Buffer.from(gif.data, 'base64'), { name: 'presto-saved.gif' });
}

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

export async function searchGif(query, client, guildId) {
  if (client && guildId) {
    const savedGifs = await getCustomGifs(client, guildId);
    const saved = findSavedGif(savedGifs, query);
    if (saved?.data) return { data: saved.data, title: saved.name, source: 'custom' };
  }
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
