import { randomUUID } from 'node:crypto';
import { createAdminSession, enforceAdminLoginRateLimit, requireAdmin } from './auth.js';
import { getSql } from './database.js';
import { ApiError, binaryResponse, jsonResponse } from './http.js';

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

const STORE_CURRENCIES = new Set(['NGN', 'GHS', 'ZAR', 'KES', 'USD']);
const FULFILLMENT_STATUSES = new Set(['pending', 'processing', 'shipped', 'completed', 'cancelled']);
const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function readImageBytes(value) {
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === 'string' && value.startsWith('\\x')) return Buffer.from(value.slice(2), 'hex');
  throw new ApiError(503, 'Stored product image could not be read.');
}

function mapProduct(row) {
  return {
    id: String(row.id),
    name: row.name,
    description: row.description,
    size: row.size_label,
    imageUrl: row.image_url,
    images: [],
    priceMinor: Number(row.price_minor),
    stockQuantity: Number(row.stock_quantity),
    active: row.is_active,
    isDemo: row.is_demo,
    createdAt: row.created_at,
  };
}

function attachProductImages(products, imageRows) {
  const imagesByProduct = new Map();
  for (const row of imageRows) {
    const productId = String(row.product_id);
    if (!imagesByProduct.has(productId)) imagesByProduct.set(productId, []);
    imagesByProduct.get(productId).push({
      id: row.id,
      fileName: row.file_name,
      url: `/api/product-image?id=${encodeURIComponent(row.id)}`,
    });
  }
  return products.map((product) => {
    const images = imagesByProduct.get(product.id) || [];
    return { ...product, images };
  });
}

function readStoreSettings(row) {
  if (!row || !STORE_CURRENCIES.has(row.currency.trim())) {
    throw new ApiError(503, 'Store settings have not been initialized.');
  }
  return {
    currency: row.currency.trim(),
    shippingFeeMinor: Number(row.shipping_fee_minor),
    shippingRegions: row.shipping_regions,
    shippingNote: row.shipping_note,
  };
}

function validateProduct(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const size = typeof body.size === 'string' ? body.size.trim() : '';
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
  const price = Number(body.price);
  const priceMinor = Math.round(price * 100);
  const stockQuantity = Number(body.stockQuantity);
  if (!name || name.length > 120) throw new ApiError(400, 'Product name must be 1 to 120 characters.');
  if (description.length > 2000) throw new ApiError(400, 'Product description must be under 2000 characters.');
  if (size.length > 40) throw new ApiError(400, 'Product size must be under 40 characters.');
  if (imageUrl.length > 1000) throw new ApiError(400, 'Product image URL must be under 1000 characters.');
  if (
    imageUrl
    && ((!imageUrl.startsWith('/') || imageUrl.startsWith('//')) && !/^https:\/\/[^ ]+$/i.test(imageUrl))
  ) {
    throw new ApiError(400, 'Use an https image URL or a site-relative image path.');
  }
  if (!Number.isFinite(price) || price <= 0 || priceMinor > 100000000) {
    throw new ApiError(400, 'Enter a valid product price greater than zero.');
  }
  if (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 1000000) {
    throw new ApiError(400, 'Enter a whole stock quantity between 0 and 1,000,000.');
  }
  if (typeof body.active !== 'boolean') throw new ApiError(400, 'Choose whether the product is published.');
  const confirmedRealProduct = body.confirmRealProduct === true;
  if (body.active && !confirmedRealProduct) {
    throw new ApiError(400, 'Confirm the product details and price are accurate before publishing.');
  }
  return {
    name,
    description,
    size,
    imageUrl,
    priceMinor,
    stockQuantity,
    active: body.active,
    confirmedRealProduct,
  };
}

