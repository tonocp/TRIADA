import { closeDatabase, getIndexedDb } from '@/data/database/indexeddb';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { vi, type MockInstance } from 'vitest';

export function openFakeDatabase(): void {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
}

export async function closeFakeDatabase(): Promise<void> {
  vi.restoreAllMocks();
  await closeDatabase();
  vi.unstubAllGlobals();
}

export async function abortOnWrite(position: number): Promise<MockInstance> {
  const database = await getIndexedDb();
  const prototype = Object.getPrototypeOf(
    database.transaction('budget_months').objectStore('budget_months'),
  ) as IDBObjectStore;
  const put = prototype.put;
  let writes = 0;
  return vi.spyOn(prototype, 'put').mockImplementation(function (
    this: IDBObjectStore,
    value: unknown,
  ) {
    const request = put.call(this, value);
    if (++writes === position) this.transaction.abort();
    return request;
  });
}
