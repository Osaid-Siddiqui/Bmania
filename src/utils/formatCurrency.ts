export function formatMoney(amount: number, currencySymbol = 'PKR '): string {
  const cleanSymbol = currencySymbol.trim() === 'PKR' ? 'PKR ' : currencySymbol;
  const num = Number.isFinite(amount) ? amount : 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: isWhole && cleanSymbol.includes('PKR') ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${cleanSymbol}${formatted}`;
}
