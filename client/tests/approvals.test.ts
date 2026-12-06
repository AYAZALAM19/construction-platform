import { describe, expect, it } from 'vitest';
import {
  canDecide, canRequestApproval, canReviewApprovals, countByTab, filterByTab, formatAmount, STATUS_LABELS, TAB_LABELS, TYPE_LABELS,
} from '@/lib/approvals';
import type { Approval } from '@/lib/approvals-api';

function approval(over: Partial<Approval> = {}): Approval {
  return {
    id: 'a1', type: 'MATERIAL', title: 'Cement', status: 'PENDING', history: [], createdAt: '2026-06-10T10:00:00.000Z',
    requestedBy: { id: 'sana', name: 'Sana', role: 'SITE_ENGINEER' }, projectId: { id: 'p1', name: 'Tower' },
    ...over,
  };
}

describe('role helpers (UI hints; the API enforces the same rules)', () => {
  it('everyone who works on a project can request, SUPER_ADMIN cannot', () => {
    for (const role of ['ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'] as const) {
      expect(canRequestApproval(role)).toBe(true);
    }
    expect(canRequestApproval('SUPER_ADMIN')).toBe(false);
  });

  it('only ORG_ADMIN and PROJECT_MANAGER review', () => {
    expect(canReviewApprovals('ORG_ADMIN')).toBe(true);
    expect(canReviewApprovals('PROJECT_MANAGER')).toBe(true);
    for (const role of ['SUPER_ADMIN', 'SITE_ENGINEER', 'CONTRACTOR'] as const) expect(canReviewApprovals(role)).toBe(false);
  });
});

describe('canDecide', () => {
  const pm = { id: 'pavan', role: 'PROJECT_MANAGER' as const };

  it('a reviewer can decide somebody else\'s pending request', () => {
    expect(canDecide(pm, approval())).toBe(true);
  });

  it('nobody can decide their own request, even a reviewer', () => {
    expect(canDecide({ id: 'sana', role: 'ORG_ADMIN' }, approval())).toBe(false);
  });

  it('an engineer cannot decide at all', () => {
    expect(canDecide({ id: 'x', role: 'SITE_ENGINEER' }, approval())).toBe(false);
  });

  it('a request that is already decided cannot be decided again', () => {
    expect(canDecide(pm, approval({ status: 'APPROVED' }))).toBe(false);
    expect(canDecide(pm, approval({ status: 'REJECTED' }))).toBe(false);
  });

  it('is false when there is no logged-in user yet', () => {
    expect(canDecide(null, approval())).toBe(false);
  });
});

describe('tabs', () => {
  const items = [
    approval({ id: '1', status: 'PENDING' }),
    approval({ id: '2', status: 'PENDING' }),
    approval({ id: '3', status: 'APPROVED' }),
    approval({ id: '4', status: 'REJECTED' }),
  ];

  it('filterByTab keeps only the chosen status, ALL keeps everything', () => {
    expect(filterByTab(items, 'PENDING').map((a) => a.id)).toEqual(['1', '2']);
    expect(filterByTab(items, 'APPROVED').map((a) => a.id)).toEqual(['3']);
    expect(filterByTab(items, 'REJECTED').map((a) => a.id)).toEqual(['4']);
    expect(filterByTab(items, 'ALL')).toHaveLength(4);
  });

  it('countByTab counts every tab, including zeros', () => {
    expect(countByTab(items)).toEqual({ PENDING: 2, APPROVED: 1, REJECTED: 1, ALL: 4 });
    expect(countByTab([])).toEqual({ PENDING: 0, APPROVED: 0, REJECTED: 0, ALL: 0 });
  });
});

describe('labels and formatting', () => {
  it('has a label for every status, type and tab', () => {
    expect(STATUS_LABELS).toEqual({ PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' });
    expect(Object.keys(TYPE_LABELS)).toEqual(['MATERIAL', 'EXPENSE', 'CHANGE_ORDER', 'INVOICE', 'MILESTONE', 'OTHER']);
    expect(Object.keys(TAB_LABELS)).toEqual(['PENDING', 'APPROVED', 'REJECTED', 'ALL']);
  });

  it('formatAmount shows rupees, and a dash when there is no amount', () => {
    expect(formatAmount(25000)).toContain('25,000');
    expect(formatAmount(25000)).toContain('₹');
    expect(formatAmount(0)).toContain('0');
    expect(formatAmount(undefined)).toBe('—');
  });
});
