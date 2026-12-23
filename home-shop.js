const homeShopGrid = document.getElementById('homeShopGrid');
const homeShopMessage = document.getElementById('homeShopMessage');

function homeFormatPrice(minor, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100);
}

function createHomeProduct(product, currency) {
  const card = document.createElement('article');
  card.className = 'product-card home-product-card';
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
  info.appendChild(name);
  if (product.size) {
    const size = document.createElement('p');
    size.className = 'product-size';
    size.textContent = product.size;
    info.appendChild(size);
  }
  const price = document.createElement('p');
  price.className = 'product-price';
  price.textContent = homeFormatPrice(product.priceMinor, currency);
  info.appendChild(price);
  if (product.isDemo) {
    const note = document.createElement('p');
    note.className = 'product-demo-note';
    note.textContent = 'Sample listing — update in Admin before selling.';
    info.appendChild(note);
  }
  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'btn btn-gold home-product-add';
  addButton.textContent = 'Add to bag';
  addButton.addEventListener('click', () => {
    let cart = [];
    try {
      const saved = JSON.parse(localStorage.getItem('candieScentBarCart') || '[]');
      if (Array.isArray(saved)) cart = saved;
    } catch (error) {
      console.error('Could not read the shopping bag:', error);
    }
    const item = cart.find((entry) => entry.productId === product.id);
    if (item) item.quantity = Math.min(10, item.quantity + 1);
    else cart.push({ productId: product.id, quantity: 1 });
    localStorage.setItem('candieScentBarCart', JSON.stringify(cart));
    window.updateCartBadge();
    window.dispatchEvent(new Event('candie-cart-updated'));
    addButton.textContent = 'Added to bag';
    setTimeout(() => { addButton.textContent = 'Add to bag'; }, 1200);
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
  } catch (error) {
    console.error('Could not load featured products:', error);
    homeShopMessage.textContent = 'Our collection is temporarily unavailable. Please visit the shop again soon.';
  }
}

loadHomeProducts();
