const TOKEN_KEY = 'candieWaitlistAdminToken';
const LOGIN_ENDPOINT = '/api/admin-login';
const WAITLIST_SETTINGS_ENDPOINT = '/api/admin-settings';
const WAITLIST_SIGNUPS_ENDPOINT = '/api/admin-signups';
const REVIEWS_ENDPOINT = '/api/admin-reviews';
const STORE_ENDPOINT = '/api/admin-store';
const PRODUCT_IMAGES_ENDPOINT = '/api/admin-product-images';
const RATING_STARS = { 5: '★★★★★', 4: '★★★★☆', 3: '★★★☆☆', 2: '★★☆☆☆', 1: '★☆☆☆☆' };
const FULFILLMENT_LABELS = {
  pending: 'Awaiting payment',
  processing: 'Processing',
  shipped: 'Shipped',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const loginPanel = document.getElementById('loginPanel');
const adminApp = document.getElementById('adminApp');
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const waitlistSettingsForm = document.getElementById('waitlistSettingsForm');
const waitlistMessage = document.getElementById('waitlistMessage');
const waitlistSummary = document.getElementById('waitlistSummary');
const waitlistRows = document.getElementById('waitlistRows');
const waitlistTableNote = document.getElementById('waitlistTableNote');
const productForm = document.getElementById('productForm');
const productMessage = document.getElementById('productMessage');
const adminProducts = document.getElementById('adminProducts');
const ordersRows = document.getElementById('ordersRows');
const bulkProductPanel = document.getElementById('bulkProductPanel');
const bulkProductForm = document.getElementById('bulkProductForm');
const bulkProductEntries = document.getElementById('bulkProductEntries');
const bulkProductMessage = document.getElementById('bulkProductMessage');

let adminToken = sessionStorage.getItem(TOKEN_KEY);
let waitlistSignups = [];
let waitlistTotal = 0;
let earlySignupCount = 0;
let storeSettings = { currency: 'NGN', shippingFeeMinor: 0 };
let products = [];
let orders = [];
let editingProduct = null;
let editingLegacyImageUrl = '';
let pendingImageFiles = [];
let pendingImageUrls = new Map();

function showMessage(element, message, isError) {
  element.textContent = message;
  element.classList.toggle('error', isError);
}

function clearAdminSession() {
  adminToken = null;
  sessionStorage.removeItem(TOKEN_KEY);
  loginPanel.hidden = false;
  adminApp.hidden = true;
}

async function adminRequest(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body) headers.set('Content-Type', 'application/json');
  if (adminToken) headers.set('Authorization', `Bearer ${adminToken}`);
  const response = await fetch(url, { ...options, headers });
  const result = await response.json().catch(() => ({
    error: `The server returned an unexpected response (${response.status}). Please try again later.`,
  }));
  if (!response.ok) {
    if (response.status === 401 && adminToken) clearAdminSession();
    throw new Error(result.error || 'The request could not be completed.');
  }
  return result;
}

function formatPrice(minor, currency = storeSettings.currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(minor) / 100);
}

function addCell(row, value, className) {
  const cell = document.createElement('td');
  cell.textContent = value;
  if (className) cell.className = className;
  row.appendChild(cell);
  return cell;
}

function renderWaitlist(signups) {
  waitlistRows.replaceChildren();
  if (!signups.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 6;
    cell.textContent = 'No signups yet.';
    row.appendChild(cell);
    waitlistRows.appendChild(row);
  }
  signups.forEach((signup) => {
    const row = document.createElement('tr');
    const qualifies = signup.position <= earlySignupCount;
    addCell(row, String(signup.position));
    addCell(row, signup.name);
    addCell(row, signup.email);
    addCell(row, new Date(signup.createdAt).toLocaleString());
    addCell(row, qualifies ? 'Early-bird offer' : 'Standard list', qualifies ? 'offer-status' : '');
    const actionCell = document.createElement('td');
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'button delete-signup-button';
    deleteButton.textContent = 'Delete';
    deleteButton.addEventListener('click', () => handleWaitlistDelete(signup, deleteButton));
    actionCell.appendChild(deleteButton);
    row.appendChild(actionCell);
    waitlistRows.appendChild(row);
  });
  waitlistSummary.textContent = `${waitlistTotal} registered · ${Math.min(waitlistTotal, earlySignupCount)} currently qualify for the offer`;
  waitlistTableNote.textContent = waitlistTotal > signups.length
    ? `Showing the first ${signups.length} registrations. Export includes the registrations shown here.`
    : 'Registrations are shown in the order they joined.';
  document.getElementById('overviewWaitlist').textContent = String(waitlistTotal);
}

