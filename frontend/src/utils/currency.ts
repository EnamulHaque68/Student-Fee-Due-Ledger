export function formatTaka(amount: number): string {
  return `৳ ${Math.trunc(amount).toLocaleString('en-US')}`;
}
