/**
 * Unit tests for enquiry reference generation
 * Tests the ENQ-YYYYMMDD-XXXX format generation logic
 */

import { describe, it, expect } from 'vitest';

// Extract the generation logic from ReviewOrderClient for testability
export function generateEnquiryRef(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const random = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  return `ENQ-${year}${month}${day}-${random}`;
}

describe('generateEnquiryRef', () => {
  it('should generate ref with correct format', () => {
    const ref = generateEnquiryRef();
    expect(ref).toMatch(/^ENQ-\d{8}-\d{4}$/);
  });

  it('should start with ENQ- prefix', () => {
    const ref = generateEnquiryRef();
    expect(ref.startsWith('ENQ-')).toBe(true);
  });

  it('should contain current date', () => {
    const ref = generateEnquiryRef();
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const expectedDate = `${year}${month}${day}`;
    expect(ref).toContain(expectedDate);
  });

  it('should generate 4-digit random suffix', () => {
    const ref = generateEnquiryRef();
    const suffix = ref.split('-')[2];
    expect(suffix).toHaveLength(4);
    expect(/^\d{4}$/.test(suffix)).toBe(true);
  });

  it('should generate unique refs (high probability)', () => {
    const refs = new Set();
    for (let i = 0; i < 100; i++) {
      refs.add(generateEnquiryRef());
    }
    // With 10,000 possible suffixes, 100 refs should be unique
    expect(refs.size).toBeGreaterThan(95);
  });

  it('should pad random suffix with leading zeros', () => {
    // Generate many refs to increase chance of getting a small random number
    const refs: string[] = [];
    for (let i = 0; i < 1000; i++) {
      refs.push(generateEnquiryRef());
    }
    // Check that all suffixes are exactly 4 digits
    refs.forEach((ref) => {
      const suffix = ref.split('-')[2];
      expect(suffix).toHaveLength(4);
    });
  });
});

describe('ENQ reference format validation', () => {
  it('should validate correct format', () => {
    const validRef = 'ENQ-20261204-1234';
    expect(/^ENQ-\d{8}-\d{4}$/.test(validRef)).toBe(true);
  });

  it('should reject invalid formats', () => {
    const invalid = [
      'ENQ-123-456', // too short
      'ENQ-202612041234', // no dashes
      'BA-20261204-1234', // wrong prefix
      'ENQ-20261204-123', // 3-digit suffix
      'ENQ-20261204-12345', // 5-digit suffix
    ];
    invalid.forEach((ref) => {
      expect(/^ENQ-\d{8}-\d{4}$/.test(ref)).toBe(false);
    });
  });
});
