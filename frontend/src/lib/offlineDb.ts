import { openDB, IDBPDatabase } from 'idb';
import type { MenuCategory } from '../types/menu';

const DB_NAME    = 'cms-offline';
const DB_VERSION = 1;

async function getDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('menu')) {
        db.createObjectStore('menu', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pendingOrders')) {
        db.createObjectStore('pendingOrders', { keyPath: 'localId', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv');
      }
    },
  });
}

// ─── Menu cache ──────────────────────────────────────────────

export async function saveMenuToCache(categories: MenuCategory[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('kv', 'readwrite');
  await tx.store.put({ categories, ts: Date.now() }, 'menuCache');
  await tx.done;
}

export async function getMenuFromCache(): Promise<MenuCategory[] | null> {
  const db  = await getDb();
  const raw = await db.get('kv', 'menuCache') as { categories: MenuCategory[]; ts: number } | undefined;
  if (!raw) return null;
  if (Date.now() - raw.ts > 3_600_000) return null; // stale after 1h
  return raw.categories;
}

// ─── Pending orders (offline queue) ─────────────────────────

export interface PendingOrder {
  localId?:  number;
  payload:   object;
  createdAt: number;
  retries:   number;
}

export async function queuePendingOrder(order: object): Promise<void> {
  const db = await getDb();
  await db.add('pendingOrders', { payload: order, createdAt: Date.now(), retries: 0 });
}

export async function getPendingOrders(): Promise<PendingOrder[]> {
  const db = await getDb();
  return db.getAll('pendingOrders');
}

export async function removePendingOrder(localId: number): Promise<void> {
  const db = await getDb();
  await db.delete('pendingOrders', localId);
}
