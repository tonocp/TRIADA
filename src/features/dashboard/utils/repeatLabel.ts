type Translate = (key: string, values: number | Record<string, unknown>) => string;

export function durationLabel(t: Translate, months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return t('transaction.monthCount', rest);
  if (rest === 0) return t('transaction.yearCount', years);
  return t('transaction.yearsAndMonths', {
    years: t('transaction.yearCount', years),
    months: t('transaction.monthCount', rest),
  });
}

export function repeatLabel(t: Translate, months: number): string {
  if (months === 1) return t('transaction.everyMonth', {});
  if (months === 12) return t('transaction.everyYear', {});
  return t('transaction.repeatEveryDuration', { duration: durationLabel(t, months) });
}