export async function publicStoreRoute({ method }) {
  if (method !== 'GET') return methodNotAllowed('GET');
  const sql = getSql();
  const [settingsRows, productRows, imageRows] = await Promise.all([sql`
    SELECT currency, shipping_fee_minor, shipping_regions, shipping_note
    FROM store_settings
    WHERE id = 1
  `, sql`
    SELECT id, name, description, size_label, image_url, price_minor, stock_quantity,
      is_active, is_demo, created_at
    FROM store_products
    WHERE is_active = true
    ORDER BY created_at DESC, id DESC
  `, sql`
    SELECT images.id, images.product_id, images.file_name
    FROM store_product_images AS images
    JOIN store_products AS products ON products.id = images.product_id
    WHERE products.is_active = true
    ORDER BY images.sort_order, images.created_at, images.id
  `]);
  return jsonResponse(200, {
    settings: readStoreSettings(settingsRows[0]),
    products: attachProductImages(productRows.map(mapProduct), imageRows),
  });
}

export async function productImageRoute({ method, query }) {
  if (method !== 'GET') return methodNotAllowed('GET');
  const id = typeof query.id === 'string' ? query.id : '';
  if (!UUID_PATTERN.test(id)) throw new ApiError(400, 'Invalid product image ID.');
  const sql = getSql();
  const rows = await sql`
    SELECT images.image_data, images.mime_type
    FROM store_product_images AS images
    WHERE images.id = ${id}
  `;
  if (!rows.length) throw new ApiError(404, 'Product image not found.');
  return binaryResponse(200, readImageBytes(rows[0].image_data), rows[0].mime_type);
}

export async function adminProductImagesRoute({ method, body, headers }) {
  requireAdmin(headers);
  const sql = getSql();

  if (method === 'POST') {
    const productId = typeof body.productId === 'string' ? body.productId : '';
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    if (!/^[1-9]\d{0,18}$/.test(productId)) throw new ApiError(400, 'Invalid product ID.');
    if (!fileName || fileName.length > 180) throw new ApiError(400, 'Image filename must be 1 to 180 characters.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      throw new ApiError(400, 'Upload a JPEG, PNG, or WebP image.');
    }
    if (!imageBase64 || imageBase64.length > 1900000 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(imageBase64)) {
      throw new ApiError(400, 'Image data is invalid or too large. Choose a smaller image.');
    }
    const imageData = Buffer.from(imageBase64, 'base64');
    if (imageData.length > 1400000 || imageData.toString('base64') !== imageBase64) {
      throw new ApiError(400, 'Image must be 1.4 MB or smaller after compression.');
    }
    const isJpeg = mimeType === 'image/jpeg' && imageData[0] === 0xff && imageData[1] === 0xd8 && imageData[2] === 0xff;
    const isPng = mimeType === 'image/png' && imageData.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isWebp = mimeType === 'image/webp'
      && imageData.toString('ascii', 0, 4) === 'RIFF'
      && imageData.toString('ascii', 8, 12) === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) throw new ApiError(400, 'Image contents do not match the selected file type.');

    const productRows = await sql`SELECT id FROM store_products WHERE id = ${productId}`;
    if (!productRows.length) throw new ApiError(404, 'Product not found.');
    const countRows = await sql`
      SELECT count(*) AS total FROM store_product_images WHERE product_id = ${productId}
    `;
    const imageCount = Number(countRows[0].total);
    if (imageCount >= 10) throw new ApiError(400, 'A product can have up to 10 images.');
    const rows = await sql`
      INSERT INTO store_product_images (product_id, file_name, mime_type, image_data, sort_order)
      VALUES (${productId}, ${fileName}, ${mimeType}, decode(${imageBase64}, 'base64'), ${imageCount})
      RETURNING id, file_name
    `;
    return jsonResponse(201, {
      image: {
        id: rows[0].id,
        fileName: rows[0].file_name,
        url: `/api/product-image?id=${encodeURIComponent(rows[0].id)}`,
      },
    });
  }

  if (method === 'DELETE') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!UUID_PATTERN.test(id)) throw new ApiError(400, 'Invalid product image ID.');
    const rows = await sql`DELETE FROM store_product_images WHERE id = ${id} RETURNING id`;
    if (!rows.length) throw new ApiError(404, 'Product image not found.');
    return jsonResponse(200, { deleted: rows[0].id });
  }
  return methodNotAllowed('POST or DELETE');
}

