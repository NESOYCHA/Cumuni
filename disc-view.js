const dialog = document.querySelector('#discView');
const card = document.querySelector('#nowplaying, #recent');
const discImage = card.querySelector('.player-disc img');
const title = card.querySelector('#npTrack, #recentTrack');

function syncDisc() {
  const image = dialog.querySelector('img');
  if (image.src !== discImage.src) image.src = discImage.src;
  dialog.querySelector('p').textContent = title.textContent;
  dialog.classList.toggle('is-playing', card.matches('#recent.is-playing:not([hidden]), #nowplaying.on:not(.idle)'));
}
const observer = new MutationObserver(syncDisc);
function openDisc() {
  syncDisc();
  dialog.showModal();
  observer.observe(card, { subtree: true, attributes: true, childList: true, characterData: true });
}
dialog.addEventListener('close', () => observer.disconnect());
document.querySelector('.disc-expand').addEventListener('click', openDisc);
card.querySelector('.player-disc').addEventListener('click', event => {
  event.preventDefault();
  openDisc();
});

const pulseLevel = dialog.querySelector('#pulseLevel');
try {
  const saved = localStorage.getItem('disc-pulse');
  if (['soft', 'normal', 'strong'].includes(saved)) pulseLevel.value = saved;
} catch { /* Storage may be disabled. */ }
document.documentElement.dataset.pulse = pulseLevel.value;
pulseLevel.addEventListener('change', () => {
  document.documentElement.dataset.pulse = pulseLevel.value;
  try { localStorage.setItem('disc-pulse', pulseLevel.value); } catch { /* Session only. */ }
});

// Refresh only while the page is visible and serialize slow requests.
const refreshPlayback = card.id === 'nowplaying' ? updateNowPlaying : showRecent;
let playbackTimer;
let refreshingPlayback = false;
async function schedulePlayback() {
  clearTimeout(playbackTimer);
  if (document.hidden || refreshingPlayback) return;
  refreshingPlayback = true;
  try {
    await refreshPlayback();
  } finally {
    refreshingPlayback = false;
    if (!document.hidden) playbackTimer = setTimeout(schedulePlayback, 30000);
  }
}
document.addEventListener('visibilitychange', schedulePlayback);
schedulePlayback();
