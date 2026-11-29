import { lastFmUser } from "../../lib/music-profile.js";

export async function onRequestGet({ env }) {
  async function query(method, options = {}) {
    const params = new URLSearchParams({
      user: lastFmUser, api_key: env.LASTFM_KEY, format: "json", method, ...options,
    });
    const response = await fetch("https://ws.audioscrobbler.com/2.0/?" + params);
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.error) throw new Error();
    return data;
  }

  async function pick() {
    if (env.PICK_TITLE && env.PICK_ARTIST) {
      return { title: env.PICK_TITLE, artist: env.PICK_ARTIST, note: env.PICK_NOTE || "" };
    }
    const data = await query("user.getlovedtracks", { limit: "1" });
    const track = data.lovedtracks?.track?.[0];
    return track ? { title: track.name, artist: track.artist.name, note: "Из любимых в Last.fm" } : null;
  }

  async function summary() {
    const data = await query("user.getweeklychartlist");
    const weeks = data.weeklychartlist.chart.filter(w => Number(w.to) <= Date.now() / 1000).slice(-2);
    if (weeks.length < 2) return null;
    async function chart(method, group, key, week) {
      const result = await query(method, { from: week.from, to: week.to });
      return result[group][key] || [];
    }
    const [oldArtists, artists, oldTracks, tracks] = await Promise.all([
      ...weeks.map(w => chart("user.getweeklyartistchart", "weeklyartistchart", "artist", w)),
      ...weeks.map(w => chart("user.getweeklytrackchart", "weeklytrackchart", "track", w)),
    ]);
    const oldTop = new Set(oldArtists.slice(0, 5).map(a => a.name));
    const newcomers = artists.slice(0, 5).map(a => a.name).filter(name => !oldTop.has(name));
    const id = t => JSON.stringify([t.artist["#text"], t.name]);
    const ranks = new Map(oldTracks.map((t, i) => [id(t), i + 1]));
    let rise = null;
    tracks.forEach((t, i) => {
      const before = ranks.get(id(t));
      const gain = before - (i + 1);
      if (gain > (rise?.gain || 0)) rise = { title: t.name, artist: t.artist["#text"], gain };
    });
    return { from: weeks[1].from, to: weeks[1].to, newcomers, rise, empty: !artists.length && !tracks.length };
  }

  const [selection, weekly] = await Promise.allSettled([pick(), summary()]);
  return Response.json({
    pick: selection.value || null, week: weekly.value || null,
    pickError: selection.status === "rejected",
  }, { headers: { "Cache-Control": "public, max-age=300" } });
}
