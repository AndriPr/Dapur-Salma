import 'dotenv/config';
import { createSqliteAdapter } from './adapters/sqlite.js';
import { createSupabaseAdapter } from './adapters/supabase.js';

let cachedStore = null;

export function getStore() {
  if (cachedStore) return cachedStore;

  const useSqlite = process.env.DB_DRIVER === 'sqlite';
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;

  if (!useSqlite && supabaseUrl && supabaseSecret) {
    cachedStore = createSupabaseAdapter({
      url: supabaseUrl,
      secretKey: supabaseSecret,
    });
  } else {
    cachedStore = createSqliteAdapter();
  }

  return cachedStore;
}
