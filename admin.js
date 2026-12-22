const TOKEN_KEY = 'candieWaitlistAdminToken';
const LOGIN_ENDPOINT = '/api/admin-login';
const WAITLIST_SETTINGS_ENDPOINT = '/api/admin-settings';
const WAITLIST_SIGNUPS_ENDPOINT = '/api/admin-signups';
const REVIEWS_ENDPOINT = '/api/admin-reviews';
const STORE_ENDPOINT = '/api/admin-store';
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

let adminToken = sessionStorage.getItem(TOKEN_KEY);
let waitlistSignups = [];
let waitlistTotal = 0;
let earlySignupCount = 0;
let storeSettings = { currency: 'NGN', shippingFeeMinor: 0 };
let products = [];
let orders = [];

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
  const result = await response.json();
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
  productForm.reset();
  document.getElementById('productId').value = '';
  document.getElementById('productFormTitle').textContent = 'Add a perfume';
  document.getElementById('saveProductButton').textContent = 'Save product';
  document.getElementById('cancelProductEdit').hidden = true;
  showMessage(productMessage, '', false);
}

function renderProducts() {
  adminProducts.replaceChildren();
  document.getElementById('productsEmpty').hidden = products.length > 0;
  products.forEach((product) => {
    const card = document.createElement('article');
    card.className = 'product-admin-card';
    const imageWrap = document.createElement('div');
    imageWrap.className = 'product-admin-image';
    if (product.imageUrl) {
      const image = document.createElement('img');
      image.src = product.imageUrl;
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
    const status = document.createElement('span');
    status.className = `product-status${product.isDemo ? ' is-demo' : product.active ? ' is-active' : ''}`;
    status.textContent = product.isDemo ? 'DEMO · EDIT ME' : product.active ? 'Published' : 'Hidden';
    meta.append(price, status);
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

function editProduct(product) {
  document.getElementById('productId').value = product.id;
  document.getElementById('productName').value = product.name;
  document.getElementById('productSize').value = product.size;
  document.getElementById('productPrice').value = (product.priceMinor / 100).toFixed(2);
  document.getElementById('productDescription').value = product.description;
  document.getElementById('productImage').value = product.imageUrl;
  document.getElementById('productActive').checked = product.active;
  document.getElementById('confirmProductReal').checked = !product.isDemo;
  document.getElementById('productFormTitle').textContent = `Edit ${product.name}`;
  document.getElementById('saveProductButton').textContent = 'Update product';
  document.getElementById('cancelProductEdit').hidden = false;
  productForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!productForm.reportValidity()) return;
  const id = document.getElementById('productId').value;
  const button = document.getElementById('saveProductButton');
  button.disabled = true;
  showMessage(productMessage, '', false);
  const body = {
    resource: 'product',
    id,
    name: document.getElementById('productName').value,
    size: document.getElementById('productSize').value,
    price: Number(document.getElementById('productPrice').value),
    description: document.getElementById('productDescription').value,
    imageUrl: document.getElementById('productImage').value,
    active: document.getElementById('productActive').checked,
    confirmRealProduct: document.getElementById('confirmProductReal').checked,
  };
  try {
    await adminRequest(STORE_ENDPOINT, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
    resetProductForm();
    await loadStore();
    showMessage(productMessage, id ? 'Product updated.' : 'Product added.', false);
  } catch (error) {
    showMessage(productMessage, error.message, true);
  } finally {
    button.disabled = false;
  }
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
