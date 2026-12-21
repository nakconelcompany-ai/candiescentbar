import { createAdminSession, enforceAdminLoginRateLimit, requireAdmin } from './auth.js';
import { getSql } from './database.js';
import { ApiError, jsonResponse } from './http.js';

function methodNotAllowed(allowed) {
  return jsonResponse(405, { error: `Use ${allowed}.` });
}

function readSettingsRow(rows) {
  const row = rows[0];
  if (!row) throw new ApiError(503, 'Waitlist settings have not been initialized.');
  const earlySignupCount = Number(row.early_signup_count);
  if (
    typeof row.discount_label !== 'string'
    || !Number.isInteger(earlySignupCount)
    || earlySignupCount < 0
    || earlySignupCount > 5000
  ) {
    throw new ApiError(503, 'Waitlist settings are invalid.');
  }
  return {
    discount: row.discount_label,
    earlySignupCount,
  };
}

export async function publicSettingsRoute({ method }) {
  if (method !== 'GET') return methodNotAllowed('GET');
  const sql = getSql();
  const rows = await sql`
    SELECT discount_label, early_signup_count
    FROM waitlist_settings
    WHERE id = 1
  `;
  return jsonResponse(200, readSettingsRow(rows));
}

export async function signupRoute({ method, body }) {
  if (method !== 'POST') return methodNotAllowed('POST');
  if (body.website) return jsonResponse(201, { message: 'Thanks for joining the launch waitlist.' });

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!name || name.length > 100) throw new ApiError(400, 'Enter a name of 1 to 100 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  if (!/^(?=.*\d)[+().\-\s\d]{7,32}$/.test(phone)) {
    throw new ApiError(400, 'Enter a valid phone number.');
  }
  if (body.consent !== true) throw new ApiError(400, 'Please agree to receive launch updates.');

  const sql = getSql();
  await sql`
    INSERT INTO waitlist_signups (name, email, phone)
    VALUES (${name}, ${email}, ${phone})
    ON CONFLICT (email) DO NOTHING
  `;
  return jsonResponse(201, { message: 'Thanks for joining the launch waitlist. We’ll be in touch soon.' });
}

export async function adminLoginRoute({ method, body, headers }) {
  if (method !== 'POST') return methodNotAllowed('POST');
  if (typeof body.password !== 'string' || !body.password || body.password.length > 256) {
    throw new ApiError(400, 'Enter the admin password.');
  }
  await enforceAdminLoginRateLimit(headers);
  return jsonResponse(200, createAdminSession(body.password));
}

export async function adminSettingsRoute({ method, body, headers }) {
  requireAdmin(headers);
  const sql = getSql();

  if (method === 'GET') {
    const rows = await sql`
      SELECT discount_label, early_signup_count
      FROM waitlist_settings
      WHERE id = 1
    `;
    return jsonResponse(200, readSettingsRow(rows));
  }

  if (method !== 'PUT') return methodNotAllowed('GET or PUT');
  const discount = typeof body.discount === 'string' ? body.discount.trim() : '';
  const earlySignupCount = Number(body.earlySignupCount);
  if (discount.length > 100) throw new ApiError(400, 'Keep the discount details under 100 characters.');
  if (!Number.isInteger(earlySignupCount) || earlySignupCount < 0 || earlySignupCount > 5000) {
    throw new ApiError(400, 'Enter a whole number between 0 and 5000.');
  }

  const rows = await sql`
    UPDATE waitlist_settings
    SET discount_label = ${discount},
        early_signup_count = ${earlySignupCount},
        updated_at = now()
    WHERE id = 1
    RETURNING discount_label, early_signup_count
  `;
  return jsonResponse(200, readSettingsRow(rows));
}

export async function adminSignupsRoute({ method, body, headers }) {
  if (method !== 'GET' && method !== 'DELETE') return methodNotAllowed('GET or DELETE');
  requireAdmin(headers);

  const sql = getSql();
  if (method === 'DELETE') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!/^[1-9]\d{0,18}$/.test(id)) throw new ApiError(400, 'Invalid waitlist signup ID.');

    const deletedRows = await sql`
      DELETE FROM waitlist_signups
      WHERE id = ${id}
      RETURNING id
    `;
    if (!deletedRows.length) throw new ApiError(404, 'Waitlist signup not found.');
    return jsonResponse(200, { deleted: String(deletedRows[0].id) });
  }

  const settingsRows = await sql`
    SELECT discount_label, early_signup_count
    FROM waitlist_settings
    WHERE id = 1
  `;
  const { earlySignupCount } = readSettingsRow(settingsRows);
  const rows = await sql`
    SELECT
      id,
      name,
      email,
      phone,
      created_at,
      row_number() OVER (ORDER BY id ASC) AS position
    FROM waitlist_signups
    ORDER BY id ASC
    LIMIT 5000
  `;
  const countRows = await sql`SELECT count(*) AS total FROM waitlist_signups`;

  return jsonResponse(200, {
    earlySignupCount,
    total: Number(countRows[0].total),
    signups: rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      email: row.email,
      phone: row.phone,
      createdAt: row.created_at,
      position: Number(row.position),
    })),
  });
}

const FIREBASE_URL = 'https://candie-scent-bar-default-rtdb.firebaseio.com';

async function readFirebaseReviews(collection) {
  const response = await fetch(`${FIREBASE_URL}/${collection}.json`);
  if (!response.ok) throw new ApiError(502, 'Could not load review data.');
  const data = await response.json();
  return data ? Object.keys(data).map((id) => ({ id, ...data[id] })) : [];
}

async function firebaseMutation(path, method, body) {
  const response = await fetch(`${FIREBASE_URL}/${path}.json`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new ApiError(502, 'Could not update review data.');
}

export async function adminReviewsRoute({ method, body, headers }) {
  requireAdmin(headers);
  if (method === 'GET') {
    const [pending, published] = await Promise.all([
      readFirebaseReviews('pendingReviews'),
      readFirebaseReviews('reviews'),
    ]);
    return jsonResponse(200, { pending, published });
  }
  if (method !== 'POST') return methodNotAllowed('GET or POST');

  const id = typeof body.id === 'string' ? body.id : '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new ApiError(400, 'Invalid review ID.');

  if (body.action === 'approve') {
    const response = await fetch(`${FIREBASE_URL}/pendingReviews/${id}.json`);
    if (!response.ok) throw new ApiError(502, 'Could not load the pending review.');
    const review = await response.json();
    if (!review) throw new ApiError(404, 'The pending review no longer exists.');
    await firebaseMutation(`reviews/${id}`, 'PUT', review);
    await firebaseMutation(`pendingReviews/${id}`, 'DELETE');
  } else if (body.action === 'reject') {
    await firebaseMutation(`pendingReviews/${id}`, 'DELETE');
  } else if (body.action === 'delete-published') {
    await firebaseMutation(`reviews/${id}`, 'DELETE');
  } else {
    throw new ApiError(400, 'Unknown review action.');
  }

  return jsonResponse(200, { ok: true });
}