async function loadWaitlist() {
  const settings = await adminRequest(WAITLIST_SETTINGS_ENDPOINT, { method: 'GET' });
  const signupData = await adminRequest(WAITLIST_SIGNUPS_ENDPOINT, { method: 'GET' });
  document.getElementById('waitlistDiscount').value = settings.discount;
  document.getElementById('earlySignupCount').value = settings.earlySignupCount;
  waitlistSignups = signupData.signups;
  waitlistTotal = signupData.total;
  earlySignupCount = signupData.earlySignupCount;
  renderWaitlist(waitlistSignups);
}

function resetProductForm() {
  pendingImageUrls.forEach((url) => URL.revokeObjectURL(url));
  pendingImageUrls = new Map();
  productForm.reset();
  document.getElementById('productId').value = '';
  document.getElementById('productFormTitle').textContent = 'Add a perfume';
  document.getElementById('saveProductButton').textContent = 'Save product';
  document.getElementById('cancelProductEdit').hidden = true;
  editingProduct = null;
  editingLegacyImageUrl = '';
  pendingImageFiles = [];
  renderProductImagePreview();
  showMessage(productMessage, '', false);
}

function renderProductImagePreview() {
  const preview = document.getElementById('productImagePreview');
  preview.replaceChildren();
  const existingImages = editingProduct && Array.isArray(editingProduct.images) ? editingProduct.images : [];
  const renderImage = (url, label, onRemove) => {
    const item = document.createElement('div');
    item.className = 'product-image-item';
    const image = document.createElement('img');
    image.src = url;
    image.alt = label;
    item.appendChild(image);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove ${label}`);
    remove.addEventListener('click', onRemove);
    item.appendChild(remove);
    preview.appendChild(item);
  };
  existingImages.forEach((image) => {
    renderImage(image.url, image.fileName || 'product photo', () => removeProductImage(image.id));
  });
  if (editingLegacyImageUrl) {
    renderImage(editingLegacyImageUrl, 'legacy product photo', () => {
      editingLegacyImageUrl = '';
      renderProductImagePreview();
    });
  }
  pendingImageFiles.forEach((file) => {
    renderImage(pendingImageUrls.get(file), file.name, () => {
      pendingImageFiles = pendingImageFiles.filter((pendingFile) => pendingFile !== file);
      URL.revokeObjectURL(pendingImageUrls.get(file));
      pendingImageUrls.delete(file);
      renderProductImagePreview();
    });
  });
}

async function removeProductImage(id) {
  if (!confirm('Remove this product photo?')) return;
  try {
    await adminRequest(PRODUCT_IMAGES_ENDPOINT, {
      method: 'DELETE',
      body: JSON.stringify({ id }),
    });
    await loadStore();
  } catch (error) {
    showMessage(productMessage, error.message, true);
  }
}

function editProduct(product) {
  pendingImageUrls.forEach((url) => URL.revokeObjectURL(url));
  pendingImageUrls = new Map();
  editingProduct = product;
  editingLegacyImageUrl = product.imageUrl && !(product.images || []).some((image) => image.url === product.imageUrl)
    ? product.imageUrl
    : '';
  pendingImageFiles = [];
  document.getElementById('productImages').value = '';
  document.getElementById('productId').value = product.id;
  document.getElementById('productName').value = product.name;
  document.getElementById('productSize').value = product.size;
  document.getElementById('productStock').value = String(product.stockQuantity);
  document.getElementById('productPrice').value = (product.priceMinor / 100).toFixed(2);
  document.getElementById('productDescription').value = product.description;
  document.getElementById('productActive').checked = product.active;
  document.getElementById('confirmProductReal').checked = !product.isDemo;
  document.getElementById('productFormTitle').textContent = `Edit ${product.name}`;
  document.getElementById('saveProductButton').textContent = 'Update product';
  document.getElementById('cancelProductEdit').hidden = false;
  renderProductImagePreview();
  productForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function compressProductImage(file) {
  if (file.size > 20000000) throw new Error(`${file.name} is over 20 MB. Choose a smaller image.`);
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Could not read ${file.name}. Choose a valid JPEG, PNG, or WebP image.`);
  }
  try {
    if (bitmap.width * bitmap.height > 40000000) {
      throw new Error(`${file.name} has too many pixels to process safely.`);
    }
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare the selected image.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.72, 0.6, 0.48]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= 1400000) return blob;
    }
    throw new Error(`${file.name} could not be compressed below 1.4 MB. Choose a smaller image.`);
  } finally {
    bitmap.close();
  }
}

