const CART_BADGE_STORAGE_KEY = 'candieScentBarCart';

function keepCartInViewport(button, left, top) {
  const margin = 8;
  const maxLeft = Math.max(margin, window.innerWidth - button.offsetWidth - margin);
  const maxTop = Math.max(margin, window.innerHeight - button.offsetHeight - margin);
  button.style.left = `${Math.min(Math.max(margin, left), maxLeft)}px`;
  button.style.top = `${Math.min(Math.max(margin, top), maxTop)}px`;
  button.style.right = 'auto';
  button.style.bottom = 'auto';
}

function enableCartDragging(button) {
  button.title = 'Drag to move. Click to preview your shopping bag.';
  let pointerStart = null;
  let dragStarted = false;
  let suppressClick = false;
  let suppressClickTimer = null;

  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    pointerStart = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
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
    keepCartInViewport(button, rect.left + direction[0], rect.top + direction[1]);
  });
}

function readCart() {
  try {
    const items = JSON.parse(localStorage.getItem(CART_BADGE_STORAGE_KEY) || '[]');
    return Array.isArray(items) ? items : [];
  } catch (error) {
    console.error('Could not read the shopping bag:', error);
    return [];
  }
}

function writeCart(items) {
  localStorage.setItem(CART_BADGE_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('candie-cart-updated'));
}

function createCartPopover() {
  const panel = document.createElement('section');
  panel.className = 'cart-popover';
  panel.id = 'cartPopover';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Shopping bag preview');
  panel.hidden = true;

  const heading = document.createElement('div');
  heading.className = 'cart-popover-heading';
  const title = document.createElement('h2');
  title.textContent = 'Your bag';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'cart-popover-close';
  close.setAttribute('aria-label', 'Close bag preview');
  close.textContent = '×';
  heading.append(title, close);

  const items = document.createElement('div');
  items.className = 'cart-popover-items';
  items.setAttribute('aria-live', 'polite');
  const totals = document.createElement('div');
  totals.className = 'cart-popover-totals';
  const viewBag = document.createElement('a');
  viewBag.className = 'btn btn-gold cart-popover-view';
  viewBag.href = '/cart.html';
  viewBag.textContent = 'Open full bag';
  panel.append(heading, items, totals, viewBag);
  document.body.appendChild(panel);

  close.addEventListener('click', () => closeCartPopover(true));
  return panel;
}

let cartPopover;
let catalogPromise;
let renderSequence = 0;

function getCartPopover() {
  if (!cartPopover) cartPopover = createCartPopover();
  return cartPopover;
}

function closeCartPopover(returnFocus = false) {
  if (!cartPopover || cartPopover.hidden) return;
  cartPopover.hidden = true;
  const button = document.getElementById('headerCartButton');
  if (button) button.setAttribute('aria-expanded', 'false');
  if (returnFocus && button) button.focus();
}

async function loadCartCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch('/api/store')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load products for your bag.');
        return result;
      })
      .catch((error) => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}

function formatCartPrice(minor, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(minor) / 100);
}

function setCartQuantity(productId, delta) {
  const items = readCart();
  const item = items.find((entry) => entry.productId === productId);
  if (!item) return;
  item.quantity += delta;
  const updated = item.quantity < 1
    ? items.filter((entry) => entry !== item)
    : items.map((entry) => entry === item ? { ...entry, quantity: Math.min(entry.quantity, 10) } : entry);
  writeCart(updated);
}

