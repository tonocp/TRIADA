import { closeDatabase } from '@/data/database/indexeddb';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { indexedDbBudgetRepository as repository } from './BudgetRepository.indexeddb';

describe('one-off income', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await closeDatabase();
    vi.unstubAllGlobals();
  });

  it('applies the usual split once, preserves it after a budget change, and moves or deletes the income', async () => {
    const { budgetYear } = await repository.createYearWithAllocations(180_000, 2026, 'EUR');
    const readMonth = (month: number) => repository.getBudgetMonth(budgetYear.id, month);
    const input = { date: '2026-06-15', amount: 45_001, description: ' Venta de PC ' };
    const income = await repository.saveOneOffIncome(input);
    expect(income.description).toBe('Venta de PC');
    expect(await readMonth(6)).toMatchObject({
      monthlyIncome: 180_000,
      oneOffIncomes: [income],
      allocations: [
        { group: 'needs', allocated: 112_501 },
        { group: 'wants', allocated: 67_500 },
        { group: 'savings', allocated: 45_000 },
      ],
    });

    vi.useFakeTimers({ now: new Date(2026, 5, 1, 12), toFake: ['Date'] });
    await repository.updateBudgetSplitFromCurrentMonth({ needs: 60, wants: 20, savings: 20 });
    expect((await readMonth(6))?.allocations[0]?.allocated).toBe(130_501);

    const updated = await repository.saveOneOffIncome({
      ...input,
      id: income.id,
      date: '2026-07-01',
      amount: 45_000,
      split: { needs: 0, wants: 0, savings: 100 },
    });
    expect((await readMonth(6))?.oneOffIncomes).toEqual([]);
    expect((await readMonth(6))?.allocations[2]?.allocated).toBe(36_000);
    expect((await readMonth(7))?.oneOffIncomes).toEqual([updated]);
    expect((await readMonth(7))?.allocations[2]?.allocated).toBe(81_000);

    const mortgage = await repository.createCategory({
      group: 'savings',
      name: 'Amortización de hipoteca',
    });
    const july = await readMonth(7);
    await repository.addExpense({
      budgetMonthId: july!.id,
      group: 'savings',
      categoryId: mortgage.id,
      amount: 45_000,
      description: 'Pago al banco',
    });
    expect((await readMonth(7))?.allocations[2]).toMatchObject({
      allocated: 81_000,
      spent: 45_000,
    });

    const snapshot = await repository.exportDatabase();
    await repository.deleteOneOffIncome(income.id);
    expect((await readMonth(7))?.allocations[2]?.allocated).toBe(36_000);
    await repository.importDatabase(JSON.parse(JSON.stringify(snapshot)));
    expect((await readMonth(7))?.oneOffIncomes).toEqual([updated]);
    delete snapshot.data.one_off_incomes;
    await repository.importDatabase(snapshot);
    expect((await readMonth(7))?.oneOffIncomes).toEqual([]);
  });

  it('rejects invalid entries, unavailable periods and malformed backups', async () => {
    await repository.createYearWithAllocations(180_000, 2026, 'EUR');
    const valid = { date: '2026-06-15', amount: 45_000, description: 'PC' };
    for (const invalid of [
      { amount: 0 },
      { amount: 1.5 },
      { description: ' ' },
      { date: '2026-02-30' },
      { date: '2026-6-15' },
      { split: { needs: 50, wants: 0, savings: 0 } },
    ]) {
      await expect(repository.saveOneOffIncome({ ...valid, ...invalid })).rejects.toThrow(
        'Invalid',
      );
    }
    await expect(repository.saveOneOffIncome({ ...valid, date: '2025-01-01' })).rejects.toThrow(
      'No budget',
    );
    await expect(repository.saveOneOffIncome({ ...valid, id: 'missing' })).rejects.toThrow(
      'not found',
    );
    const snapshot = await repository.exportDatabase();
    snapshot.data.one_off_incomes = [{ id: 'invalid' }];
    await expect(repository.importDatabase(snapshot)).rejects.toThrow('Invalid snapshot');
  });

  it('lists multiple incomes newest first and adds each one to the group totals', async () => {
    const { budgetYear } = await repository.createYearWithAllocations(180_000, 2026, 'EUR');
    const older = await repository.saveOneOffIncome({
      date: '2026-06-01',
      amount: 100,
      description: 'Trabajo',
    });
    const newer = await repository.saveOneOffIncome({
      date: '2026-06-23',
      amount: 200,
      description: 'Venta',
    });
    const month = await repository.getBudgetMonth(budgetYear.id, 6);
    expect(month?.oneOffIncomes).toEqual([newer, older]);
    expect(month?.allocations[0]?.allocated).toBe(90_150);
  });
});