async function imageBlobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

async function uploadProductImage(productId, file) {
  const blob = await compressProductImage(file);
  await adminRequest(PRODUCT_IMAGES_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({
      productId,
      fileName: file.name,
      mimeType: 'image/jpeg',
      imageBase64: await imageBlobToBase64(blob),
    }),
  });
}

function renderProducts() {
  adminProducts.replaceChildren();
  document.getElementById('productsEmpty').hidden = products.length > 0;
  products.forEach((product) => {
    const card = document.createElement('article');
    card.className = 'product-admin-card';
    const imageWrap = document.createElement('div');
    imageWrap.className = 'product-admin-image';
    const primaryImageUrl = product.imageUrl
      || (Array.isArray(product.images) && product.images[0] ? product.images[0].url : '');
    if (primaryImageUrl) {
      const image = document.createElement('img');
      image.src = primaryImageUrl;
      image.alt = product.name;
      image.loading = 'lazy';
      image.onerror = () => {
        image.remove();
        imageWrap.textContent = 'CANDIE SCENT BAR';
      };
      imageWrap.appendChild(image);
    } else {
      imageWrap.textContent = 'CANDIE SCENT BAR';
    }

    const info = document.createElement('div');
    info.className = 'product-admin-info';
    const name = document.createElement('h3');
    name.textContent = product.name;
    const description = document.createElement('p');
    description.textContent = product.description || 'No description added.';
    const meta = document.createElement('div');
    meta.className = 'product-admin-meta';
    const price = document.createElement('strong');
    price.textContent = `${formatPrice(product.priceMinor)}${product.size ? ` · ${product.size}` : ''}`;
    const stock = document.createElement('span');
    stock.className = 'product-stock-count';
    stock.textContent = `Stock: ${product.stockQuantity}`;
    const status = document.createElement('span');
    const soldOut = product.active && product.stockQuantity === 0;
    status.className = `product-status${product.isDemo ? ' is-demo' : soldOut ? ' is-sold-out' : product.active ? ' is-active' : ''}`;
    status.textContent = product.isDemo ? 'DEMO · EDIT ME' : soldOut ? 'Sold out' : product.active ? 'Published' : 'Hidden';
    meta.append(price, stock, status);
    const actions = document.createElement('div');
    actions.className = 'product-admin-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'button button-secondary';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => editProduct(product));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button button-danger';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => deleteProduct(product, remove));
    actions.append(edit, remove);
    info.append(name, description, meta, actions);
    card.append(imageWrap, info);
    adminProducts.appendChild(card);
  });
  document.getElementById('overviewProducts').textContent = String(products.filter((product) => product.active).length);
}

async function deleteProduct(product, button) {
  if (!confirm(`Delete ${product.name} from the product catalog? Existing order records will be kept.`)) return;
  button.disabled = true;
  try {
    await adminRequest(STORE_ENDPOINT, {
      method: 'DELETE',
      body: JSON.stringify({ resource: 'product', id: product.id }),
    });
    await loadStore();
  } catch (error) {
    showMessage(productMessage, error.message, true);
    button.disabled = false;
  }
}

function renderOrders() {
  ordersRows.replaceChildren();
  document.getElementById('ordersEmpty').hidden = orders.length > 0;
  document.getElementById('overviewOrders').textContent = String(orders.length);
  orders.forEach((order) => {
    const row = document.createElement('tr');
    addCell(row, order.reference);
    const customer = document.createElement('td');
    customer.className = 'order-customer';
    const customerName = document.createElement('strong');
    customerName.textContent = order.customerName;
    const email = document.createElement('span');
    email.textContent = order.customerEmail;
    const address = document.createElement('span');
    address.className = 'order-address';
    address.textContent = `${order.address}, ${order.city}, ${order.country} · ${order.customerPhone}`;
    customer.append(customerName, email, address);
    row.appendChild(customer);

    const itemsCell = document.createElement('td');
    itemsCell.className = 'order-items';
    itemsCell.textContent = order.items.map((item) => `${item.name}${item.size ? ` (${item.size})` : ''} × ${item.quantity}`).join(', ');
    row.appendChild(itemsCell);
    addCell(row, formatPrice(order.totalMinor, order.currency));
    addCell(row, order.paymentStatus);
    const statusCell = document.createElement('td');
    const statusSelect = document.createElement('select');
    Object.entries(FULFILLMENT_LABELS).forEach(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      statusSelect.appendChild(option);
    });
    statusSelect.value = order.fulfillmentStatus;
    statusSelect.disabled = order.paymentStatus !== 'paid';
    statusSelect.addEventListener('change', () => updateOrderStatus(order, statusSelect));
    statusCell.appendChild(statusSelect);
    row.appendChild(statusCell);
    addCell(row, new Date(order.createdAt).toLocaleString());
    ordersRows.appendChild(row);
  });
}

