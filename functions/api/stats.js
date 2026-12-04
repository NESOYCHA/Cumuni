import { lastFmUser } from "../../lib/music-profile.js";

// Cloudflare Pages Function: музыкальная статистика из Last.fm.

const LFM = "https://ws.audioscrobbler.com/2.0/";

export async function onRequest(context) {
  const env = context.env;
  const key = env.LASTFM_KEY?.trim();
  if (!key) return json({ error: "not configured" }, 500);

  const period = new URL(context.request.url).searchParams.get("period") === "1month" ? "1month" : "7day";
  const base = "&user=" + encodeURIComponent(lastFmUser)
    + "&api_key=" + encodeURIComponent(key)
    + "&format=json&period=" + period + "&limit=5";

  try {
    const [aRes, tRes] = await Promise.all([
      fetch(LFM + "?method=user.gettopartists" + base, { signal: AbortSignal.timeout(6000) }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
      fetch(LFM + "?method=user.gettoptracks" + base, { signal: AbortSignal.timeout(6000) }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
    ]);

    if (aRes.error || tRes.error) return json({ error: "lastfm error" }, 502);

    const artists = (aRes?.topartists?.artist || []).map(a => ({
      name: a.name,
      plays: parseInt(a.playcount, 10) || 0,
      url: a.url || null,
    }));

    const tracks = (tRes?.toptracks?.track || []).map(t => ({
      name: t.name,
      artist: t.artist?.name || "",
      plays: parseInt(t.playcount, 10) || 0,
      url: t.url || null,
    }));

    return json({ period, artists, tracks });
  } catch (e) {
    return json({ error: "lastfm error" }, 502);
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // статистика меняется медленно — кэшируем на 10 минут
      "Cache-Control": status === 200 ? "public, max-age=600" : "no-store",
    },
  });
}
