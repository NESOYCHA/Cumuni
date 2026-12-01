import { lastFmUser } from "../../lib/music-profile.js";

// Cloudflare Pages Function: что сейчас играет.
// Секреты задаются в панели Cloudflare (Settings → Variables and secrets).

import { recentBackup } from "../../lib/recent-backup.js";

const LFM = "https://ws.audioscrobbler.com/2.0/";

export async function onRequest(context) {
  const env = context.env;
  const includeHistory = new URL(context.request.url).searchParams.get("history") === "1";

  // ── Основной источник: Last.fm ──
  const key = env.LASTFM_KEY?.trim();

  let tracks = [];
  if (key) {
    try {
      const url = LFM + "?method=user.getrecenttracks&user=" + encodeURIComponent(lastFmUser)
        + "&api_key=" + encodeURIComponent(key) + "&format=json&limit=" + (includeHistory ? 6 : 1);
      const data = await get(url, {});
      const t = data?.recenttracks?.track;
      tracks = (Array.isArray(t) ? t : [t]).filter(track => track?.name);
    } catch { /* Try the public profile below. */ }
  }
  if (!tracks.length) {
    try {
      tracks = await profileTracks();
    } catch { /* Try the public latest-song feed below. */ }
  }
  if (!tracks.length) {
    try {
      const response = await fetch("https://lastfm-last-played.biancarosa.com.br/" + lastFmUser + "/latest-song", {
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        const { track } = await response.json();
        if (track?.name) tracks = [track];
      }
    } catch { /* No live source available. */ }
  }
  if (!tracks.length) {
    const cached = recentBackup.map(t => ({ ...t, playing: false, cached: true,
      url: "https://open.spotify.com/search/" + encodeURIComponent(t.artist + " " + t.title),
    }));
    return json(includeHistory ? { ...cached[0], history: cached.slice(1) } : cached[0]);
  }
  const entries = includeHistory
    ? [tracks[0], ...tracks.slice(1).filter(track => Number(track.date?.uts) > 0).slice(0, 5)]
    : [tracks[0]];
  const [current, ...history] = await Promise.all(entries.map(formatTrack));
  return json(includeHistory ? { ...current, history } : current);
}

async function profileTracks() {
  const response = await fetch("https://www.last.fm/user/" + lastFmUser + "/partial/recenttracks", {
    signal: AbortSignal.timeout(6000),
    cf: { cacheEverything: true, cacheTtl: 20 },
  });
  if (!response.ok) return [];
  const selector = "tr[data-scrobble-row]";
  const tracks = [];
  let row;
  const parser = new HTMLRewriter()
    .on(selector, { element(el) {
      row = {
        "@attr": { nowplaying: String(el.getAttribute("class").includes("chartlist-row--now-scrobbling")) },
        date: { uts: el.getAttribute("data-timestamp") },
      };
      tracks.push(row);
    } })
    .on(selector + " .chartlist-name a[title]", { element(el) { row.name = el.getAttribute("title"); } })
    .on(selector + " .chartlist-artist a[title]", { element(el) { row.artist = { name: el.getAttribute("title") }; } })
    .on(selector + " .chartlist-image img", { element(el) { row.image = [{ "#text": el.getAttribute("src") }]; } });
  await parser.transform(response).text();
  return tracks.filter(t => t.name && t.artist);
}

async function formatTrack(track) {
  const artist = track.artist?.["#text"] || track.artist?.name || "";
  return {
    playing: track["@attr"]?.nowplaying === "true",
    playedAt: Number(track.date?.uts) || null,
    title: track.name,
    artist,
    url: "https://open.spotify.com/search/" + encodeURIComponent(artist + " " + track.name),
    cover: pickCover(track.image) || await findArtwork(artist, track.name) || await trackPageImage(artist, track.name),
  };
}

const PLACEHOLDER = "2a96cbd8b46e442fc41c2b86b821562f";
function pickCover(images) {
  if (!Array.isArray(images)) return null;
  return images.slice().reverse().map(image => image?.["#text"])
    .find(url => url && !url.includes(PLACEHOLDER)) || null;
}

function normalize(value) {
  return (value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

async function findArtwork(artist, title) {
  if (!artist) return null;
  // Verified catalog artwork for a track Last.fm serves without a cover.
  if (normalize(artist) === "кризис" && normalize(title) === "ты любишь внимание") {
    return "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/a1/73/69/a1736936-6a15-274f-e343-cd8fea184fe9/cover.jpg/100x100bb.jpg";
  }
  const params = new URLSearchParams({ term: artist + " " + title, entity: "song", country: "ru", limit: "10" });
  try {
    const response = await fetch("https://itunes.apple.com/search?" + params, {
      signal: AbortSignal.timeout(3000),
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 86400 } },
    });
    if (!response.ok) return null;
    const { results } = await response.json();
    const match = results.find(song => normalize(song.artistName) === normalize(artist)
      && normalize(song.trackName) === normalize(title));
    return match?.artworkUrl100 || null;
  } catch {
    return null;
  }
}

async function trackPageImage(artist, title) {
  if (!artist || !title) return null;
  const segment = value => encodeURIComponent(value).replace(/%20/g, "+");
  try {
    const response = await fetch("https://www.last.fm/music/" + segment(artist) + "/_/" + segment(title), {
      signal: AbortSignal.timeout(3000), cf: { cacheEverything: true, cacheTtl: 3600 },
    });
    if (!response.ok) return null;
    let image = null;
    const parser = new HTMLRewriter().on('meta[property="og:image"]', { element(el) {
      const url = el.getAttribute("content") || "";
      if (url.startsWith("https://lastfm-img.freetls.fastly.net/") && !url.includes(PLACEHOLDER)) image = url;
    } });
    await parser.transform(response).text();
    return image;
  } catch {
    return null;
  }
}

async function get(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error("http " + res.status);
  return res.json();
}

function json(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=20",
    },
  });
                                 }