export async function adminStoreRoute({ method, body, headers }) {
  requireAdmin(headers);
  const sql = getSql();

  if (method === 'GET') {
    const [settingsRows, productRows, imageRows, orderRows] = await Promise.all([
      sql`SELECT currency, shipping_fee_minor, shipping_regions, shipping_note FROM store_settings WHERE id = 1`,
      sql`
        SELECT id, name, description, size_label, image_url, price_minor, stock_quantity,
          is_active, is_demo, created_at
        FROM store_products ORDER BY created_at DESC, id DESC
      `,
      sql`
        SELECT images.id, images.product_id, images.file_name
        FROM store_product_images AS images
        ORDER BY images.sort_order, images.created_at, images.id
      `,
      sql`
        SELECT id, reference, customer_name, customer_email, customer_phone, shipping_address,
          shipping_city, shipping_country, currency, items, subtotal_minor, shipping_minor,
          total_minor, payment_status, fulfillment_status, created_at
        FROM store_orders ORDER BY created_at DESC LIMIT 200
      `,
    ]);
    return jsonResponse(200, {
      settings: readStoreSettings(settingsRows[0]),
      products: attachProductImages(productRows.map(mapProduct), imageRows),
      orders: orderRows.map((row) => ({
        id: String(row.id),
        reference: row.reference,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone,
        address: row.shipping_address,
        city: row.shipping_city,
        country: row.shipping_country,
        currency: row.currency.trim(),
        items: row.items,
        subtotalMinor: Number(row.subtotal_minor),
        shippingMinor: Number(row.shipping_minor),
        totalMinor: Number(row.total_minor),
        paymentStatus: row.payment_status,
        fulfillmentStatus: row.fulfillment_status,
        createdAt: row.created_at,
      })),
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.SITE_URL),
    });
  }

  if (body.resource === 'settings' && method === 'PUT') {
    const currency = typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : '';
    const shippingFee = Number(body.shippingFee);
    const shippingFeeMinor = Math.round(shippingFee * 100);
    const shippingRegions = typeof body.shippingRegions === 'string' ? body.shippingRegions.trim() : '';
    const shippingNote = typeof body.shippingNote === 'string' ? body.shippingNote.trim() : '';
    if (!STORE_CURRENCIES.has(currency)) throw new ApiError(400, 'Choose a supported store currency.');
    if (!Number.isFinite(shippingFee) || shippingFee < 0 || shippingFeeMinor > 100000000) {
      throw new ApiError(400, 'Enter a valid shipping fee of zero or more.');
    }
    if (!shippingRegions || shippingRegions.length > 200) {
      throw new ApiError(400, 'Enter shipping destinations (up to 200 characters).');
    }
    if (shippingNote.length > 500) throw new ApiError(400, 'Keep shipping notes under 500 characters.');
    const rows = await sql`
      UPDATE store_settings
      SET currency = ${currency},
          shipping_fee_minor = ${shippingFeeMinor},
          shipping_regions = ${shippingRegions},
          shipping_note = ${shippingNote},
          updated_at = now()
      WHERE id = 1
      RETURNING currency, shipping_fee_minor, shipping_regions, shipping_note
    `;
    return jsonResponse(200, { settings: readStoreSettings(rows[0]) });
  }

  if (body.resource === 'product' && method === 'POST') {
    const product = validateProduct(body);
    const rows = await sql`
      INSERT INTO store_products (
        name, description, size_label, image_url, price_minor, stock_quantity, is_active
      )
      VALUES (
        ${product.name}, ${product.description}, ${product.size}, ${product.imageUrl},
        ${product.priceMinor}, ${product.stockQuantity}, ${product.active}
      )
      RETURNING id, name, description, size_label, image_url, price_minor, stock_quantity,
        is_active, is_demo, created_at
    `;
    return jsonResponse(201, { product: mapProduct(rows[0]) });
  }

  if (body.resource === 'product' && method === 'PUT') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!/^[1-9]\d{0,18}$/.test(id)) throw new ApiError(400, 'Invalid product ID.');
    const product = validateProduct(body);
    const existingRows = await sql`SELECT is_demo FROM store_products WHERE id = ${id}`;
    if (!existingRows.length) throw new ApiError(404, 'Product not found.');
    const isDemo = Boolean(existingRows[0].is_demo && !product.confirmedRealProduct);
    const rows = await sql`
      UPDATE store_products
      SET name = ${product.name},
          description = ${product.description},
          size_label = ${product.size},
          image_url = ${product.imageUrl},
          price_minor = ${product.priceMinor},
          stock_quantity = ${product.stockQuantity},
          is_active = ${product.active},
          is_demo = ${isDemo},
          updated_at = now()
      WHERE id = ${id}
      RETURNING id, name, description, size_label, image_url, price_minor, stock_quantity,
        is_active, is_demo, created_at
    `;
    if (!rows.length) throw new ApiError(404, 'Product not found.');
    return jsonResponse(200, { product: mapProduct(rows[0]) });
  }

  if (body.resource === 'product' && method === 'DELETE') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!/^[1-9]\d{0,18}$/.test(id)) throw new ApiError(400, 'Invalid product ID.');
    const rows = await sql`DELETE FROM store_products WHERE id = ${id} RETURNING id`;
    if (!rows.length) throw new ApiError(404, 'Product not found.');
    return jsonResponse(200, { deleted: String(rows[0].id) });
  }

  if (body.resource === 'order' && method === 'PUT') {
    const id = typeof body.id === 'string' ? body.id : '';
    const fulfillmentStatus = typeof body.fulfillmentStatus === 'string' ? body.fulfillmentStatus : '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, 'Invalid order ID.');
    if (!FULFILLMENT_STATUSES.has(fulfillmentStatus)) throw new ApiError(400, 'Choose a valid order status.');
    const rows = await sql`
      UPDATE store_orders SET fulfillment_status = ${fulfillmentStatus}, updated_at = now()
      WHERE id = ${id} AND payment_status = 'paid'
      RETURNING id
    `;
    if (!rows.length) throw new ApiError(404, 'Order not found.');
    return jsonResponse(200, { updated: String(rows[0].id) });
  }

  return methodNotAllowed('GET, POST, PUT, or DELETE with a supported resource');
}

