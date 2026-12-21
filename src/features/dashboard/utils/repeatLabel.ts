export function repeatLabel(
  t: (key: string, values: number | Record<string, unknown>) => string,
  months: number,
): string {
  return months % 12 === 0
    ? t('transaction.repeatEveryYears', months / 12)
    : t('transaction.repeatEveryMonths', { count: months });
}
