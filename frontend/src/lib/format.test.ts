import { formatMoney, formatQty, toNumber } from '@/lib/format'

describe('decimal/format helpers', () => {
  it('parses the API decimal strings used across the backend', () => {
    expect(toNumber('64.50')).toBe(64.5)
    expect(toNumber('12.500')).toBe(12.5)
    expect(toNumber(null)).toBe(0)
    expect(toNumber('')).toBe(0)
    expect(toNumber('not-a-number')).toBe(0)
  })

  it('trims trailing zeros for quantities', () => {
    expect(formatQty('12.500')).toBe('12.5')
    expect(formatQty('0.000')).toBe('0')
    expect(formatQty('3.000')).toBe('3')
  })

  it('formats money in INR with two decimals', () => {
    expect(formatMoney('1050.00')).toContain('1,050.00')
  })
})
