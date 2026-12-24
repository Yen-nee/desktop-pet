const sprite = document.getElementById('sprite');
const wrap = document.getElementById('spriteWrap');
const bubble = document.getElementById('bubble');
let direction = 1, pointer = null, moved = false, bubbleTimer;
let skin, motion = 'idle', currentURL, request = 0, previousFrame, liveActive = false;
const images = new Map();
const shortMotions = new Set(['stretch', 'peek', 'yawn', 'react', 'live']);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function preload(url) {
  if (!images.has(url)) {
    const image = new Image();
    image.src = url;
    images.set(url, image.decode().then(() => image).catch(error => {
      images.delete(url);
      throw error;
    }));
  }
  return images.get(url);
}

function clearTransition() {
  previousFrame?.remove();
  previousFrame = null;
  sprite.getAnimations().forEach(animation => animation.cancel());
}

function applyMotionClass(animated) {
  wrap.className = motion;
  wrap.classList.toggle('image-motion', animated);
  wrap.classList.toggle('live-active', liveActive);
}

async function updateSprite() {
  if (!skin) return;
  const animation = reducedMotion.matches && shortMotions.has(motion) ? undefined : skin.animations[motion];
  const url = animation || skin.url;
  const nextRequest = ++request;
  if (url === currentURL) {
    applyMotionClass(Boolean(animation));
    return;
  }
  // The old frame stays visible while the new animation loads and decodes.
  try { await preload(url); } catch (error) { console.warn('Sprite:', error); return; }
  if (nextRequest !== request) return;
  clearTransition();
  const canTransition = currentURL && sprite.complete && sprite.naturalWidth && !reducedMotion.matches;
  let frame;
  if (canTransition) {
    frame = document.createElement('canvas');
    frame.width = sprite.naturalWidth;
    frame.height = sprite.naturalHeight;
    frame.getContext('2d').drawImage(sprite, 0, 0);
    frame.className = 'previous-frame';
    frame.style.height = sprite.style.height;
    frame.style.setProperty('--direction', sprite.style.getPropertyValue('--direction'));
    sprite.parentElement.insertBefore(frame, sprite);
    previousFrame = frame;
  }
  currentURL = url;
  sprite.src = url;
  applyMotionClass(Boolean(animation));
  if (frame) {
    const duration = motion === 'drag' || motion === 'react' ? 120 : 220;
    sprite.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'ease-out' });
    const fade = frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-out' });
    fade.onfinish = () => { frame.remove(); if (previousFrame === frame) previousFrame = null; };
  }
}

window.pet.onSkin(({ url, animations = {}, size }) => {
  const urls = [url, ...Object.values(animations)];
  for (const cached of images.keys()) if (!urls.includes(cached)) images.delete(cached);
  skin = { url, animations };
  sprite.style.height = `${size}px`;
  document.documentElement.style.setProperty('--pet-height', `${size}px`);
  for (const source of urls) preload(source).catch(() => {});
  updateSprite();
});
window.pet.onMotion(({ state, direction: nextDirection }) => {
  motion = state;
  direction = nextDirection;
  sprite.style.setProperty('--direction', direction);
  updateSprite();
});
reducedMotion.addEventListener('change', updateSprite);
window.pet.onLiveStatus(active => { liveActive = active; wrap.classList.toggle('live-active', active); });
window.pet.onPhrase(text => { if (!text) return; bubble.textContent = text; bubble.classList.add('visible'); clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => bubble.classList.remove('visible'),4200); });
document.addEventListener('pointerdown', event => {
  if (event.button === 2 || (event.button === 0 && event.ctrlKey)) {
    event.preventDefault();
    window.pet.menu();
  }
}, true);
sprite.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.ctrlKey) return;
  event.preventDefault(); pointer = { x:event.screenX, y:event.screenY }; moved = false;
  sprite.setPointerCapture(event.pointerId); window.pet.dragStart();
});
sprite.addEventListener('pointermove', event => { if (pointer && Math.hypot(event.screenX-pointer.x,event.screenY-pointer.y)>5) moved = true; });
function endDrag() { if (pointer) { pointer = null; window.pet.dragEnd(moved); } }
sprite.addEventListener('pointerup', endDrag); sprite.addEventListener('pointercancel', endDrag); sprite.addEventListener('lostpointercapture', endDrag);
document.addEventListener('contextmenu', event => { event.preventDefault(); window.pet.menu(); });
