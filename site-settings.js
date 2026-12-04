const quietMotion = document.getElementById('quietMotion');
const motionKey = 'cumuni-quiet-motion';
function applyQuiet(enabled) {
  quietMotion.checked = enabled;
  document.documentElement.classList.toggle('quiet', enabled);
}
try { applyQuiet(localStorage.getItem(motionKey) === 'on'); } catch { applyQuiet(false); }
quietMotion.addEventListener('change', () => {
  applyQuiet(quietMotion.checked);
  try { localStorage.setItem(motionKey, quietMotion.checked ? 'on' : 'off'); } catch { /* Session only. */ }
});
