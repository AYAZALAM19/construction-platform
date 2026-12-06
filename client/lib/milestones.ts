import type { Milestone } from './projects-api';

// A milestone is delayed when its due date has passed and it is not finished yet.
export function isDelayed(milestone: Milestone, now = new Date()): boolean {
  return milestone.status !== 'COMPLETED' && new Date(milestone.dueDate) < now;
}

// Groups milestones by phase (first seen first); inside a phase the earliest due date comes first.
export function groupByPhase(milestones: Milestone[] | undefined): { phase: string; milestones: Milestone[] }[] {
  const groups = new Map<string, Milestone[]>();
  for (const milestone of milestones ?? []) {
    const phase = milestone.phase || 'General';
    groups.set(phase, [...(groups.get(phase) ?? []), milestone]);
  }
  return [...groups].map(([phase, items]) => ({
    phase,
    milestones: items.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
  }));
}
