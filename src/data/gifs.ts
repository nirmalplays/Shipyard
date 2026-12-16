// GIFs from GIPHY (search + trending) for chat. The key is a public client key (EXPO_PUBLIC_GIPHY_KEY).
// Only GIPHY's own media hosts are ever shown from a message, so a crafted message can't point at another server.
const KEY = process.env.EXPO_PUBLIC_GIPHY_KEY ?? '';
const API = 'https://api.giphy.com/v1/gifs';

export interface Gif {
  id: string;
  title: string;
  /** Small animated preview for the picker grid. */
  preview: string;
  /** What gets sent (medium size). */
  url: string;
  width: number;
  height: number;
}

export const gifsEnabled = () => !!KEY;

/** True only for GIPHY media URLs (https://media*.giphy.com/... or i.giphy.com). */
export function isGiphyUrl(u: string | undefined): u is string {
  if (!u) return false;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && /^(media\d*|i)\.giphy\.com$/.test(x.hostname);
  } catch {
    return false;
  }
}

type Raw = { id: string; title: string; images: Record<string, { url?: string; webp?: string; width?: string; height?: string }> };
const toGif = (r: Raw): Gif | null => {
  const send = r.images.downsized_medium ?? r.images.fixed_width ?? r.images.original;
  const prev = r.images.fixed_width_downsampled ?? r.images.fixed_width ?? send;
  if (!send?.url || !isGiphyUrl(send.url)) return null;
  return {
    id: r.id,
    title: r.title,
    preview: prev?.webp ?? prev?.url ?? send.url,
    url: send.url,
    width: Number(send.width) || 240,
    height: Number(send.height) || 240,
  };
};

export async function searchGifs(q: string, offset = 0): Promise<Gif[]> {
  if (!KEY) return [];
  const query = q.trim();
  const url = query
    ? `${API}/search?api_key=${KEY}&q=${encodeURIComponent(query)}&limit=24&offset=${offset}&rating=pg-13&lang=en`
    : `${API}/trending?api_key=${KEY}&limit=24&offset=${offset}&rating=pg-13`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many GIF searches right now. Try again in a minute.' : 'GIFs are unavailable right now.');
  const j = (await res.json()) as { data?: Raw[] };
  return (j.data ?? []).map(toGif).filter((g): g is Gif => !!g);
}
