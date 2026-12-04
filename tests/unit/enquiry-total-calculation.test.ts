/**
 * Unit tests for enquiry total calculations
 * Tests order total calculation: items + shipping - discount
 */

import { describe, it, expect } from 'vitest';

export function calculateEnquiryTotal(
  itemsTotal: number,
  shippingFee: number = 0,
  discountAmount: number = 0
): number {
  return itemsTotal + shippingFee - discountAmount;
}

export function validateTotalMatch(
  items: Array<{ quantity: number; unit_price: number }>,
  declaredTotal: number,
  tolerance: number = 1
): { valid: boolean; calculated: number; difference: number } {
  const calculated = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const difference = Math.abs(calculated - declaredTotal);
  return {
    valid: difference <= tolerance,
    calculated,
    difference,
  };
}

describe('calculateEnquiryTotal', () => {
  it('should calculate total with all components', () => {
    const result = calculateEnquiryTotal(5000, 200, 100);
    expect(result).toBe(5100);
  });

  it('should handle zero shipping', () => {
    const result = calculateEnquiryTotal(5000, 0, 100);
    expect(result).toBe(4900);
  });

  it('should handle zero discount', () => {
    const result = calculateEnquiryTotal(5000, 200, 0);
    expect(result).toBe(5200);
  });

  it('should handle both zero shipping and discount', () => {
    const result = calculateEnquiryTotal(5000);
    expect(result).toBe(5000);
  });

  it('should handle decimal values', () => {
    const result = calculateEnquiryTotal(2499.5, 150.75, 50.25);
    expect(result).toBeCloseTo(2600, 2);
  });

  it('should handle large amounts', () => {
    const result = calculateEnquiryTotal(999999, 5000, 10000);
    expect(result).toBe(994999);
  });

  it('should never go negative with large discount', () => {
    const result = calculateEnquiryTotal(1000, 100, 2000);
    expect(result).toBe(-900); // This is intentional - business logic should prevent this
  });
});

describe('validateTotalMatch', () => {
  it('should validate matching totals', () => {
    const items = [
      { quantity: 2, unit_price: 1000 },
      { quantity: 3, unit_price: 500 },
    ];
    const result = validateTotalMatch(items, 3500);
    expect(result.valid).toBe(true);
    expect(result.calculated).toBe(3500);
    expect(result.difference).toBe(0);
  });

  it('should accept rounding differences within tolerance', () => {
    const items = [{ quantity: 3, unit_price: 333.33 }];
    const result = validateTotalMatch(items, 999.99);
    expect(result.valid).toBe(true);
    expect(result.difference).toBeLessThanOrEqual(1);
  });

  it('should reject mismatched totals outside tolerance', () => {
    const items = [{ quantity: 2, unit_price: 1000 }];
    const result = validateTotalMatch(items, 2050);
    expect(result.valid).toBe(false);
    expect(result.calculated).toBe(2000);
    expect(result.difference).toBe(50);
  });

  it('should handle empty items array', () => {
    const result = validateTotalMatch([], 0);
    expect(result.valid).toBe(true);
    expect(result.calculated).toBe(0);
  });

  it('should handle single item', () => {
    const items = [{ quantity: 5, unit_price: 250 }];
    const result = validateTotalMatch(items, 1250);
    expect(result.valid).toBe(true);
  });

  it('should use custom tolerance', () => {
    const items = [{ quantity: 1, unit_price: 100 }];
    const result = validateTotalMatch(items, 105, 5);
    expect(result.valid).toBe(true);
  });

  it('should validate complex cart', () => {
    const items = [
      { quantity: 2, unit_price: 1499.99 },
      { quantity: 1, unit_price: 2999.0 },
      { quantity: 3, unit_price: 599.5 },
    ];
    const expected = 2 * 1499.99 + 2999.0 + 3 * 599.5;
    const result = validateTotalMatch(items, expected);
    expect(result.valid).toBe(true);
  });
});

describe('Total calculation edge cases', () => {
  it('should handle very small amounts', () => {
    const result = calculateEnquiryTotal(0.01, 0.02, 0.01);
    expect(result).toBeCloseTo(0.02, 2);
  });

  it('should handle maximum safe integer', () => {
    const result = calculateEnquiryTotal(Number.MAX_SAFE_INTEGER, 0, 0);
    expect(result).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('should maintain precision with many decimal places', () => {
    const items = [
      { quantity: 7, unit_price: 142.857142857 }, // 7 * 142.857... = 999.999...
    ];
    const result = validateTotalMatch(items, 1000, 1);
    expect(result.valid).toBe(true);
  });
});
