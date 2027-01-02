const CART_KEY = 'candieScentBarCart';
const WISHLIST_KEY = 'candieScentBarWishlist';
const productGrid = document.getElementById('productGrid');
const shopMessage = document.getElementById('shopMessage');
const cartItemsElement = document.getElementById('cartItems');
const cartEmpty = document.getElementById('cartEmpty');
const cartTotals = document.getElementById('cartTotals');
const checkoutForm = document.getElementById('checkoutForm');
const checkoutMessage = document.getElementById('checkoutMessage');
const navToggle = document.getElementById('navToggle');
const mainNav = document.getElementById('mainNav');
const navBackdrop = document.getElementById('navBackdrop');
const cartPage = document.body.classList.contains('cart-page');
let store = null;
let cart = loadCart();
let wishlist = loadWishlist();
let favoritesOnly = false;
document.getElementById('year').textContent = new Date().getFullYear();

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  window.updateCartBadge();
  window.dispatchEvent(new Event('candie-cart-updated'));
}

window.addEventListener('candie-cart-updated', () => {
  cart = loadCart();
  renderCart();
});
window.addEventListener('storage', (event) => {
  if (event.key !== CART_KEY) return;
  cart = loadCart();
  renderCart();
});

function loadWishlist() {
  try {
    const saved = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveWishlist() {
  localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
}

function formatPrice(minor) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: store.settings.currency }).format(minor / 100);
}

function productCardSummary(description, limit = 135) {
  const text = typeof description === 'string' ? description.trim().replace(/\s+/g, ' ') : '';
  if (text.length <= limit) return text;
  const cutoff = text.lastIndexOf(' ', limit - 1);
  return `${text.slice(0, cutoff > 80 ? cutoff : limit - 1).trimEnd()}…`;
}

function closeMobileNav() {
  navToggle.classList.remove('is-open');
  navToggle.setAttribute('aria-expanded', 'false');
  mainNav.classList.remove('is-open');
  navBackdrop.classList.remove('is-open');
}

navToggle.addEventListener('click', () => {
  const willOpen = !mainNav.classList.contains('is-open');
  navToggle.classList.toggle('is-open', willOpen);
  navToggle.setAttribute('aria-expanded', String(willOpen));
  mainNav.classList.toggle('is-open', willOpen);
  navBackdrop.classList.toggle('is-open', willOpen);
});
navBackdrop.addEventListener('click', closeMobileNav);
mainNav.querySelectorAll('.nav-link').forEach((link) => link.addEventListener('click', closeMobileNav));

