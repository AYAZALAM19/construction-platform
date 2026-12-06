import { describe, expect, it } from 'vitest';
import { groupByPhase, isDelayed } from '@/lib/milestones';
import type { Milestone } from '@/lib/projects-api';

const NOW = new Date('2026-12-07T10:00:00Z');
const m = (over: Partial<Milestone>): Milestone => ({ id: 'x', title: 'M', dueDate: '2026-12-10T00:00:00Z', status: 'PENDING', ...over });

describe('isDelayed', () => {
  it('is delayed when it is past its due date and not completed', () => {
    expect(isDelayed(m({ dueDate: '2026-12-01T00:00:00Z' }), NOW)).toBe(true);
  });

  it('is not delayed before the due date', () => {
    expect(isDelayed(m({ dueDate: '2026-12-10T00:00:00Z' }), NOW)).toBe(false);
  });

  it('a completed milestone is never delayed, even when it was finished late', () => {
    expect(isDelayed(m({ dueDate: '2026-12-01T00:00:00Z', status: 'COMPLETED' }), NOW)).toBe(false);
  });
});

describe('groupByPhase', () => {
  it('groups by phase in the order the phases first appear, sorted by due date inside a phase', () => {
    const groups = groupByPhase([
      m({ id: '1', phase: 'Structure', dueDate: '2027-02-01T00:00:00Z' }),
      m({ id: '2', phase: 'Foundation', dueDate: '2026-11-01T00:00:00Z' }),
      m({ id: '3', phase: 'Structure', dueDate: '2027-01-01T00:00:00Z' }),
    ]);
    expect(groups.map((g) => g.phase)).toEqual(['Structure', 'Foundation']);
    expect(groups[0].milestones.map((x) => x.id)).toEqual(['3', '1']);
  });

  it('puts milestones without a phase under "General"', () => {
    expect(groupByPhase([m({ id: '1' })])[0].phase).toBe('General');
  });

  it('returns nothing for no milestones', () => {
    expect(groupByPhase([])).toEqual([]);
    expect(groupByPhase(undefined)).toEqual([]);
  });
});