async function updateOrderStatus(order, select) {
  select.disabled = true;
  try {
    await adminRequest(STORE_ENDPOINT, {
      method: 'PUT',
      body: JSON.stringify({ resource: 'order', id: order.id, fulfillmentStatus: select.value }),
    });
    order.fulfillmentStatus = select.value;
    showMessage(document.getElementById('ordersMessage'), `Order ${order.reference} updated.`, false);
  } catch (error) {
    showMessage(document.getElementById('ordersMessage'), error.message, true);
    select.value = order.fulfillmentStatus;
  } finally {
    select.disabled = order.paymentStatus !== 'paid';
  }
}

async function loadStore() {
  const data = await adminRequest(STORE_ENDPOINT, { method: 'GET' });
  storeSettings = data.settings;
  products = data.products;
  if (editingProduct) {
    editingProduct = products.find((product) => product.id === editingProduct.id) || null;
    renderProductImagePreview();
  }
  orders = data.orders;
  document.getElementById('storeCurrency').value = storeSettings.currency;
  document.getElementById('shippingFee').value = (storeSettings.shippingFeeMinor / 100).toFixed(2);
  document.getElementById('shippingRegions').value = storeSettings.shippingRegions;
  document.getElementById('shippingNote').value = storeSettings.shippingNote;
  const paystackStatus = document.getElementById('paystackStatus');
  paystackStatus.textContent = data.paystackConfigured
    ? 'Paystack secret key is configured. Checkout is ready, subject to your Paystack account and currency eligibility.'
    : 'Paystack is not connected yet. Add the secret key in your hosting environment before accepting payments.';
  renderProducts();
  renderOrders();
}

function formatReviewDate(value) {
  return value ? new Date(value).toLocaleString() : 'Unknown date';
}

function createReviewCard(review, isPending) {
  const card = document.createElement('article');
  card.className = isPending ? 'pending-card' : 'published-card';
  const stars = document.createElement('div');
  stars.className = 'pending-stars';
  stars.textContent = RATING_STARS[review.rating] || '★★★★★';
  card.appendChild(stars);
  const text = document.createElement('p');
  text.className = 'pending-text';
  text.textContent = `“${review.text || ''}”`;
  card.appendChild(text);
  const meta = document.createElement('p');
  meta.className = 'pending-meta';
  meta.textContent = `— ${review.name || 'Anonymous'} · submitted ${formatReviewDate(review.date)}`;
  card.appendChild(meta);
  const actions = document.createElement('div');
  actions.className = isPending ? 'pending-actions' : '';
  const actionButtons = isPending
    ? [['Approve', 'approve-btn', 'approve'], ['Reject', 'reject-btn', 'reject']]
    : [['Delete', 'delete-only-btn', 'delete-published']];
  actionButtons.forEach(([label, className, action]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', () => handleReviewAction(action, review.id, button));
    actions.appendChild(button);
  });
  card.appendChild(actions);
  return card;
}

async function loadReviews() {
  const data = await adminRequest(REVIEWS_ENDPOINT, { method: 'GET' });
  const pending = data.pending.sort((a, b) => new Date(a.date) - new Date(b.date));
  const published = data.published.sort((a, b) => new Date(b.date) - new Date(a.date));
  pendingList.replaceChildren(...pending.map((review) => createReviewCard(review, true)));
  publishedList.replaceChildren(...published.map((review) => createReviewCard(review, false)));
  document.getElementById('pendingCount').textContent = `${pending.length} waiting`;
  document.getElementById('publishedCount').textContent = `${published.length} live`;
  document.getElementById('emptyState').hidden = pending.length > 0;
  document.getElementById('publishedEmptyState').hidden = published.length > 0;
  document.getElementById('overviewReviews').textContent = String(pending.length);
}