async function renderCartPopover() {
  const panel = getCartPopover();
  const sequence = ++renderSequence;
  const itemsRegion = panel.querySelector('.cart-popover-items');
  const totalsRegion = panel.querySelector('.cart-popover-totals');
  const viewBag = panel.querySelector('.cart-popover-view');
  itemsRegion.replaceChildren();
  totalsRegion.replaceChildren();
  const cartItems = readCart();

  if (!cartItems.length) {
    const empty = document.createElement('p');
    empty.className = 'cart-popover-empty';
    empty.textContent = 'Your bag is empty. Add a fragrance to get started.';
    itemsRegion.appendChild(empty);
    viewBag.textContent = 'Continue shopping';
    viewBag.href = '/shop.html';
    return;
  }

  viewBag.textContent = 'Open full bag';
  viewBag.href = '/cart.html';
  const loading = document.createElement('p');
  loading.className = 'cart-popover-empty';
  loading.textContent = 'Loading your items…';
  itemsRegion.appendChild(loading);

  try {
    const store = await loadCartCatalog();
    if (sequence !== renderSequence) return;
    const products = new Map(store.products.map((product) => [String(product.id), product]));
    const entries = cartItems
      .map((entry) => ({ ...entry, product: products.get(String(entry.productId)) }))
      .filter((entry) => entry.product);
    itemsRegion.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'cart-popover-empty';
      empty.textContent = 'Your saved items are no longer available.';
      itemsRegion.appendChild(empty);
      return;
    }

    let subtotal = 0;
    entries.forEach((entry) => {
      const lineTotal = entry.product.priceMinor * entry.quantity;
      subtotal += lineTotal;
      const line = document.createElement('article');
      line.className = 'cart-popover-item';
      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = entry.product.name;
      const variation = document.createElement('span');
      variation.textContent = `${entry.product.size ? `${entry.product.size} · ` : ''}${formatCartPrice(entry.product.priceMinor, store.settings.currency)} each`;
      details.append(name, variation);
      const controls = document.createElement('div');
      controls.className = 'cart-popover-quantity';
      const decrease = document.createElement('button');
      decrease.type = 'button';
      decrease.textContent = '−';
      decrease.setAttribute('aria-label', `Remove one ${entry.product.name}`);
      decrease.addEventListener('click', () => setCartQuantity(String(entry.productId), -1));
      const quantity = document.createElement('span');
      quantity.textContent = String(entry.quantity);
      const increase = document.createElement('button');
      increase.type = 'button';
      increase.textContent = '+';
      increase.disabled = entry.quantity >= 10;
      increase.setAttribute('aria-label', `Add one ${entry.product.name}`);
      increase.addEventListener('click', () => setCartQuantity(String(entry.productId), 1));
      controls.append(decrease, quantity, increase);
      line.append(details, controls);
      itemsRegion.appendChild(line);
    });

    const shipping = store.settings.shippingFeeMinor;
    [
      ['Subtotal', subtotal],
      ['Shipping', shipping],
      ['Total', subtotal + shipping],
    ].forEach(([label, amount], index) => {
      const row = document.createElement('div');
      row.className = index === 2 ? 'cart-popover-total' : '';
      const title = document.createElement('span');
      title.textContent = label;
      const value = document.createElement('strong');
      value.textContent = formatCartPrice(amount, store.settings.currency);
      row.append(title, value);
      totalsRegion.appendChild(row);
    });
  } catch (error) {
    if (sequence !== renderSequence) return;
    itemsRegion.replaceChildren();
    const message = document.createElement('p');
    message.className = 'cart-popover-empty error';
    message.textContent = error.message || 'Could not load your bag. Please try again.';
    itemsRegion.appendChild(message);
  }
}

function openCartPopover() {
  const button = document.getElementById('headerCartButton');
  const panel = getCartPopover();
  panel.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  renderCartPopover();
  panel.querySelector('.cart-popover-close').focus();
}

function updateCartBadge() {
  const badge = document.getElementById('headerCartCount');
  const button = document.getElementById('headerCartButton');
  if (!badge || !button) return;
  if (!button.dataset.dragEnabled) {
    button.dataset.dragEnabled = 'true';
    enableCartDragging(button);
  }

  const count = readCart().reduce((total, item) => {
    const quantity = Number(item && item.quantity);
    return total + (Number.isInteger(quantity) && quantity > 0 ? quantity : 0);
  }, 0);
  badge.textContent = String(count);
  badge.hidden = count === 0;
  button.setAttribute('aria-label', `Shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`);
  button.setAttribute('aria-expanded', String(Boolean(cartPopover && !cartPopover.hidden)));
  button.setAttribute('aria-controls', 'cartPopover');

  if (cartPopover && !cartPopover.hidden) renderCartPopover();
}

const cartButton = document.getElementById('headerCartButton');
if (cartButton) {
  cartButton.addEventListener('click', (event) => {
    event.preventDefault();
    if (cartPopover && !cartPopover.hidden) closeCartPopover();
    else openCartPopover();
  });
}

document.addEventListener('pointerdown', (event) => {
  if (
    cartPopover
    && !cartPopover.hidden
    && !cartPopover.contains(event.target)
    && event.target !== cartButton
  ) closeCartPopover();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeCartPopover(true);
});

window.updateCartBadge = updateCartBadge;
window.addEventListener('storage', (event) => {
  if (event.key === CART_BADGE_STORAGE_KEY) updateCartBadge();
});
window.addEventListener('candie-cart-updated', updateCartBadge);
updateCartBadge();
