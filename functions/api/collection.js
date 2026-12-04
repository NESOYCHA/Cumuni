import { lastFmUser } from "../../lib/music-profile.js";

export async function onRequestGet({ request, env }) {
  const memory = new URL(request.url).searchParams.get("view") === "memory";
  const now = Math.floor(Date.now() / 1000);
  let from = now - 7 * 86400;
  let to = now;
  if (memory) {
    const day = new Date((now + 5 * 3600) * 1000); // Orenburg local date
    from = Date.UTC(day.getUTCFullYear() - 1, day.getUTCMonth(), day.getUTCDate()) / 1000 - 5 * 3600;
    to = from + 86400 - 1;
  }
  try {
    const albums = new Map();
    let page = 1;
    let pages;
    do {
      const params = new URLSearchParams({ method: "user.getrecenttracks", user: lastFmUser,
        api_key: env.LASTFM_KEY, format: "json", from, to, limit: memory ? 2 : 200, page });
      const response = await fetch("https://ws.audioscrobbler.com/2.0/?" + params, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error();
      const { recenttracks } = await response.json();
      const list = recenttracks?.track;
      const tracks = (Array.isArray(list) ? list : list ? [list] : []).filter(t => t.date && +t.date.uts >= from && +t.date.uts <= to);
      if (memory) return reply({ track: tracks[0] ? { title: tracks[0].name, artist: tracks[0].artist["#text"] } : null, from });
      for (const t of tracks) {
        const name = t.album?.["#text"], artist = t.artist?.["#text"];
        if (!name || !artist || !t.name) continue;
        const key = JSON.stringify([artist, name]);
        const album = albums.get(key) || { name, artist, count: 0, songs: new Map(), cover: null };
        album.count++;
        album.songs.set(t.name, (album.songs.get(t.name) || 0) + 1);
        album.cover ||= t.image?.slice().reverse().map(i => i["#text"]).find(url => url?.startsWith("https://") && !url.includes("2a96cbd8"));
        albums.set(key, album);
      }
      pages = Number(recenttracks?.["@attr"]?.totalPages) || 0;
      if (pages > 45) throw new Error();
    } while (++page <= pages);
    return reply({ albums: [...albums.values()].sort((a,b) => b.count - a.count).slice(0,9)
      .map(({ songs, ...album }) => ({ ...album, track: [...songs].sort((a,b) => b[1] - a[1])[0][0] })) });
  } catch {
    return Response.json({ error: "Last.fm unavailable" }, { status: 502 });
  }
}
function reply(data) {
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=300" } });
}
