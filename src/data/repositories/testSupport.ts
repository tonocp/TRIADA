import { closeDatabase, indexedDbStores } from '@/data/database/indexeddb';
import { generateUUID, getCurrentTimestamp } from '@/data/database/utils';
import { DEFAULT_GROUP_SPLIT, type CreateBudgetYearInput } from '@/domain/entities';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { vi, type MockInstance } from 'vitest';

async function currentDatabase(): Promise<IDBDatabase> {
  return (await import('@/data/database/indexeddb')).getIndexedDb();
}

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
  const database = await currentDatabase();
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

export async function seedEmptyYear(input: CreateBudgetYearInput): Promise<{ id: string }> {
  const database = await currentDatabase();
  const id = generateUUID();
  const now = getCurrentTimestamp();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(indexedDbStores.budgetYears, 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore(indexedDbStores.budgetYears).put({
      id,
      monthly_income: input.monthlyIncome,
      year: input.year,
      currency: input.currency,
      split: input.split ?? DEFAULT_GROUP_SPLIT,
      created_at: now,
      updated_at: now,
    });
  });
  return { id };
}
