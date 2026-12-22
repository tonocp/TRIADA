import {
  GROUP_ORDER,
  totalOneOffIncome,
  type BudgetMonth,
  type GroupType,
} from '@/domain/entities';

export interface MonthBucketSummary {
  allocated: number;
  spent: number;
}

export type BucketTotals = MonthBucketSummary & { group: GroupType };

export interface YearMonthSummary {
  month: number;
  year: number;
  hasBudget: boolean;
  monthlyIncome: number;
  oneOffIncome: number;
  totalIncome: number;
  buckets: Record<GroupType, MonthBucketSummary>;
}

export interface YearSummary {
  months: YearMonthSummary[];
  totalsByGroup: BucketTotals[];
  plannedIncome: number;
  oneOffIncome: number;
  totalIncome: number;
}

function createEmptyMonthBuckets(): Record<GroupType, MonthBucketSummary> {
  return {
    needs: { allocated: 0, spent: 0 },
    wants: { allocated: 0, spent: 0 },
    savings: { allocated: 0, spent: 0 },
  };
}

export function buildYearSummary(months: Array<BudgetMonth | null>, year: number): YearSummary {
  const monthByNumber = new Map<number, BudgetMonth>();

  for (const month of months) {
    if (month === null) {
      continue;
    }

    if (month.year !== year) {
      continue;
    }

    monthByNumber.set(month.month, month);
  }

  const totals: Record<GroupType, BucketTotals> = {
    needs: { group: 'needs', allocated: 0, spent: 0 },
    wants: { group: 'wants', allocated: 0, spent: 0 },
    savings: { group: 'savings', allocated: 0, spent: 0 },
  };

  const monthSummaries: YearMonthSummary[] = [];
  let plannedIncome = 0;
  let annualOneOffIncome = 0;

  for (let month = 1; month <= 12; month++) {
    const budgetMonth = monthByNumber.get(month);

    if (!budgetMonth) {
      monthSummaries.push({
        month,
        year,
        hasBudget: false,
        monthlyIncome: 0,
        oneOffIncome: 0,
        totalIncome: 0,
        buckets: createEmptyMonthBuckets(),
      });
      continue;
    }

    const bucketSummaries = createEmptyMonthBuckets();

    for (const allocation of budgetMonth.allocations) {
      const groupTotals = totals[allocation.group];
      if (!groupTotals) continue;

      bucketSummaries[allocation.group] = {
        allocated: allocation.allocated,
        spent: allocation.spent,
      };

      groupTotals.allocated += allocation.allocated;
      groupTotals.spent += allocation.spent;
    }

    const oneOffIncome = totalOneOffIncome(budgetMonth.oneOffIncomes);
    plannedIncome += budgetMonth.monthlyIncome;
    annualOneOffIncome += oneOffIncome;
    monthSummaries.push({
      month,
      year,
      hasBudget: true,
      monthlyIncome: budgetMonth.monthlyIncome,
      oneOffIncome,
      totalIncome: budgetMonth.monthlyIncome + oneOffIncome,
      buckets: bucketSummaries,
    });
  }

  return {
    months: monthSummaries,
    totalsByGroup: GROUP_ORDER.map((group) => totals[group]),
    plannedIncome,
    oneOffIncome: annualOneOffIncome,
    totalIncome: plannedIncome + annualOneOffIncome,
  };
}

export function spendingPercent(spent: number, income: number): number {
  return income === 0 ? 0 : Math.round((spent / income) * 100);
}

export function annualSpendingProgress(summary: YearSummary): number {
  const spent = summary.totalsByGroup.reduce((total, bucket) => total + bucket.spent, 0);
  return spendingPercent(spent, summary.totalIncome);
}
