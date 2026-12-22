const CART_BADGE_STORAGE_KEY = 'candieScentBarCart';
const CART_POSITION_STORAGE_KEY = 'candieScentBarCartPosition';

function keepCartInViewport(button, left, top) {
  const margin = 8;
  const maxLeft = Math.max(margin, window.innerWidth - button.offsetWidth - margin);
  const maxTop = Math.max(margin, window.innerHeight - button.offsetHeight - margin);
  const position = {
    left: Math.min(Math.max(margin, left), maxLeft),
    top: Math.min(Math.max(margin, top), maxTop),
  };
  button.style.left = `${position.left}px`;
  button.style.top = `${position.top}px`;
  button.style.right = 'auto';
  button.style.bottom = 'auto';
  return position;
}

function enableCartDragging(button) {
  button.title = 'Drag to move. Click to open your shopping bag.';
  try {
    const savedPosition = JSON.parse(localStorage.getItem(CART_POSITION_STORAGE_KEY) || 'null');
    if (
      savedPosition
      && Number.isFinite(savedPosition.left)
      && Number.isFinite(savedPosition.top)
    ) {
      keepCartInViewport(button, savedPosition.left, savedPosition.top);
    }
  } catch (error) {
    console.error('Could not restore the cart button position:', error);
  }

  let pointerStart = null;
  let dragStarted = false;
  let suppressClick = false;
  let suppressClickTimer = null;

  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    pointerStart = {
      x: event.clientX,
      y: event.clientY,
      left: rect.left,
      top: rect.top,
    };
    dragStarted = false;
    button.setPointerCapture(event.pointerId);
  });

  button.addEventListener('pointermove', (event) => {
    if (!pointerStart) return;
    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    if (!dragStarted && Math.hypot(deltaX, deltaY) < 6) return;
    dragStarted = true;
    button.classList.add('is-dragging');
    keepCartInViewport(button, pointerStart.left + deltaX, pointerStart.top + deltaY);
    event.preventDefault();
  });

  function finishDrag() {
    if (!pointerStart) return;
    if (dragStarted) {
      const rect = button.getBoundingClientRect();
      try {
        localStorage.setItem(CART_POSITION_STORAGE_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch (error) {
        console.error('Could not save the cart button position:', error);
      }
      suppressClick = true;
      clearTimeout(suppressClickTimer);
      suppressClickTimer = setTimeout(() => { suppressClick = false; }, 500);
    }
    pointerStart = null;
    dragStarted = false;
    button.classList.remove('is-dragging');
  }

  button.addEventListener('pointerup', finishDrag);
  button.addEventListener('pointercancel', finishDrag);
  button.addEventListener('click', (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
    clearTimeout(suppressClickTimer);
  });

  button.addEventListener('keydown', (event) => {
    const directions = {
      ArrowLeft: [-20, 0],
      ArrowRight: [20, 0],
      ArrowUp: [0, -20],
      ArrowDown: [0, 20],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const rect = button.getBoundingClientRect();
    const position = keepCartInViewport(button, rect.left + direction[0], rect.top + direction[1]);
    try {
      localStorage.setItem(CART_POSITION_STORAGE_KEY, JSON.stringify(position));
    } catch (error) {
      console.error('Could not save the cart button position:', error);
    }
  });

  window.addEventListener('resize', () => {
    const rect = button.getBoundingClientRect();
    const position = keepCartInViewport(button, rect.left, rect.top);
    try {
      localStorage.setItem(CART_POSITION_STORAGE_KEY, JSON.stringify(position));
    } catch (error) {
      console.error('Could not save the cart button position:', error);
    }
  });
}

function updateCartBadge() {
  const badge = document.getElementById('headerCartCount');
  const button = document.getElementById('headerCartButton');
  if (!badge || !button) return;
  if (!button.dataset.dragEnabled) {
    button.dataset.dragEnabled = 'true';
    enableCartDragging(button);
  }

  let count = 0;
  try {
    const items = JSON.parse(localStorage.getItem(CART_BADGE_STORAGE_KEY) || '[]');
    if (Array.isArray(items)) {
      count = items.reduce((total, item) => {
        const quantity = Number(item && item.quantity);
        return total + (Number.isInteger(quantity) && quantity > 0 ? quantity : 0);
      }, 0);
    }
  } catch (error) {
    console.error('Could not read the shopping bag count:', error);
  }
  badge.textContent = String(count);
  badge.hidden = count === 0;
  button.setAttribute('aria-label', `Shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`);
}

window.updateCartBadge = updateCartBadge;
window.addEventListener('storage', (event) => {
  if (event.key === CART_BADGE_STORAGE_KEY) updateCartBadge();
});
window.addEventListener('candie-cart-updated', updateCartBadge);
updateCartBadge();
