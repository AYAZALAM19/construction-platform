// Which cached lists must be refetched when the server announces a change.
// Event names look like "task:updated"; the part before ":" is the resource.
// These roots are the FIRST item of the TanStack query keys used by each page.
const KEYS_BY_RESOURCE: Record<string, string[][]> = {
  task: [['tasks'], ['dashboard']],
  project: [['projects'], ['project'], ['dashboard'], ['budget'], ['expenses']], // expenses and milestones announce themselves as project updates
  inventory: [['inventory'], ['dashboard']],
  approval: [['approvals'], ['dashboard']],
  contractor: [['contractors'], ['dashboard']],
  document: [['documents']],
  user: [['users']],
  comment: [['comments']],
  notification: [['notifications']],
};

export const REALTIME_EVENTS = [
  'task:created', 'task:updated',
  'project:created', 'project:updated',
  'inventory:created', 'inventory:updated',
  'approval:created', 'approval:updated',
  'contractor:created', 'contractor:updated',
  'document:created', 'document:updated',
  'user:updated',
  'comment:created',
  'notification:created',
];

// Pure on purpose, so it is easy to test. Unknown events return [] (nothing is refetched).
export function queryKeysForEvent(event: string): string[][] {
  const resource = event.split(':')[0];
  return Object.hasOwn(KEYS_BY_RESOURCE, resource) ? KEYS_BY_RESOURCE[resource] : [];
}

// The API url is ".../api"; the socket server lives on the same host without "/api".
export function getSocketUrl(apiUrl: string): string {
  return apiUrl.replace(/\/+$/, '').replace(/\/api$/, '');
}
