const sprite = document.getElementById('sprite');
const wrap = document.getElementById('spriteWrap');
const bubble = document.getElementById('bubble');
let direction = 1, pointer = null, moved = false, bubbleTimer;
let skin, motion = 'idle', currentURL;

function updateSprite() {
  if (!skin) return;
  const animation = skin.animations[motion];
  const url = animation || skin.url;
  wrap.classList.toggle('image-motion', Boolean(animation));
  if (url === currentURL) return;
  currentURL = url;
  sprite.src = url;
}

window.pet.onSkin(({ url, animations = {}, size }) => {
  skin = { url, animations };
  sprite.style.height = `${size}px`;
  document.documentElement.style.setProperty('--pet-height', `${size}px`);
  updateSprite();
});
window.pet.onMotion(({ state, direction: nextDirection }) => {
  motion = state;
  direction = nextDirection;
  wrap.className = state;
  sprite.style.setProperty('--direction', direction);
  updateSprite();
});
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
