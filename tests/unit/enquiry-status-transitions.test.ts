/**
 * Unit tests for enquiry status state machine
 * Tests valid and invalid status transitions
 */

import { describe, it, expect } from 'vitest';

type EnquiryStatus = 'new' | 'contacted' | 'converted' | 'closed';

const STATUS_TRANSITIONS: Record<EnquiryStatus, EnquiryStatus[]> = {
  new: ['contacted', 'converted', 'closed'],
  contacted: ['converted', 'closed'],
  converted: ['closed'],
  closed: [],
};

export function isValidTransition(currentStatus: EnquiryStatus, newStatus: EnquiryStatus): boolean {
  if (currentStatus === newStatus) return true; // No-op transition
  return STATUS_TRANSITIONS[currentStatus]?.includes(newStatus) ?? false;
}

export function getAvailableTransitions(currentStatus: EnquiryStatus): EnquiryStatus[] {
  return STATUS_TRANSITIONS[currentStatus] ?? [];
}

export function canConvertToOrder(status: EnquiryStatus): boolean {
  return status === 'new' || status === 'contacted';
}

describe('isValidTransition', () => {
  describe('from new', () => {
    it('should allow new → contacted', () => {
      expect(isValidTransition('new', 'contacted')).toBe(true);
    });

    it('should allow new → converted', () => {
      expect(isValidTransition('new', 'converted')).toBe(true);
    });

    it('should allow new → closed', () => {
      expect(isValidTransition('new', 'closed')).toBe(true);
    });

    it('should allow new → new (no-op)', () => {
      expect(isValidTransition('new', 'new')).toBe(true);
    });
  });

  describe('from contacted', () => {
    it('should allow contacted → converted', () => {
      expect(isValidTransition('contacted', 'converted')).toBe(true);
    });

    it('should allow contacted → closed', () => {
      expect(isValidTransition('contacted', 'closed')).toBe(true);
    });

    it('should not allow contacted → new', () => {
      expect(isValidTransition('contacted', 'new')).toBe(false);
    });
  });

  describe('from converted', () => {
    it('should allow converted → closed', () => {
      expect(isValidTransition('converted', 'closed')).toBe(true);
    });

    it('should not allow converted → new', () => {
      expect(isValidTransition('converted', 'new')).toBe(false);
    });

    it('should not allow converted → contacted', () => {
      expect(isValidTransition('converted', 'contacted')).toBe(false);
    });
  });

  describe('from closed', () => {
    it('should not allow any transitions from closed', () => {
      expect(isValidTransition('closed', 'new')).toBe(false);
      expect(isValidTransition('closed', 'contacted')).toBe(false);
      expect(isValidTransition('closed', 'converted')).toBe(false);
    });

    it('should allow closed → closed (no-op)', () => {
      expect(isValidTransition('closed', 'closed')).toBe(true);
    });
  });
});

describe('getAvailableTransitions', () => {
  it('should return 3 options for new', () => {
    const transitions = getAvailableTransitions('new');
    expect(transitions).toHaveLength(3);
    expect(transitions).toContain('contacted');
    expect(transitions).toContain('converted');
    expect(transitions).toContain('closed');
  });

  it('should return 2 options for contacted', () => {
    const transitions = getAvailableTransitions('contacted');
    expect(transitions).toHaveLength(2);
    expect(transitions).toContain('converted');
    expect(transitions).toContain('closed');
  });

  it('should return 1 option for converted', () => {
    const transitions = getAvailableTransitions('converted');
    expect(transitions).toHaveLength(1);
    expect(transitions).toContain('closed');
  });

  it('should return no options for closed', () => {
    const transitions = getAvailableTransitions('closed');
    expect(transitions).toHaveLength(0);
  });
});

describe('canConvertToOrder', () => {
  it('should allow conversion from new', () => {
    expect(canConvertToOrder('new')).toBe(true);
  });

  it('should allow conversion from contacted', () => {
    expect(canConvertToOrder('contacted')).toBe(true);
  });

  it('should not allow conversion from converted', () => {
    expect(canConvertToOrder('converted')).toBe(false);
  });

  it('should not allow conversion from closed', () => {
    expect(canConvertToOrder('closed')).toBe(false);
  });
});

describe('Status transition flows', () => {
  it('should support happy path: new → contacted → converted → closed', () => {
    expect(isValidTransition('new', 'contacted')).toBe(true);
    expect(isValidTransition('contacted', 'converted')).toBe(true);
    expect(isValidTransition('converted', 'closed')).toBe(true);
  });

  it('should support direct conversion: new → converted', () => {
    expect(isValidTransition('new', 'converted')).toBe(true);
  });

  it('should support early closure: new → closed', () => {
    expect(isValidTransition('new', 'closed')).toBe(true);
  });

  it('should prevent reopening closed enquiry', () => {
    expect(isValidTransition('closed', 'new')).toBe(false);
    expect(isValidTransition('closed', 'contacted')).toBe(false);
    expect(isValidTransition('closed', 'converted')).toBe(false);
  });

  it('should prevent converting already converted enquiry', () => {
    // Cannot go from converted → new/contacted to convert again
    expect(isValidTransition('converted', 'new')).toBe(false);
    expect(isValidTransition('converted', 'contacted')).toBe(false);
  });
});
