const albumInfo = document.querySelector('#albumInfo');
const saveGrid = document.querySelector('#saveGrid');
const grid = document.querySelector('#albumGrid');
const memory = document.querySelector('#memory');

async function collection(view) {
  const response = await fetch('/api/collection?view=' + view);
  if (!response.ok) throw new Error();
  return response.json();
}

collection('week').then(({ albums }) => {
  albumInfo.textContent = albums.length ? '' : 'За неделю пока нет альбомов.';
  for (const album of albums) {
    const button = document.createElement('button');
    const image = new Image();
    image.alt = album.artist + ' — ' + album.name;
    image.crossOrigin = 'anonymous';
    image.onerror = () => { image.onerror = null; image.src = '/track-art.svg'; };
    image.src = album.cover || '/track-art.svg';
    button.append(image);
    button.onclick = () => {
      albumInfo.textContent = image.alt + ' · Самый прослушиваемый трек: ' + album.track;
    };
    grid.append(button);
  }
  saveGrid.hidden = !albums.length;
}).catch(() => { albumInfo.textContent = 'Last.fm временно не отдаёт обложки недели.'; });

saveGrid.onclick = async () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 900;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101715';
  ctx.fillRect(0, 0, 900, 900);
  try {
    const images = [...grid.querySelectorAll('img')];
    await Promise.all(images.map(image => image.decode()));
    images.forEach((image, i) => ctx.drawImage(image, i % 3 * 300 + 3, Math.floor(i / 3) * 300 + 3, 294, 294));
    const link = document.createElement('a');
    link.download = 'cumuni-week.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch { albumInfo.textContent = 'Не удалось сохранить картинки. Попробуй ещё раз.'; }
};

collection('memory').then(({ track }) => {
  if (!track) { memory.textContent = 'В этот день год назад прослушиваний не записано.'; return; }
  const link = document.createElement('a');
  link.textContent = track.artist + ' — ' + track.title;
  link.href = 'https://open.spotify.com/search/' + encodeURIComponent(link.textContent);
  memory.replaceChildren(link);
}).catch(() => { memory.textContent = 'Архив Last.fm временно недоступен.'; });