async function loadAdminData() {
  const tasks = await Promise.allSettled([loadStore(), loadWaitlist(), loadReviews()]);
  if (tasks[0].status === 'rejected') {
    showMessage(productMessage, tasks[0].reason.message, true);
    showMessage(document.getElementById('settingsMessage'), tasks[0].reason.message, true);
  }
  if (tasks[1].status === 'rejected') showMessage(waitlistMessage, tasks[1].reason.message, true);
  if (tasks[2].status === 'rejected') {
    pendingList.textContent = tasks[2].reason.message;
    publishedList.replaceChildren();
    document.getElementById('emptyState').hidden = true;
    document.getElementById('publishedEmptyState').hidden = true;
    document.getElementById('overviewReviews').textContent = '—';
  }
}

function switchView(viewName) {
  document.querySelectorAll('.admin-view').forEach((view) => {
    const isCurrent = view.id === `view-${viewName}`;
    view.hidden = !isCurrent;
    view.classList.toggle('is-visible', isCurrent);
  });
  document.querySelectorAll('.admin-nav-item').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.view === viewName);
  });
  const currentButton = document.querySelector(`.admin-nav-item[data-view="${viewName}"]`);
  document.getElementById('pageTitle').textContent = currentButton ? currentButton.textContent.trim().replace(/^\d+/, '').trim() : 'Overview';
}

document.querySelectorAll('[data-view]').forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!loginForm.reportValidity()) return;
  const button = document.getElementById('unlockBtn');
  button.disabled = true;
  showMessage(loginMessage, '', false);
  try {
    const result = await adminRequest(LOGIN_ENDPOINT, {
      method: 'POST',
      body: JSON.stringify({ password: document.getElementById('passwordInput').value }),
    });
    adminToken = result.token;
    sessionStorage.setItem(TOKEN_KEY, adminToken);
    document.getElementById('passwordInput').value = '';
    loginPanel.hidden = true;
    adminApp.hidden = false;
    await loadAdminData();
  } catch (error) {
    showMessage(loginMessage, error.message, true);
  } finally {
    button.disabled = false;
  }
});

function updateBulkProductNumbers() {
  bulkProductEntries.querySelectorAll('.bulk-product-entry').forEach((entry, index) => {
    entry.querySelector('[data-bulk-number]').textContent = String(index + 1);
  });
}

function addBulkProductEntry() {
  const template = document.getElementById('bulkProductEntryTemplate');
  const entry = template.content.firstElementChild.cloneNode(true);
  const active = entry.querySelector('[data-bulk-field="active"]');
  const confirmation = entry.querySelector('[data-bulk-field="confirmRealProduct"]');
  const imageInput = entry.querySelector('[data-bulk-field="images"]');
  active.addEventListener('change', () => {
    confirmation.required = active.checked;
  });
  imageInput.addEventListener('change', () => {
    const fileNames = Array.from(imageInput.files || []).map((file) => file.name);
    entry.querySelector('[data-bulk-file-names]').textContent = fileNames.length
      ? fileNames.join(', ')
      : 'No photos selected.';
    imageInput.setCustomValidity('');
  });
  entry.querySelector('.bulk-product-remove').addEventListener('click', () => {
    if (
      entry.dataset.productId
      && !confirm('This product has already been created. Removing this entry will not delete the product. Continue?')
    ) return;
    entry.remove();
    updateBulkProductNumbers();
  });
  bulkProductEntries.appendChild(entry);
  updateBulkProductNumbers();
  showMessage(bulkProductMessage, '', false);
  entry.querySelector('[data-bulk-field="name"]').focus();
}

function validateBulkProductEntries() {
  let valid = true;
  bulkProductEntries.querySelectorAll('.bulk-product-entry').forEach((entry) => {
    const active = entry.querySelector('[data-bulk-field="active"]');
    const confirmation = entry.querySelector('[data-bulk-field="confirmRealProduct"]');
    const imageInput = entry.querySelector('[data-bulk-field="images"]');
    confirmation.required = active.checked;
    const files = Array.from(imageInput.files || []);
    const oversizedFile = files.find((file) => file.size > 20000000);
    const imageError = files.length > 10
      ? 'A product can have up to 10 photos.'
      : oversizedFile
        ? `${oversizedFile.name} is over 20 MB. Choose a smaller image.`
        : '';
    imageInput.setCustomValidity(imageError);
    if (imageError) valid = false;
  });
  return valid;
}

