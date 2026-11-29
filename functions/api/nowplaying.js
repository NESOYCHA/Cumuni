import { lastFmUser } from "../../lib/music-profile.js";

// Cloudflare Pages Function: что сейчас играет.
// Секреты задаются в панели Cloudflare (Settings → Variables and secrets).

const LFM = "https://ws.audioscrobbler.com/2.0/";

export async function onRequest(context) {
  const env = context.env;

  // ── Основной источник: Last.fm ──
  const key = env.LASTFM_KEY?.trim();

  if (key) {
    try {
      const url = LFM + "?method=user.getrecenttracks&user=" + encodeURIComponent(lastFmUser)
        + "&api_key=" + encodeURIComponent(key) + "&format=json&limit=1";
      const data = await get(url, {});
      const t = data?.recenttracks?.track;
      const track = Array.isArray(t) ? t[0] : t;

      if (track?.name) {
        const artist = track.artist?.["#text"] || track.artist?.name || "";
        return json({
          playing: track["@attr"]?.nowplaying === "true",
          playedAt: Number(track.date?.uts) || null,
          title: track.name,
          artist,
          url: "https://open.spotify.com/search/" + encodeURIComponent(artist + " " + track.name),
          cover: pickCover(track.image),
        });
      }
    } catch {
      // Источник временно недоступен.
    }
  }
  return json({ playing: false });
}

const PLACEHOLDER = "2a96cbd8b46e442fc41c2b86b821562f";
function pickCover(images) {
  if (!Array.isArray(images)) return null;
  const best = images[images.length - 1]?.["#text"] || images[0]?.["#text"];
  if (!best || best.includes(PLACEHOLDER)) return null;
  return best;
}

async function get(url, headers) {
  const res = await fetch(url, { headers });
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
