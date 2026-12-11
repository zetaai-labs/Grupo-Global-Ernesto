/** €11.8M, €500K. */
export function money(value) {
  const number = Number(value)
  if (!number) return null
  if (number >= 1e6) return `€${(number / 1e6).toFixed(number % 1e6 ? 1 : 0)}M`
  return `€${Math.round(number / 1e3)}K`
}