function setBulkProductSaving(saving) {
  document.getElementById('addBulkProductButton').disabled = saving;
  document.getElementById('saveBulkProductsButton').disabled = saving;
  bulkProductPanel.querySelector('#closeBulkProductsButton').disabled = saving;
  document.getElementById('toggleBulkProductsButton').disabled = saving;
  bulkProductEntries.querySelectorAll('.bulk-product-entry').forEach((entry) => {
    const productCreated = Boolean(entry.dataset.productId);
    entry.querySelectorAll('input, textarea, select').forEach((field) => {
      field.disabled = saving || productCreated;
    });
    entry.querySelector('.bulk-product-remove').disabled = saving;
  });
}

async function saveBulkProducts(event) {
  event.preventDefault();
  const entries = Array.from(bulkProductEntries.querySelectorAll('.bulk-product-entry'));
  if (!entries.length) {
    showMessage(bulkProductMessage, 'Add at least one product before saving.', true);
    return;
  }
  const entriesAreValid = validateBulkProductEntries();
  const formIsValid = bulkProductForm.reportValidity();
  if (!entriesAreValid || !formIsValid) return;

  setBulkProductSaving(true);
  showMessage(bulkProductMessage, '', false);
  let createdCount = 0;
  let completedCount = 0;
  let failureCount = 0;
  let shouldRefreshStore = false;

  for (const entry of entries) {
    const status = entry.querySelector('[data-bulk-status]');
    const value = (field) => entry.querySelector(`[data-bulk-field="${field}"]`).value;
    try {
      let productId = entry.dataset.productId;
      if (!productId) {
        status.textContent = `Saving ${value('name')}…`;
        const saved = await adminRequest(STORE_ENDPOINT, {
          method: 'POST',
          body: JSON.stringify({
            resource: 'product',
            name: value('name'),
            size: value('size'),
            stockQuantity: Number(value('stockQuantity')),
            price: Number(value('price')),
            description: value('description'),
            imageUrl: '',
            active: entry.querySelector('[data-bulk-field="active"]').checked,
            confirmRealProduct: entry.querySelector('[data-bulk-field="confirmRealProduct"]').checked,
          }),
        });
        productId = String(saved.product.id);
        entry.dataset.productId = productId;
        entry.dataset.uploadedImages = '0';
        createdCount += 1;
        shouldRefreshStore = true;
        setBulkProductSaving(true);
      }

      const imageInput = entry.querySelector('[data-bulk-field="images"]');
      const files = Array.from(imageInput.files || []);
      let uploadedImages = Number(entry.dataset.uploadedImages || 0);
      while (uploadedImages < files.length) {
        status.textContent = `Uploading photo ${uploadedImages + 1} of ${files.length} for ${value('name')}…`;
        await uploadProductImage(productId, files[uploadedImages]);
        uploadedImages += 1;
        entry.dataset.uploadedImages = String(uploadedImages);
      }
      entry.remove();
      completedCount += 1;
    } catch (error) {
      failureCount += 1;
      status.textContent = entry.dataset.productId
        ? `Product created, but a photo could not be uploaded: ${error.message} Save again to retry the remaining photos.`
        : `Could not save this product: ${error.message}`;
    }
  }

  let refreshError = '';
  if (shouldRefreshStore) {
    try {
      await loadStore();
    } catch (error) {
      refreshError = ` Products were saved, but the product list could not refresh: ${error.message}`;
    }
  }

  if (failureCount) {
    const createdMessage = createdCount ? `Created ${createdCount} product${createdCount === 1 ? '' : 's'}. ` : '';
    showMessage(
      bulkProductMessage,
      `${createdMessage}${failureCount} product entr${failureCount === 1 ? 'y needs' : 'ies need'} attention. See each entry for details.${refreshError}`,
      true,
    );
  } else if (createdCount) {
    showMessage(bulkProductMessage, `Added ${createdCount} product${createdCount === 1 ? '' : 's'}.${refreshError}`, Boolean(refreshError));
  } else if (completedCount) {
    showMessage(
      bulkProductMessage,
      `Finished photo uploads for ${completedCount} product${completedCount === 1 ? '' : 's'}.${refreshError}`,
      Boolean(refreshError),
    );
  }
  setBulkProductSaving(false);
}

