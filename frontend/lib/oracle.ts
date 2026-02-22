/**
 * Mock Price Oracle: LTC/USD. Replace with contract read when PriceOracle is deployed.
 */
export const LTC_USD_PRICE = 85;

export function formatLtcUsd(price: number = LTC_USD_PRICE): string {
  return `$${price.toFixed(2)}`;
}