function makeProductCard(product) {
  const card = document.createElement('article');
  card.className = 'product-card';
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
  const uploadedImages = Array.isArray(product.images) ? product.images.filter((image) => image && image.url) : [];
  const displayImages = product.imageUrl
    ? [{ url: product.imageUrl }, ...uploadedImages.filter((image) => image.url !== product.imageUrl)]
    : uploadedImages;
  let mainImage;
  if (displayImages.length) {
    const image = document.createElement('img');
    image.className = 'product-image';
    image.src = displayImages[0].url;
    image.alt = product.name;
    image.loading = 'lazy';
    image.onerror = () => {
      image.remove();
      const placeholder = document.createElement('div');
      placeholder.className = 'product-image-placeholder';
      placeholder.textContent = 'CANDIE SCENT BAR';
      imageWrap.appendChild(placeholder);
    };
    imageWrap.appendChild(image);
    mainImage = image;
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'product-image-placeholder';
    placeholder.textContent = 'CANDIE SCENT BAR';
    imageWrap.appendChild(placeholder);
  }
  if (product.isDemo) {
    const demoTag = document.createElement('span');
    demoTag.className = 'product-demo-tag';
    demoTag.textContent = 'Preview item';
    imageWrap.appendChild(demoTag);
  }
  const stockQuantity = Number(product.stockQuantity);
  if (stockQuantity <= 0) {
    const soldOutTag = document.createElement('span');
    soldOutTag.className = 'product-sold-out';
    soldOutTag.textContent = 'Sold out';
    imageWrap.appendChild(soldOutTag);
  }
  const favoriteButton = document.createElement('button');
  favoriteButton.type = 'button';
  favoriteButton.className = 'product-favorite';
  favoriteButton.textContent = wishlist.includes(product.id) ? '♥' : '♡';
  favoriteButton.setAttribute('aria-label', wishlist.includes(product.id) ? `Remove ${product.name} from favorites` : `Add ${product.name} to favorites`);
  favoriteButton.setAttribute('aria-pressed', String(wishlist.includes(product.id)));
  favoriteButton.addEventListener('click', () => toggleFavorite(product.id));
  imageWrap.appendChild(favoriteButton);
  let thumbnails;
  if (displayImages.length > 1) {
    thumbnails = document.createElement('div');
    thumbnails.className = 'product-image-thumbnails';
    displayImages.forEach((productImage, index) => {
      const thumbnail = document.createElement('button');
      thumbnail.type = 'button';
      thumbnail.className = `product-image-thumbnail${index === 0 ? ' is-active' : ''}`;
      thumbnail.setAttribute('aria-label', `Show product image ${index + 1}`);
      const thumbnailImage = document.createElement('img');
      thumbnailImage.src = productImage.url;
      thumbnailImage.alt = '';
      thumbnailImage.loading = 'lazy';
      thumbnail.appendChild(thumbnailImage);
      thumbnail.addEventListener('click', () => {
        mainImage.src = productImage.url;
        thumbnails.querySelectorAll('.product-image-thumbnail').forEach((button) => {
          button.classList.toggle('is-active', button === thumbnail);
        });
      });
      thumbnails.appendChild(thumbnail);
    });
  }
  const info = document.createElement('div');
  info.className = 'product-info';
  const title = document.createElement('h2');
  title.textContent = product.name;
  const detailsLink = document.createElement('a');
  detailsLink.className = 'product-details-link';
  detailsLink.href = detailsUrl;
  detailsLink.appendChild(title);
  info.appendChild(detailsLink);
  if (product.size) {
    const size = document.createElement('p');
    size.className = 'product-size';
    size.textContent = product.size;
    info.appendChild(size);
  }
  const description = document.createElement('p');
  description.className = 'product-description';
  description.textContent = productCardSummary(product.description);
  info.appendChild(description);
  if (product.isDemo) {
    const demoNote = document.createElement('p');
    demoNote.className = 'product-demo-note';
    demoNote.textContent = 'Preview only — update this sample in Admin before accepting orders.';
    info.appendChild(demoNote);
  }
  const buyRow = document.createElement('div');
  buyRow.className = 'product-buy-row';
  const price = document.createElement('span');
  price.className = 'product-price';
  price.textContent = formatPrice(product.priceMinor);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-gold product-add';
  button.dataset.productId = product.id;
  button.disabled = stockQuantity <= 0;
  button.textContent = stockQuantity <= 0 ? 'Sold out' : 'Add to bag';
  button.addEventListener('click', () => changeQuantity(product.id, 1));
  buyRow.append(price, button);
  info.appendChild(buyRow);
  card.append(imageWrap);
  if (thumbnails) card.appendChild(thumbnails);
  card.appendChild(info);
  return card;
}

function toggleFavorite(productId) {
  wishlist = wishlist.includes(productId)
    ? wishlist.filter((id) => id !== productId)
    : [...wishlist, productId];
  saveWishlist();
  renderProducts();
}

function renderProducts() {
  if (!store || !productGrid) return;
  const searchTerm = document.getElementById('productSearch').value.trim().toLowerCase();
  const sortOrder = document.getElementById('productSort').value;
  let visibleProducts = store.products.filter((product) => {
    const matchesSearch = `${product.name} ${product.size} ${product.description}`.toLowerCase().includes(searchTerm);
    return matchesSearch && (!favoritesOnly || wishlist.includes(product.id));
  });
  if (sortOrder === 'price-low') visibleProducts = visibleProducts.sort((a, b) => a.priceMinor - b.priceMinor);
  if (sortOrder === 'price-high') visibleProducts = visibleProducts.sort((a, b) => b.priceMinor - a.priceMinor);
  if (sortOrder === 'newest') visibleProducts = visibleProducts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  productGrid.replaceChildren(...visibleProducts.map(makeProductCard));
  document.getElementById('resultsCount').textContent = visibleProducts.length
    ? `Showing ${visibleProducts.length} of ${store.products.length} perfumes`
    : 'No perfumes match your search.';
}

