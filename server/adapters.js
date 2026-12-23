import { ApiError, jsonResponse } from './http.js';

function parseBody(value) {
  if (value == null || value === '') return {};
  if (typeof value === 'object' && !Buffer.isBuffer(value)) {
    if (Array.isArray(value)) throw new ApiError(400, 'Request body must be a JSON object.');
    return value;
  }
  if (Buffer.isBuffer(value)) value = value.toString('utf8');
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new ApiError(400, 'Request body must be valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, 'Request body must be a JSON object.');
  }
  return parsed;
}

async function execute(route, request) {
  try {
    return await route({ ...request, body: parseBody(request.body) });
  } catch (error) {
    if (error instanceof ApiError) return jsonResponse(error.status, { error: error.message });
    if (error && (error.code === '42P01' || error.code === '42703')) {
      return jsonResponse(503, {
        error: 'The Neon database schema is missing or outdated. Run the latest database/schema.sql in the Neon SQL Editor.',
      });
    }
    console.error('Waitlist API request failed:', error);
    return jsonResponse(500, { error: 'The request could not be completed. Please try again later.' });
  }
}

export function createVercelHandler(route) {
  return async (request, response) => {
    const result = await execute(route, {
      method: request.method,
      body: request.body,
      headers: request.headers,
      query: request.query || {},
    });
    response.statusCode = result.status;
    for (const [name, value] of Object.entries(result.headers)) response.setHeader(name, value);
    response.end(Buffer.isBuffer(result.body) ? result.body : JSON.stringify(result.body));
  };
}

export function createNetlifyHandler(route) {
  return async (event) => {
    const rawBody = event.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : event.body;
    const result = await execute(route, {
      method: event.httpMethod,
      body: rawBody,
      headers: event.headers || {},
      query: event.queryStringParameters || {},
    });
    const isBinary = Buffer.isBuffer(result.body);
    return {
      statusCode: result.status,
      headers: result.headers,
      body: isBinary ? result.body.toString('base64') : JSON.stringify(result.body),
      ...(isBinary ? { isBase64Encoded: true } : {}),
    };
  };
}
