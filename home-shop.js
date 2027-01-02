const homeShopGrid = document.getElementById('homeShopGrid');
const homeShopMessage = document.getElementById('homeShopMessage');

function updateHomeProductButtons() {
  let cart = [];
  try {
    const saved = JSON.parse(localStorage.getItem('candieScentBarCart') || '[]');
    if (Array.isArray(saved)) cart = saved;
  } catch (error) {
    console.error('Could not read the shopping bag:', error);
  }
  homeShopGrid.querySelectorAll('.home-product-add').forEach((button) => {
    const stockQuantity = Number(button.dataset.stockQuantity);
    const entry = cart.find((item) => item.productId === button.dataset.productId);
    const soldOut = stockQuantity <= 0;
    const atLimit = entry && entry.quantity >= stockQuantity;
    button.disabled = soldOut || Boolean(atLimit);
    button.textContent = soldOut ? 'Sold out' : atLimit ? 'Stock limit reached' : 'Add to bag';
  });
}

window.addEventListener('candie-cart-updated', updateHomeProductButtons);
window.addEventListener('storage', (event) => {
  if (event.key === 'candieScentBarCart') updateHomeProductButtons();
});

function homeFormatPrice(minor, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100);
}

function homeProductSummary(description, limit = 118) {
  const text = typeof description === 'string' ? description.trim().replace(/\s+/g, ' ') : '';
  if (text.length <= limit) return text;
  const cutoff = text.lastIndexOf(' ', limit - 1);
  return `${text.slice(0, cutoff > 70 ? cutoff : limit - 1).trimEnd()}…`;
}

function createHomeProduct(product, currency) {
  const card = document.createElement('article');
  card.className = 'product-card home-product-card';
  card.tabIndex = 0;
  card.setAttribute('role', 'link');
  card.setAttribute('aria-label', `View details for ${product.name}`);
  const detailsUrl = `/product?id=${encodeURIComponent(product.id)}`;
  card.addEventListener('click', (event) => {
    if (event.target.closest('button, a')) return;
    window.location.assign(detailsUrl);
  });
  card.addEventListener('keydown', (event) => {
    if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    window.location.assign(detailsUrl);
  });
  const imageWrap = document.createElement('div');
  imageWrap.className = 'product-image-wrap';
  if (product.isDemo) {
    const tag = document.createElement('span');
    tag.className = 'product-demo-tag';
    tag.textContent = 'Preview item';
    imageWrap.appendChild(tag);
  }
  const mainImageUrl = product.imageUrl || (Array.isArray(product.images) && product.images.length
    ? product.images[0].url
    : '');
  if (mainImageUrl) {
    const image = document.createElement('img');
    image.className = 'product-image';
    image.src = mainImageUrl;
    image.alt = product.name;
    image.loading = 'lazy';
    imageWrap.appendChild(image);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'product-image-placeholder';
    placeholder.textContent = 'CANDIE SCENT BAR';
    imageWrap.appendChild(placeholder);
  }
  const info = document.createElement('div');
  info.className = 'product-info';
  const name = document.createElement('h3');
  name.textContent = product.name;
  const detailsLink = document.createElement('a');
  detailsLink.className = 'product-details-link';
  detailsLink.href = detailsUrl;
  detailsLink.appendChild(name);
  info.appendChild(detailsLink);
  if (product.size) {
    const size = document.createElement('p');
    size.className = 'product-size';
    size.textContent = product.size;
    info.appendChild(size);
  }
  const summary = document.createElement('p');
  summary.className = 'product-card-description';
  summary.textContent = homeProductSummary(product.description);
  info.appendChild(summary);
  const price = document.createElement('p');
  price.className = 'product-price';
  price.textContent = homeFormatPrice(product.priceMinor, currency);
  info.appendChild(price);
  const stockQuantity = Number(product.stockQuantity);
  if (stockQuantity <= 0) {
    const soldOut = document.createElement('span');
    soldOut.className = 'product-sold-out home-product-sold-out';
    soldOut.textContent = 'Sold out';
    imageWrap.appendChild(soldOut);
  }
  if (product.isDemo) {
    const note = document.createElement('p');
    note.className = 'product-demo-note';
    note.textContent = 'Sample listing — update in Admin before selling.';
    info.appendChild(note);
  }
  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'btn btn-gold home-product-add';
  addButton.dataset.productId = product.id;
  addButton.dataset.stockQuantity = String(stockQuantity);
  addButton.textContent = stockQuantity <= 0 ? 'Sold out' : 'Add to bag';
  addButton.disabled = stockQuantity <= 0;
  addButton.addEventListener('click', () => {
    if (stockQuantity <= 0) return;
    let cart = [];
    try {
      const saved = JSON.parse(localStorage.getItem('candieScentBarCart') || '[]');
      if (Array.isArray(saved)) cart = saved;
    } catch (error) {
      console.error('Could not read the shopping bag:', error);
    }
    const item = cart.find((entry) => entry.productId === product.id);
    if (item && item.quantity >= stockQuantity) return;
    if (item) item.quantity = Math.min(stockQuantity, 10, item.quantity + 1);
    else cart.push({ productId: product.id, quantity: 1 });
    localStorage.setItem('candieScentBarCart', JSON.stringify(cart));
    window.updateCartBadge();
    window.dispatchEvent(new Event('candie-cart-updated'));
    const atLimit = cart.some((entry) => entry.productId === product.id && entry.quantity >= stockQuantity);
    addButton.textContent = atLimit ? 'Stock limit reached' : 'Added to bag';
    updateHomeProductButtons();
    if (!atLimit) setTimeout(updateHomeProductButtons, 1200);
  });
  info.appendChild(addButton);
  card.append(imageWrap, info);
  return card;
}

async function loadHomeProducts() {
  try {
    const response = await fetch('/api/store');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load the collection.');
    const products = result.products.slice(0, 3);
    if (!products.length) {
      homeShopMessage.textContent = 'Our signature collection is coming soon.';
      return;
    }
    homeShopMessage.remove();
    homeShopGrid.replaceChildren(...products.map((product) => createHomeProduct(product, result.settings.currency)));
    updateHomeProductButtons();
  } catch (error) {
    console.error('Could not load featured products:', error);
    homeShopMessage.textContent = 'Our collection is temporarily unavailable. Please visit the shop again soon.';
  }
}

loadHomeProducts();