function changeQuantity(productId, delta) {
  const product = store && store.products.find((item) => item.id === productId);
  const entry = cart.find((item) => item.productId === productId);
  if (
    delta > 0
    && (
      !product
      || Number(product.stockQuantity) <= 0
      || entry && entry.quantity >= Number(product.stockQuantity)
    )
  ) return;
  if (entry) {
    entry.quantity += delta;
    if (entry.quantity <= 0) cart = cart.filter((item) => item.productId !== productId);
    else if (entry.quantity > 10) entry.quantity = 10;
  } else if (delta > 0) {
    cart.push({ productId, quantity: 1 });
  }
  saveCart();
  renderCart();
  updateProductButtons();
}

function updateProductButtons() {
  if (!store || !productGrid) return;
  productGrid.querySelectorAll('.product-add[data-product-id]').forEach((button) => {
    const product = store.products.find((item) => item.id === button.dataset.productId);
    if (!product) return;
    const inCart = cart.find((item) => item.productId === product.id);
    const stockQuantity = Number(product.stockQuantity);
    const soldOut = stockQuantity <= 0;
    const atLimit = inCart && inCart.quantity >= stockQuantity;
    button.disabled = soldOut || Boolean(atLimit);
    button.textContent = soldOut ? 'Sold out' : atLimit ? 'Stock limit reached' : 'Add to bag';
  });
}

function renderCart() {
  if (!store || !cartItemsElement) return;
  cart = cart.filter((item) => store.products.some((product) => product.id === item.productId));
  cartItemsElement.replaceChildren();
  const products = new Map(store.products.map((product) => [product.id, product]));
  const cartEntries = cart.map((entry) => ({ ...entry, product: products.get(entry.productId) })).filter((entry) => entry.product);
  cartEmpty.hidden = cartEntries.length > 0;
  cartTotals.hidden = cartEntries.length === 0;
  checkoutForm.hidden = cartEntries.length === 0;
  const clearCartButton = document.getElementById('clearCartButton');
  if (clearCartButton) clearCartButton.hidden = cartEntries.length === 0;
  if (!cartEntries.length) return;
  const demoItemsInCart = cartEntries.some((entry) => entry.product.isDemo);
  const insufficientStock = cartEntries.some((entry) => entry.quantity > Number(entry.product.stockQuantity));
  const checkoutButton = checkoutForm.querySelector('.checkout-button');
  checkoutButton.disabled = demoItemsInCart || insufficientStock;
  checkoutButton.textContent = demoItemsInCart
    ? 'Update preview items in Admin to enable checkout'
    : insufficientStock
      ? 'Update quantities to continue'
    : 'Continue to secure payment';
  checkoutMessage.textContent = demoItemsInCart
    ? 'These are sample products. Edit them in Admin before accepting customer orders.'
    : insufficientStock
      ? 'Some items are sold out or your quantity is above the available stock. Update your bag to continue.'
      : '';
  checkoutMessage.classList.toggle('error', false);

  let subtotal = 0;
  cartEntries.forEach((entry) => {
    const lineTotal = entry.product.priceMinor * entry.quantity;
    subtotal += lineTotal;
    const line = document.createElement('div');
    line.className = 'cart-line';
    const imageWrap = document.createElement('div');
    imageWrap.className = 'cart-line-image-wrap';
    const imageUrl = entry.product.imageUrl
      || (Array.isArray(entry.product.images) && entry.product.images[0] ? entry.product.images[0].url : '');
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'cart-line-image';
      image.src = imageUrl;
      image.alt = entry.product.name;
      image.loading = 'lazy';
      image.onerror = () => {
        image.remove();
        imageWrap.classList.add('is-placeholder');
        imageWrap.textContent = 'CSB';
      };
      imageWrap.appendChild(image);
    } else {
      imageWrap.classList.add('is-placeholder');
      imageWrap.textContent = 'CSB';
    }
    const description = document.createElement('div');
    const name = document.createElement('h3');
    name.textContent = entry.product.name;
    description.appendChild(name);
    if (entry.product.size) {
      const size = document.createElement('p');
      size.textContent = entry.product.size;
      description.appendChild(size);
    }
    if (entry.quantity > Number(entry.product.stockQuantity)) {
      const stockNotice = document.createElement('p');
      stockNotice.className = 'cart-stock-notice';
      stockNotice.textContent = Number(entry.product.stockQuantity) > 0
        ? `Only ${entry.product.stockQuantity} available. Reduce the quantity to continue.`
        : 'Sold out. Remove this item or check back later.';
      description.appendChild(stockNotice);
    }
    const controls = document.createElement('div');
    controls.className = 'quantity-controls';
    const decrease = document.createElement('button');
    decrease.type = 'button';
    decrease.setAttribute('aria-label', `Remove one ${entry.product.name}`);
    decrease.textContent = '−';
    decrease.addEventListener('click', () => changeQuantity(entry.productId, -1));
    const quantity = document.createElement('span');
    quantity.textContent = String(entry.quantity);
    const increase = document.createElement('button');
    increase.type = 'button';
    increase.setAttribute('aria-label', `Add one ${entry.product.name}`);
    increase.textContent = '+';
    increase.disabled = entry.quantity >= Math.min(10, Number(entry.product.stockQuantity));
    increase.addEventListener('click', () => changeQuantity(entry.productId, 1));
    controls.append(decrease, quantity, increase);
    const total = document.createElement('span');
    total.className = 'cart-line-total';
    total.textContent = formatPrice(lineTotal);
    line.append(imageWrap, description, controls, total);
    cartItemsElement.appendChild(line);
  });

  const shipping = store.settings.shippingFeeMinor;
  document.getElementById('cartSubtotal').textContent = formatPrice(subtotal);
  document.getElementById('cartShipping').textContent = formatPrice(shipping);
  document.getElementById('cartTotal').textContent = formatPrice(subtotal + shipping);
  document.getElementById('shippingDetails').textContent =
    `${store.settings.shippingRegions}${store.settings.shippingNote ? ` · ${store.settings.shippingNote}` : ''}`;
  updateProductButtons();
}