export async function paystackCheckoutRoute({ method, body }) {
  if (method !== 'POST') return methodNotAllowed('POST');
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  const siteUrl = process.env.SITE_URL;
  if (!secretKey || !siteUrl) {
    throw new ApiError(503, 'Online checkout is not configured yet.');
  }

  let callbackUrl;
  try {
    const parsedUrl = new URL(siteUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost') throw new Error('Invalid protocol');
    callbackUrl = `${parsedUrl.origin}/payment-return.html`;
  } catch {
    throw new ApiError(503, 'The store site URL is not configured correctly.');
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const country = typeof body.country === 'string' ? body.country.trim() : '';
  if (!name || name.length > 120) throw new ApiError(400, 'Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new ApiError(400, 'Enter a valid email address.');
  if (!phone || phone.length > 40) throw new ApiError(400, 'Enter a valid phone number.');
  if (!address || address.length > 300 || !city || city.length > 100 || !country || country.length > 100) {
    throw new ApiError(400, 'Enter a valid shipping address, city, and country.');
  }
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
    throw new ApiError(400, 'Your cart is empty or contains too many products.');
  }

  const quantities = new Map();
  for (const item of body.items) {
    const id = item && typeof item.productId === 'string' ? item.productId : '';
    const quantity = Number(item && item.quantity);
    if (!/^[1-9]\d{0,18}$/.test(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      throw new ApiError(400, 'Your cart contains an invalid product or quantity.');
    }
    quantities.set(id, (quantities.get(id) || 0) + quantity);
  }
  if ([...quantities.values()].some((quantity) => quantity > 10)) {
    throw new ApiError(400, 'A maximum of 10 of each product can be ordered.');
  }

  const sql = getSql();
  const [settingsRows, productRows] = await Promise.all([
    sql`SELECT currency, shipping_fee_minor, shipping_regions, shipping_note FROM store_settings WHERE id = 1`,
    sql`
      SELECT id, name, description, size_label, price_minor, stock_quantity, is_demo
      FROM store_products WHERE is_active = true ORDER BY id
    `,
  ]);
  const settings = readStoreSettings(settingsRows[0]);
  const allowedRegions = settings.shippingRegions.split(',').map((region) => region.trim().toLowerCase()).filter(Boolean);
  if (
    !allowedRegions.includes('worldwide')
    && !allowedRegions.includes('all countries')
    && !allowedRegions.includes(country.toLowerCase())
  ) {
    throw new ApiError(400, 'We are not currently shipping to that country.');
  }
  const productsById = new Map(productRows.map((product) => [String(product.id), product]));
  const items = [...quantities.entries()].map(([id, quantity]) => {
    const product = productsById.get(id);
    if (!product) throw new ApiError(400, 'A product in your cart is no longer available.');
    if (product.is_demo) throw new ApiError(400, 'This sample product is not available for purchase yet. The shop owner must update it in Admin first.');
    const stockQuantity = Number(product.stock_quantity);
    if (quantity > stockQuantity) {
      throw new ApiError(
        400,
        stockQuantity === 0
          ? `${product.name} is sold out.`
          : `Only ${stockQuantity} of ${product.name} remain in stock.`,
      );
    }
    return {
      productId: id,
      name: product.name,
      size: product.size_label,
      unitPriceMinor: Number(product.price_minor),
      quantity,
      lineTotalMinor: Number(product.price_minor) * quantity,
    };
  });
  const subtotalMinor = items.reduce((sum, item) => sum + item.lineTotalMinor, 0);
  const shippingMinor = settings.shippingFeeMinor;
  const totalMinor = subtotalMinor + shippingMinor;
  if (totalMinor > 100000000) throw new ApiError(400, 'Your order total is too large to process.');

  const reference = `CSB-${randomUUID()}`;
  await sql`
    INSERT INTO store_orders (
      reference, customer_name, customer_email, customer_phone, shipping_address,
      shipping_city, shipping_country, currency, items, subtotal_minor, shipping_minor, total_minor
    ) VALUES (
      ${reference}, ${name}, ${email}, ${phone}, ${address},
      ${city}, ${country}, ${settings.currency}, ${JSON.stringify(items)}::jsonb,
      ${subtotalMinor}, ${shippingMinor}, ${totalMinor}
    )
  `;

  let gatewayResponse;
  try {
    gatewayResponse = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: totalMinor,
        currency: settings.currency,
        reference,
        callback_url: callbackUrl,
        metadata: { order_reference: reference, customer_name: name },
      }),
    });
  } catch {
    await sql`UPDATE store_orders SET payment_status = 'failed', updated_at = now() WHERE reference = ${reference}`;
    throw new ApiError(502, 'Could not connect to Paystack. Please try again.');
  }

  const gatewayResult = await gatewayResponse.json().catch(() => null);
  const authorizationUrl = gatewayResult && gatewayResult.data && gatewayResult.data.authorization_url;
  if (!gatewayResponse.ok || !gatewayResult || gatewayResult.status !== true || typeof authorizationUrl !== 'string') {
    await sql`UPDATE store_orders SET payment_status = 'failed', updated_at = now() WHERE reference = ${reference}`;
    throw new ApiError(502, 'Paystack could not start checkout. Check your Paystack account and currency settings.');
  }

  let checkoutUrl;
  try {
    checkoutUrl = new URL(authorizationUrl);
  } catch {
    throw new ApiError(502, 'Paystack returned an invalid checkout link.');
  }
  if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.paystack.com') {
    throw new ApiError(502, 'Paystack returned an invalid checkout link.');
  }
  return jsonResponse(200, { authorizationUrl: checkoutUrl.toString() });
}

