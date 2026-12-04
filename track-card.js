// Loaded on the first export. All coordinates are in the final PNG's pixels.
async function loadCover(source) {
  if (!source || source === '/track-art.svg') return null;
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(3500) });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
    const url = URL.createObjectURL(await response.blob());
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function writeLines(ctx, text, y, lineHeight, limit) {
  // Break at words when possible, including a safe break for long single titles.
  const chars = Array.from(text.trim());
  const width = 912;
  for (let line = 0; chars.length && line < limit; line++) {
    let count = 0;
    let lastSpace = 0;
    while (count < chars.length && ctx.measureText(chars.slice(0, count + 1).join('')).width <= width) {
      if (/\s/.test(chars[count])) lastSpace = count + 1;
      count++;
    }
    const overflow = count < chars.length;
    if (overflow && line === limit - 1) {
      let end = count;
      while (end && ctx.measureText(chars.slice(0, end).join('') + '…').width > width) end--;
      ctx.fillText(chars.slice(0, end).join('').trimEnd() + '…', 84, y);
      break;
    }
    const take = overflow && lastSpace ? lastSpace : Math.max(1, count);
    ctx.fillText(chars.splice(0, take).join('').trim(), 84, y);
    y += lineHeight;
  }
}

export async function saveTrackCard(track) {
  const cover = await loadCover(track.cover);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  const wash = ctx.createLinearGradient(0, 0, 1080, 1920);
  wash.addColorStop(0, '#263e33');
  wash.addColorStop(0.68, '#101915');
  wash.addColorStop(1, '#0d1311');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = '#b6dcc9';
  ctx.font = '36px sans-serif';
  ctx.fillText('cumuni.me', 84, 180);
  ctx.fillRect(84, 220, 912, 2);

  const x = 626, y = 768, radius = 366;
  ctx.fillStyle = '#111814';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#425549';
  ctx.lineWidth = 2;
  for (let r = 145; r < radius; r += 9) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#a1c6b0';
  ctx.beginPath();
  ctx.arc(x, y, 108, 0, Math.PI * 2);
  ctx.fill();
  const edge = 608;
  if (cover) {
    const side = Math.min(cover.naturalWidth, cover.naturalHeight);
    ctx.drawImage(cover, (cover.naturalWidth - side) / 2, (cover.naturalHeight - side) / 2,
      side, side, 84, 464, edge, edge);
  } else {
    ctx.fillStyle = '#243b31';
    ctx.fillRect(84, 464, edge, edge);
    ctx.fillStyle = '#badac7';
    ctx.font = '210px serif';
    ctx.textAlign = 'center';
    ctx.fillText('♫', 388, 843);
    ctx.textAlign = 'left';
  }
  ctx.strokeStyle = '#a1c6b0';
  ctx.strokeRect(84, 464, edge, edge);
  ctx.fillStyle = '#eef2eb';
  ctx.font = 'bold 86px sans-serif';
  writeLines(ctx, track.title, 1270, 98, 3);
  ctx.fillStyle = '#b6c8bc';
  ctx.font = '50px sans-serif';
  writeLines(ctx, track.artist, 1574, 62, 2);
  ctx.fillRect(84, 1760, 912, 2);
  ctx.font = '32px sans-serif';
  ctx.fillText('Музыка', 84, 1824);

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG unavailable');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (track.artist + ' — ' + track.title).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 96) + '.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