document.getElementById('toggleBulkProductsButton').addEventListener('click', (event) => {
  bulkProductPanel.hidden = !bulkProductPanel.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!bulkProductPanel.hidden));
  if (!bulkProductPanel.hidden && !bulkProductEntries.children.length) addBulkProductEntry();
  if (!bulkProductPanel.hidden) bulkProductPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.getElementById('closeBulkProductsButton').addEventListener('click', () => {
  bulkProductPanel.hidden = true;
  document.getElementById('toggleBulkProductsButton').setAttribute('aria-expanded', 'false');
});
document.getElementById('addBulkProductButton').addEventListener('click', () => addBulkProductEntry());
bulkProductForm.addEventListener('submit', saveBulkProducts);

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!productForm.reportValidity()) return;
  const id = document.getElementById('productId').value;
  const button = document.getElementById('saveProductButton');
  const isActive = document.getElementById('productActive').checked;
  const confirmedRealProduct = document.getElementById('confirmProductReal').checked;
  const uploadedImages = editingProduct && Array.isArray(editingProduct.images) ? editingProduct.images.length : 0;
  if (isActive && !confirmedRealProduct) {
    showMessage(productMessage, 'Confirm the product details and price are accurate before publishing.', true);
    return;
  }
  if (uploadedImages + pendingImageFiles.length > 10) {
    showMessage(productMessage, 'A product can have up to 10 uploaded photos.', true);
    return;
  }
  button.disabled = true;
  showMessage(productMessage, '', false);
  const body = {
    resource: 'product',
    id,
    name: document.getElementById('productName').value,
    size: document.getElementById('productSize').value,
    stockQuantity: Number(document.getElementById('productStock').value),
    price: Number(document.getElementById('productPrice').value),
    description: document.getElementById('productDescription').value,
    imageUrl: editingLegacyImageUrl,
    active: isActive,
    confirmRealProduct: confirmedRealProduct,
  };
  try {
    const saved = await adminRequest(STORE_ENDPOINT, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
    const productId = id || saved.product.id;
    document.getElementById('productId').value = productId;
    if (!editingProduct) {
      editingProduct = { ...saved.product, images: [] };
      document.getElementById('productFormTitle').textContent = `Edit ${saved.product.name}`;
      document.getElementById('saveProductButton').textContent = 'Update product';
      document.getElementById('cancelProductEdit').hidden = false;
    }
    editingLegacyImageUrl = body.imageUrl;
    const imagesToUpload = pendingImageFiles.slice();
    let uploadError = null;
    let uploadedCount = 0;
    for (const file of imagesToUpload) {
      try {
        await uploadProductImage(productId, file);
        uploadedCount += 1;
        pendingImageFiles = pendingImageFiles.filter((pendingFile) => pendingFile !== file);
        URL.revokeObjectURL(pendingImageUrls.get(file));
        pendingImageUrls.delete(file);
        renderProductImagePreview();
      } catch (error) {
        uploadError = error;
        break;
      }
    }
    try {
      await loadStore();
    } catch (error) {
      if (uploadError) {
        showMessage(productMessage, `Product saved, but image upload stopped: ${uploadError.message} Store refresh also failed: ${error.message}`, true);
        return;
      }
      throw error;
    }
    if (uploadError) {
      showMessage(
        productMessage,
        `Product saved. Uploaded ${uploadedCount} of ${imagesToUpload.length} new photos. ${uploadError.message} The remaining selected photos are ready to retry.`,
        true,
      );
      return;
    }
    resetProductForm();
    showMessage(productMessage, id ? 'Product updated.' : 'Product added.', false);
  } catch (error) {
    showMessage(productMessage, error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('productImages').addEventListener('change', (event) => {
  const input = event.currentTarget;
  const chosenFiles = Array.from(input.files || []);
  const existingCount = editingProduct && Array.isArray(editingProduct.images) ? editingProduct.images.length : 0;
  const currentlySelected = pendingImageFiles.length;
  if (existingCount + currentlySelected + chosenFiles.length > 10) {
    input.value = '';
    showMessage(productMessage, 'A product can have up to 10 uploaded photos.', true);
    return;
  }
  const tooLarge = chosenFiles.find((file) => file.size > 20000000);
  if (tooLarge) {
    input.value = '';
    showMessage(productMessage, `${tooLarge.name} is over 20 MB. Choose a smaller image.`, true);
    return;
  }
  chosenFiles.forEach((file) => {
    pendingImageFiles.push(file);
    pendingImageUrls.set(file, URL.createObjectURL(file));
  });
  input.value = '';
  renderProductImagePreview();
  showMessage(productMessage, '', false);
});

document.getElementById('cancelProductEdit').addEventListener('click', resetProductForm);

document.getElementById('storeSettingsForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  showMessage(document.getElementById('settingsMessage'), '', false);
  try {
    const data = await adminRequest(STORE_ENDPOINT, {
      method: 'PUT',
      body: JSON.stringify({
        resource: 'settings',
        currency: document.getElementById('storeCurrency').value,
        shippingFee: Number(document.getElementById('shippingFee').value),
        shippingRegions: document.getElementById('shippingRegions').value,
        shippingNote: document.getElementById('shippingNote').value,
      }),
    });
    storeSettings = data.settings;
    showMessage(document.getElementById('settingsMessage'), 'Store settings saved.', false);
    renderProducts();
    renderOrders();
  } catch (error) {
    showMessage(document.getElementById('settingsMessage'), error.message, true);
  } finally {
    button.disabled = false;
  }
});

waitlistSettingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!waitlistSettingsForm.reportValidity()) return;
  const button = waitlistSettingsForm.querySelector('button[type="submit"]');
  button.disabled = true;
  showMessage(waitlistMessage, '', false);
  try {
    const settings = await adminRequest(WAITLIST_SETTINGS_ENDPOINT, {
      method: 'PUT',
      body: JSON.stringify({
        discount: document.getElementById('waitlistDiscount').value,
        earlySignupCount: Number(document.getElementById('earlySignupCount').value),
      }),
    });
    earlySignupCount = settings.earlySignupCount;
    renderWaitlist(waitlistSignups);
    showMessage(waitlistMessage, 'Launch offer saved.', false);
  } catch (error) {
    showMessage(waitlistMessage, error.message, true);
  } finally {
    button.disabled = false;
  }
});

