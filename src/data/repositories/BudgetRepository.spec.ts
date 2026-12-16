import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const indexedDbRepositoryMock = {
  createBudgetYear: vi.fn(),
  getLatestBudgetYear: vi.fn(),
  getBudgetYearByYear: vi.fn(),
  createBudgetMonth: vi.fn(),
  getBudgetMonth: vi.fn(),
  createBudgetAllocation: vi.fn(),
  addExpenseToAllocation: vi.fn(),
  addExpense: vi.fn(),
  updateExpense: vi.fn(),
  deleteExpense: vi.fn(),
  updateMonthlyIncomeFromMonth: vi.fn(),
  updateBudgetSplitForYear: vi.fn(),
  getExpensesByMonthAndGroup: vi.fn(),
  getExpensesByYear: vi.fn(),
  getCategoriesByGroup: vi.fn(),
  createCategory: vi.fn(),
  updateCategoryName: vi.fn(),
  softDeleteCategoryAndReassign: vi.fn(),
  getAllocationsByMonth: vi.fn(),
  createYearWithAllocations: vi.fn(),
  getBudgetExtension: vi.fn(),
  fundBudgetYear: vi.fn(),
  exportDatabase: vi.fn(),
  importDatabase: vi.fn(),
};

describe('data/repositories BudgetRepository facade', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    vi.doMock('./BudgetRepository.indexeddb', () => ({
      indexedDbBudgetRepository: indexedDbRepositoryMock,
    }));
  });

  it('re-exports every IndexedDB repository operation unchanged', async () => {
    const repository = await import('./BudgetRepository');

    for (const name of Object.keys(indexedDbRepositoryMock) as Array<
      keyof typeof indexedDbRepositoryMock
    >) {
      expect(repository[name]).toBe(indexedDbRepositoryMock[name]);
    }
  });

  describe('budgetExists', () => {
    it('should be false when getLatestBudgetYear resolves null', async () => {
      indexedDbRepositoryMock.getLatestBudgetYear.mockResolvedValue(null);

      const repository = await import('./BudgetRepository');

      expect(await repository.budgetExists()).toBe(false);
    });

    it('should be true when getLatestBudgetYear resolves a year', async () => {
      indexedDbRepositoryMock.getLatestBudgetYear.mockResolvedValue({ id: 'year-1', year: 2026 });

      const repository = await import('./BudgetRepository');

      expect(await repository.budgetExists()).toBe(true);
    });
  });

  describe('getActiveBudgetYear', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('prefers the current year over a later year created by a dated movement', async () => {
      vi.useFakeTimers({ now: new Date(2026, 5, 15, 12) });
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue({ id: 'current', year: 2026 });
      indexedDbRepositoryMock.getLatestBudgetYear.mockResolvedValue({ id: 'later', year: 2027 });
      const { getActiveBudgetYear } = await import('./BudgetRepository');
      expect(await getActiveBudgetYear()).toEqual({ id: 'current', year: 2026 });
      expect(indexedDbRepositoryMock.getBudgetYearByYear).toHaveBeenCalledWith(2026);
    });

    it('falls back to the latest year when the current one has no budget', async () => {
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue(null);
      indexedDbRepositoryMock.getLatestBudgetYear.mockResolvedValue({ id: 'latest', year: 2025 });
      const { getActiveBudgetYear } = await import('./BudgetRepository');
      expect(await getActiveBudgetYear()).toEqual({ id: 'latest', year: 2025 });
    });
  });

  describe('ensureBudgetForMovement', () => {
    const split = { needs: 5000, wants: 3000, savings: 2000 };
    const budget = {
      id: 'existing',
      year: 2026,
      currency: 'USD' as const,
      split,
      monthlyIncome: 100_000,
      createdAt: '',
      updatedAt: '',
    };
    const allocation = { group: 'needs', allocated: 50_000, spent: 1000 };
    const month = { id: 'month', monthlyIncome: 100_000, allocations: [allocation] };

    it('uses the current budget settings to start a new year with no regular income', async () => {
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue(null);
      indexedDbRepositoryMock.createYearWithAllocations.mockResolvedValue({
        budgetYear: { id: 'new' },
        months: [null, month],
      });
      const { ensureBudgetForMovement } = await import('./BudgetRepository');
      expect(await ensureBudgetForMovement('2027-02-15', budget)).toEqual({
        budget: { id: 'new' },
        month,
      });
      expect(indexedDbRepositoryMock.createYearWithAllocations).toHaveBeenCalledWith(
        0,
        2027,
        'USD',
        split,
      );
    });

    it('copies the settings of the active budget rather than a later one', async () => {
      const year = new Date().getFullYear();
      const active = { ...budget, year };
      indexedDbRepositoryMock.getBudgetYearByYear.mockImplementation(async (value) =>
        value === year ? active : null,
      );
      indexedDbRepositoryMock.getLatestBudgetYear.mockResolvedValue({
        ...budget,
        year: year + 2,
        currency: 'EUR',
        split: { needs: 100, wants: 0, savings: 0 },
      });
      indexedDbRepositoryMock.createYearWithAllocations.mockResolvedValue({
        budgetYear: { id: 'new' },
        months: [month],
      });
      const { ensureBudgetForMovement } = await import('./BudgetRepository');
      await ensureBudgetForMovement(`${year + 1}-01-15`, null);
      expect(indexedDbRepositoryMock.createYearWithAllocations).toHaveBeenCalledWith(
        0,
        year + 1,
        'USD',
        split,
      );
    });

    it('can start a budget when no period has saved settings', async () => {
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue(null);
      indexedDbRepositoryMock.getLatestBudgetYear.mockResolvedValue(null);
      indexedDbRepositoryMock.createYearWithAllocations.mockResolvedValue({
        budgetYear: { id: 'new' },
        months: [month],
      });
      const { ensureBudgetForMovement } = await import('./BudgetRepository');
      await ensureBudgetForMovement('2027-01-15', null);
      expect(indexedDbRepositoryMock.createYearWithAllocations).toHaveBeenCalledWith(
        0,
        2027,
        'EUR',
        undefined,
      );
    });

    it('reuses a complete destination budget without writing', async () => {
      const complete = {
        ...month,
        allocations: [allocation, { group: 'wants' }, { group: 'savings' }],
      };
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue(budget);
      indexedDbRepositoryMock.getBudgetMonth.mockResolvedValue(complete);
      const { ensureBudgetForMovement } = await import('./BudgetRepository');
      expect(await ensureBudgetForMovement('2026-02-15', null)).toEqual({
        budget,
        month: complete,
      });
      expect(indexedDbRepositoryMock.createBudgetAllocation).not.toHaveBeenCalled();
    });

    it('fills only the missing allocations for a partially populated month', async () => {
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue(budget);
      indexedDbRepositoryMock.getBudgetMonth.mockResolvedValue(month);
      indexedDbRepositoryMock.createBudgetAllocation.mockImplementation(async (input) => ({
        ...input,
        spent: 0,
      }));
      const { ensureBudgetForMovement } = await import('./BudgetRepository');
      const result = await ensureBudgetForMovement('2026-02-15', null);
      expect(
        indexedDbRepositoryMock.createBudgetAllocation.mock.calls.map(([input]) => input.group),
      ).toEqual(['wants', 'savings']);
      expect(result.month.allocations).toHaveLength(3);
    });

    it('adds a missing month to the existing year', async () => {
      indexedDbRepositoryMock.getBudgetYearByYear.mockResolvedValue(budget);
      indexedDbRepositoryMock.getBudgetMonth.mockResolvedValue(null);
      indexedDbRepositoryMock.createBudgetMonth.mockResolvedValue({ ...month, allocations: [] });
      const { ensureBudgetForMovement } = await import('./BudgetRepository');
      expect((await ensureBudgetForMovement('2026-02-15', null)).month.id).toBe('month');
      expect(indexedDbRepositoryMock.createBudgetMonth).toHaveBeenCalledWith({
        budgetYearId: 'existing',
        year: 2026,
        month: 2,
      });
      expect(indexedDbRepositoryMock.createBudgetAllocation).toHaveBeenCalledTimes(3);
    });
  });
});
