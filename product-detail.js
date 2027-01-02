const detailStatus = document.getElementById('productDetailStatus');
const detailCard = document.getElementById('productDetail');
const detailImage = document.getElementById('productDetailImage');
const detailImageWrap = document.getElementById('productDetailImageWrap');
const detailThumbnails = document.getElementById('productDetailThumbnails');
const detailAddButton = document.getElementById('productDetailAdd');
const detailFeedback = document.getElementById('productDetailFeedback');
const detailQuantity = document.getElementById('productDetailQuantity');
let currentProduct = null;
let currentCart = [];

function readDetailCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('candieScentBarCart') || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function formatDetailPrice(minor, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100);
}

function showDetailError(message) {
  detailStatus.textContent = message;
  detailStatus.classList.add('is-error');
}

function updateDetailAddButton() {
  if (!currentProduct) return;
  const available = Number(currentProduct.stockQuantity);
  const item = currentCart.find((entry) => entry.productId === currentProduct.id);
  const quantity = item ? Number(item.quantity) : 0;
  const limit = Math.min(available, 10);
  const remaining = Math.max(0, limit - quantity);
  detailQuantity.max = String(Math.max(1, remaining));
  if (Number(detailQuantity.value) > remaining && remaining > 0) detailQuantity.value = String(remaining);
  detailQuantity.disabled = remaining <= 0;
  detailAddButton.disabled = remaining <= 0;
  detailAddButton.textContent = available <= 0 ? 'Sold out' : remaining <= 0 ? 'Maximum in bag' : 'Add to bag';
  const stockLabel = document.getElementById('productDetailStock');
  stockLabel.textContent = available > 0 ? `${available} available` : 'Currently sold out';
  stockLabel.classList.toggle('is-sold-out', available <= 0);
}

function showDetailImage(url, label) {
  detailImage.src = url;
  detailImage.alt = label;
  detailImage.hidden = false;
  detailImageWrap.querySelector('.product-detail-placeholder')?.remove();
  detailThumbnails.querySelectorAll('.product-detail-thumbnail').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.imageUrl === url);
  });
}

function renderProduct(product, currency) {
  currentProduct = product;
  const imageUrls = [...new Set([
    product.imageUrl,
    ...(Array.isArray(product.images) ? product.images.map((image) => image?.url) : []),
  ].filter((url) => typeof url === 'string' && url))];

  document.getElementById('productDetailName').textContent = product.name;
  document.getElementById('productDetailPrice').textContent = formatDetailPrice(product.priceMinor, currency);
  document.getElementById('productDetailDescription').textContent = product.description || 'A signature fragrance from Candie Scent Bar.';
  const size = document.getElementById('productDetailSize');
  size.textContent = product.size || '';
  size.hidden = !product.size;
  document.getElementById('productDetailDemo').hidden = !product.isDemo;
  document.getElementById('productBreadcrumbName').textContent = product.name;
  document.getElementById('productBreadcrumb').hidden = false;

  if (imageUrls.length) {
    showDetailImage(imageUrls[0], product.name);
    detailThumbnails.replaceChildren();
    imageUrls.forEach((url, index) => {
      const button = document.createElement('button');
      button.className = `product-detail-thumbnail${index === 0 ? ' is-active' : ''}`;
      button.type = 'button';
      button.dataset.imageUrl = url;
      button.setAttribute('aria-label', `Show product photo ${index + 1}`);
      const image = document.createElement('img');
      image.src = url;
      image.alt = '';
      image.loading = 'lazy';
      button.appendChild(image);
      button.addEventListener('click', () => showDetailImage(url, `${product.name}, photo ${index + 1}`));
      detailThumbnails.appendChild(button);
    });
  } else {
    detailImage.hidden = true;
    const placeholder = document.createElement('div');
    placeholder.className = 'product-detail-placeholder';
    placeholder.textContent = 'CANDIE SCENT BAR';
    detailImageWrap.appendChild(placeholder);
    detailThumbnails.replaceChildren();
  }

  detailStatus.hidden = true;
  detailCard.hidden = false;
  document.title = `${product.name} — Candie Scent Bar`;
  currentCart = readDetailCart();
  updateDetailAddButton();
}

detailAddButton.addEventListener('click', () => {
  if (!currentProduct) return;
  currentCart = readDetailCart();
  const available = Number(currentProduct.stockQuantity);
  const item = currentCart.find((entry) => entry.productId === currentProduct.id);
  const quantity = item ? Number(item.quantity) : 0;
  const requested = Number(detailQuantity.value);
  const remaining = Math.min(available, 10) - quantity;
  if (!Number.isInteger(requested) || requested < 1 || requested > remaining) {
    detailFeedback.textContent = `Choose a quantity from 1 to ${Math.max(0, remaining)}.`;
    updateDetailAddButton();
    return;
  }
  if (item) item.quantity = quantity + requested;
  else currentCart.push({ productId: currentProduct.id, quantity: requested });
  localStorage.setItem('candieScentBarCart', JSON.stringify(currentCart));
  window.updateCartBadge();
  window.dispatchEvent(new Event('candie-cart-updated'));
  detailFeedback.textContent = `${requested} ${requested === 1 ? 'item' : 'items'} added to your bag.`;
  detailQuantity.value = '1';
  updateDetailAddButton();
});

detailQuantity.addEventListener('input', () => {
  detailFeedback.textContent = '';
});

window.addEventListener('storage', (event) => {
  if (event.key !== 'candieScentBarCart') return;
  currentCart = readDetailCart();
  updateDetailAddButton();
});

async function loadProductDetails() {
  const productId = new URLSearchParams(window.location.search).get('id');
  if (!productId) {
    showDetailError('Choose a product from the collection to see its details.');
    return;
  }
  try {
    const response = await fetch('/api/store');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The collection could not be loaded.');
    const product = result.products.find((entry) => entry.id === productId);
    if (!product) {
      showDetailError('This product is no longer available. Browse the collection to see current products.');
      return;
    }
    renderProduct(product, result.settings.currency);
  } catch (error) {
    console.error('Could not load product details:', error);
    showDetailError('Product details are temporarily unavailable. Please try again.');
  }
}

loadProductDetails();