async function refreshWaitlist(button) {
  button.disabled = true;
  showMessage(waitlistMessage, '', false);
  try {
    await loadWaitlist();
  } catch (error) {
    showMessage(waitlistMessage, error.message, true);
  } finally {
    button.disabled = false;
  }
}

document.getElementById('refreshWaitlistButton').addEventListener('click', (event) => refreshWaitlist(event.currentTarget));
document.getElementById('refreshOrdersButton').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await loadStore();
    showMessage(document.getElementById('ordersMessage'), 'Orders refreshed.', false);
  } catch (error) {
    showMessage(document.getElementById('ordersMessage'), error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('exportWaitlistButton').addEventListener('click', () => {
  const columns = ['Position', 'Name', 'Email', 'Registered', 'Offer'];
  const escapeCsv = (value) => {
    const text = String(value);
    const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const lines = [
    columns.map(escapeCsv).join(','),
    ...waitlistSignups.map((signup) => [
      signup.position,
      signup.name,
      signup.email,
      new Date(signup.createdAt).toISOString(),
      signup.position <= earlySignupCount ? 'Early-bird offer' : 'Standard list',
    ].map(escapeCsv).join(',')),
  ];
  const file = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'candie-perfume-waitlist.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function handleWaitlistDelete(signup, button) {
  if (!confirm(`Permanently delete the waitlist signup for ${signup.email}? This cannot be undone. Later signups may move up for the early-bird offer.`)) return;
  button.disabled = true;
  showMessage(waitlistMessage, '', false);
  try {
    await adminRequest(WAITLIST_SIGNUPS_ENDPOINT, {
      method: 'DELETE',
      body: JSON.stringify({ id: signup.id }),
    });
    await loadWaitlist();
    showMessage(waitlistMessage, 'Signup deleted.', false);
  } catch (error) {
    showMessage(waitlistMessage, error.message, true);
    button.disabled = false;
  }
}

async function handleReviewAction(action, id, button) {
  if (action !== 'approve' && !confirm(action === 'reject'
    ? 'Reject and permanently delete this review submission?'
    : 'Permanently delete this published review? This cannot be undone.')) return;
  button.disabled = true;
  const previousText = button.textContent;
  button.textContent = action === 'approve' ? 'Approving…' : action === 'reject' ? 'Rejecting…' : 'Deleting…';
  try {
    await adminRequest(REVIEWS_ENDPOINT, {
      method: 'POST',
      body: JSON.stringify({ action, id }),
    });
    await loadReviews();
  } catch (error) {
    console.error('Review moderation failed:', error);
    alert(error.message || 'Something went wrong updating this review.');
    button.disabled = false;
    button.textContent = previousText;
  }
}

document.getElementById('signOutButton').addEventListener('click', clearAdminSession);

if (adminToken) {
  loginPanel.hidden = true;
  adminApp.hidden = false;
  loadAdminData();
}
