import { neon } from '@neondatabase/serverless';
import { ApiError } from './http.js';

let sql;

export function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new ApiError(503, 'The waitlist service is not configured.');
  }
  if (!sql) sql = neon(process.env.DATABASE_URL);
  return sql;
}
