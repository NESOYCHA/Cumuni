import { lastFmUser } from "../../lib/music-profile.js";

// Cloudflare Pages Function: что сейчас играет.
// Секреты задаются в панели Cloudflare (Settings → Variables and secrets).

import { recentBackup } from "../../lib/recent-backup.js";

const LFM = "https://ws.audioscrobbler.com/2.0/";

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const includeHistory = url.searchParams.get("history") === "1";
  const cacheKey = new Request(new URL("/api/nowplaying?history=" + (includeHistory ? "1" : "0"), url));
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  // Both Last.fm sources can provide history. A stalled API must not hold up the profile.
  const sources = [profileTracks()];
  const key = context.env.LASTFM_KEY?.trim();
  if (key) {
    const params = new URLSearchParams({ method: "user.getrecenttracks", user: lastFmUser,
      api_key: key, format: "json", limit: includeHistory ? 6 : 1 });
    sources.push(get(LFM + "?" + params).then(data => {
      const items = data?.recenttracks?.track;
      return (Array.isArray(items) ? items : [items]).filter(t => t?.name);
    }));
  }
  let tracks;
  try {
    tracks = await Promise.any(sources.map(async source => {
      const rows = await source;
      if (!rows.length) throw new Error("Empty recent tracks");
      return rows;
    }));
  } catch {
    try {
      const data = await get("https://lastfm-last-played.biancarosa.com.br/" + lastFmUser + "/latest-song");
      tracks = data?.track?.name ? [data.track] : [];
    } catch { tracks = []; }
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
  const [current, ...history] = entries.map(formatTrack);
  const response = json(includeHistory ? { ...current, history } : current);
  context.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

async function profileTracks() {
  const response = await fetch("https://www.last.fm/user/" + lastFmUser + "/partial/recenttracks", {
    signal: AbortSignal.timeout(2500),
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

function formatTrack(track) {
  const artist = track.artist?.["#text"] || track.artist?.name || "";
  return {
    playing: track["@attr"]?.nowplaying === "true",
    playedAt: Number(track.date?.uts) || null,
    title: track.name,
    artist,
    url: "https://open.spotify.com/search/" + encodeURIComponent(artist + " " + track.name),
    cover: pickCover(track.image) || (artist ? "/api/artwork?" + new URLSearchParams({ artist, title: track.name }) : null),
  };
}

const PLACEHOLDER = "2a96cbd8b46e442fc41c2b86b821562f";
function pickCover(images) {
  if (!Array.isArray(images)) return null;
  return images.slice().reverse().map(image => image?.["#text"])
    .find(url => url && !url.includes(PLACEHOLDER)) || null;
}

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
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
