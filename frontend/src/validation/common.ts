export function isWholePositiveTaka(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

export function isValidDiscountPercent(value: number): boolean {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return false;
  }
  return Math.round(value * 100) === value * 100;
}
