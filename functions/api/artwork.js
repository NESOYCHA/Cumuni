const PLACEHOLDER = "2a96cbd8b46e442fc41c2b86b821562f";

export async function onRequestGet({ request }) {
  const params = new URL(request.url).searchParams;
  const artist = params.get("artist")?.trim();
  const title = params.get("title")?.trim();
  let cover;
  if (artist && title && artist.length <= 300 && title.length <= 300) {
    cover = await findArtwork(artist, title) || await trackPageImage(artist, title);
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: cover || "/track-art.svg",
      "Cache-Control": "public, max-age=" + (cover ? 86400 : 300),
    },
  });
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
    const url = match?.artworkUrl100;
    return url && /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//i.test(url) ? url : null;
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