export async function paystackVerifyRoute({ method, query }) {
  if (method !== 'GET') return methodNotAllowed('GET');
  const reference = typeof query.reference === 'string' ? query.reference : '';
  if (!/^CSB-[0-9a-f-]{36}$/i.test(reference)) throw new ApiError(400, 'Invalid payment reference.');
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) throw new ApiError(503, 'Online checkout is not configured yet.');

  const sql = getSql();
  const orders = await sql`
    SELECT id, total_minor, currency, payment_status, fulfillment_status
    FROM store_orders WHERE reference = ${reference}
  `;
  if (!orders.length) throw new ApiError(404, 'Order not found.');
  const order = orders[0];
  if (order.payment_status === 'paid') {
    return jsonResponse(200, {
      paid: true,
      reference,
      stockAvailable: order.fulfillment_status !== 'cancelled',
    });
  }

  let verificationResponse;
  try {
    verificationResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } },
    );
  } catch {
    throw new ApiError(502, 'Could not verify payment with Paystack. Please try again.');
  }
  const verification = await verificationResponse.json().catch(() => null);
  const payment = verification && verification.data;
  if (
    !verificationResponse.ok
    || !verification
    || verification.status !== true
    || !payment
    || payment.status !== 'success'
    || payment.reference !== reference
    || Number(payment.amount) !== Number(order.total_minor)
    || payment.currency !== order.currency.trim()
  ) {
    return jsonResponse(200, { paid: false, reference });
  }

  const finalizedRows = await sql`
    WITH pending_order AS MATERIALIZED (
      SELECT id, items
      FROM store_orders
      WHERE reference = ${reference} AND payment_status = 'pending'
      FOR UPDATE
    ),
    requested AS MATERIALIZED (
      SELECT
        (line.item ->> 'productId')::bigint AS product_id,
        sum((line.item ->> 'quantity')::integer)::integer AS quantity
      FROM pending_order
      CROSS JOIN LATERAL jsonb_array_elements(pending_order.items) AS line(item)
      GROUP BY (line.item ->> 'productId')::bigint
    ),
    locked_products AS MATERIALIZED (
      SELECT products.id, products.stock_quantity, requested.quantity
      FROM store_products AS products
      JOIN requested ON requested.product_id = products.id
      ORDER BY products.id
      FOR UPDATE OF products
    ),
    inventory AS MATERIALIZED (
      SELECT
        count(*) = (SELECT count(*) FROM requested)
          AND coalesce(bool_and(stock_quantity >= quantity), false) AS available
      FROM locked_products
    ),
    decremented AS (
      UPDATE store_products AS products
      SET stock_quantity = products.stock_quantity - locked_products.quantity,
          updated_at = now()
      FROM locked_products, inventory
      WHERE inventory.available AND products.id = locked_products.id
      RETURNING products.id
    ),
    finalized AS (
      UPDATE store_orders AS orders
      SET payment_status = 'paid',
          fulfillment_status = CASE WHEN inventory.available THEN 'processing' ELSE 'cancelled' END,
          paid_at = now(),
          updated_at = now()
      FROM pending_order, inventory
      WHERE orders.id = pending_order.id
        AND (
          NOT inventory.available
          OR (SELECT count(*) FROM decremented) = (SELECT count(*) FROM requested)
        )
      RETURNING inventory.available AS stock_available
    )
    SELECT stock_available FROM finalized
  `;
  if (!finalizedRows.length) {
    const currentRows = await sql`
      SELECT payment_status FROM store_orders WHERE reference = ${reference}
    `;
    if (currentRows[0] && currentRows[0].payment_status === 'paid') {
      return jsonResponse(200, { paid: true, reference });
    }
    throw new ApiError(503, 'Payment was confirmed but the order could not be finalized. Contact the store with your payment reference.');
  }
  return jsonResponse(200, {
    paid: true,
    reference,
    stockAvailable: finalizedRows[0].stock_available,
  });
}

export async function signupRoute({ method, body }) {
  if (method !== 'POST') return methodNotAllowed('POST');
  if (body.website) return jsonResponse(201, { message: 'Thanks for joining the launch waitlist.' });

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!name || name.length > 100) throw new ApiError(400, 'Enter a name of 1 to 100 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  if (body.consent !== true) throw new ApiError(400, 'Please agree to receive launch updates.');

  const sql = getSql();
  await sql`
    INSERT INTO waitlist_signups (name, email)
    VALUES (${name}, ${email})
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