const clearCartButton = document.getElementById('clearCartButton');
if (clearCartButton) {
  clearCartButton.addEventListener('click', () => {
    cart = [];
    saveCart();
    renderCart();
  });
}

const productSearch = document.getElementById('productSearch');
const productSort = document.getElementById('productSort');
const wishlistFilter = document.getElementById('wishlistFilter');
if (productSearch) productSearch.addEventListener('input', renderProducts);
if (productSort) productSort.addEventListener('change', renderProducts);
if (wishlistFilter) {
  wishlistFilter.addEventListener('click', (event) => {
    favoritesOnly = !favoritesOnly;
    event.currentTarget.setAttribute('aria-pressed', String(favoritesOnly));
    event.currentTarget.textContent = favoritesOnly ? '♥ Favorites only' : '♡ Favorites';
    renderProducts();
  });
}

if (checkoutForm) checkoutForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!checkoutForm.reportValidity() || !cart.length) return;
  const button = checkoutForm.querySelector('.checkout-button');
  button.disabled = true;
  button.textContent = 'Connecting to secure checkout…';
  checkoutMessage.classList.remove('error');
  checkoutMessage.textContent = '';
  const formData = new FormData(checkoutForm);
  try {
    const response = await fetch('/api/paystack-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: formData.get('name'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        country: formData.get('country'),
        city: formData.get('city'),
        address: formData.get('address'),
        items: cart,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not start checkout.');
    const checkoutUrl = new URL(result.authorizationUrl);
    if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.paystack.com') {
      throw new Error('The secure checkout link was not valid.');
    }
    window.location.assign(checkoutUrl.toString());
  } catch (error) {
    console.error('Checkout initialization failed:', error);
    checkoutMessage.textContent = error.message || 'Checkout failed. Please try again.';
    checkoutMessage.classList.add('error');
    button.disabled = false;
    button.textContent = 'Continue to secure payment';
  }
});

async function loadStore() {
  try {
    const response = await fetch('/api/store');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load the shop.');
    store = result;
    renderCart();
    if (cartPage) {
      shopMessage.remove();
      return;
    }
    if (!store.products.length) {
      shopMessage.textContent = 'Our perfume collection is coming soon. Please check back shortly.';
      return;
    }
    shopMessage.remove();
    document.getElementById('shopToolbar').hidden = false;
    document.getElementById('resultsCount').hidden = false;
    renderProducts();
  } catch (error) {
    console.error('Could not load the product catalog:', error);
    shopMessage.textContent = cartPage
      ? 'Your bag is temporarily unavailable. Please refresh the page.'
      : 'The shop is temporarily unavailable. Please try again later.';
  }
}

loadStore();
