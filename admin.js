const TOKEN_KEY = 'candieWaitlistAdminToken';
const LOGIN_ENDPOINT = '/api/admin-login';
const WAITLIST_SETTINGS_ENDPOINT = '/api/admin-settings';
const WAITLIST_SIGNUPS_ENDPOINT = '/api/admin-signups';
const REVIEWS_ENDPOINT = '/api/admin-reviews';
const RATING_STARS = { 5: '★★★★★', 4: '★★★★☆', 3: '★★★☆☆', 2: '★★☆☆☆', 1: '★☆☆☆☆' };

const loginPanel = document.getElementById('loginPanel');
const adminApp = document.getElementById('adminApp');
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const pendingList = document.getElementById('pendingList');
const pendingCount = document.getElementById('pendingCount');
const emptyState = document.getElementById('emptyState');
const publishedList = document.getElementById('publishedList');
const publishedCount = document.getElementById('publishedCount');
const publishedEmptyState = document.getElementById('publishedEmptyState');
const waitlistSettingsForm = document.getElementById('waitlistSettingsForm');
const waitlistMessage = document.getElementById('waitlistMessage');
const waitlistSummary = document.getElementById('waitlistSummary');
const waitlistRows = document.getElementById('waitlistRows');
const waitlistTableNote = document.getElementById('waitlistTableNote');

let adminToken = sessionStorage.getItem(TOKEN_KEY);
let waitlistSignups = [];
let waitlistTotal = 0;
let earlySignupCount = 0;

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

async function adminRequest(url, options) {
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

function addCell(row, value, className) {
  const cell = document.createElement('td');
  cell.textContent = value;
  if (className) cell.className = className;
  row.appendChild(cell);
}

function renderWaitlist(signups) {
  waitlistRows.replaceChildren();
  if (!signups.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 7;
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
    addCell(row, signup.phone);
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
  pendingCount.textContent = `${pending.length} waiting`;
  publishedCount.textContent = `${published.length} live`;
  emptyState.hidden = pending.length > 0;
  publishedEmptyState.hidden = published.length > 0;
}

async function loadAdminData() {
  const tasks = await Promise.allSettled([loadWaitlist(), loadReviews()]);
  if (tasks[0].status === 'rejected') showMessage(waitlistMessage, tasks[0].reason.message, true);
  if (tasks[1].status === 'rejected') {
    pendingList.textContent = tasks[1].reason.message;
    publishedList.replaceChildren();
    emptyState.hidden = true;
    publishedEmptyState.hidden = true;
  }
}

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

async function handleWaitlistDelete(signup, button) {
  const confirmed = confirm(
    `Permanently delete the waitlist signup for ${signup.email}? This cannot be undone. Later signups may move up for the early-bird offer.`,
  );
  if (!confirmed) return;

  button.disabled = true;
  button.textContent = 'Deleting…';
  showMessage(waitlistMessage, '', false);

  try {
    await adminRequest(WAITLIST_SIGNUPS_ENDPOINT, {
      method: 'DELETE',
      body: JSON.stringify({ id: signup.id }),
    });
  } catch (error) {
    showMessage(waitlistMessage, error.message, true);
    button.disabled = false;
    button.textContent = 'Delete';
    return;
  }

  try {
    await loadWaitlist();
    showMessage(waitlistMessage, 'Signup deleted.', false);
  } catch (error) {
    showMessage(waitlistMessage, `Signup deleted, but the list could not be refreshed: ${error.message}`, true);
    button.disabled = false;
    button.textContent = 'Delete';
  }
}

document.getElementById('refreshWaitlistButton').addEventListener('click', (event) => {
  refreshWaitlist(event.currentTarget);
});

document.getElementById('exportWaitlistButton').addEventListener('click', () => {
  const columns = ['Position', 'Name', 'Email', 'Phone', 'Registered', 'Offer'];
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
      signup.phone,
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

async function handleReviewAction(action, id, button) {
  if (action !== 'approve' && !confirm(action === 'reject'
    ? 'Reject and permanently delete this review submission?'
    : 'Permanently delete this published review? This cannot be undone.')) return;

  button.disabled = true;
  const previousText = button.textContent;
  button.textContent = action === 'approve' ? 'Approving…' : action === 'reject' ? 'Rejecting…' : 'Deleting…';
  try {
    const apiAction = action === 'delete-published' ? 'delete-published' : action;
    await adminRequest(REVIEWS_ENDPOINT, {
      method: 'POST',
      body: JSON.stringify({ action: apiAction, id }),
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
