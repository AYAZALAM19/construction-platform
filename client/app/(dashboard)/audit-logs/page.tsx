'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AUDIT_ACTIONS, actionLabel, actorLabel, canViewAuditLogs, formatDateTime, shortId, totalPages } from '@/lib/admin';
import { fetchAuditLogs } from '@/lib/audit-api';
import { getErrorMessage } from '@/lib/errors';
import { fetchUsers } from '@/lib/users-api';
import { useAuthStore } from '@/stores/auth.store';

const LIMIT = 20;
// The select needs a real value for "no filter", so "ALL" stands for it.
const FILTER_ITEMS: Record<string, string> = { ALL: 'All actions', ...Object.fromEntries(AUDIT_ACTIONS.map((a) => [a, actionLabel(a)])) };

export default function AuditLogsPage() {
  const me = useAuthStore((state) => state.user);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('ALL');
  const allowed = !!me && canViewAuditLogs(me.role);

  // page and filter are part of the key, so every page is cached on its own.
  const logs = useQuery({
    queryKey: ['audit-logs', page, action],
    queryFn: () => fetchAuditLogs({ page, limit: LIMIT, action: action === 'ALL' ? undefined : action }),
    enabled: allowed,
    placeholderData: keepPreviousData, // keep showing the old page while the next one loads
  });
  // Used only to show names instead of ids. SUPER_ADMIN may not list users, so this is optional.
  const users = useQuery({ queryKey: ['users'], queryFn: fetchUsers, enabled: me?.role === 'ORG_ADMIN' });

  const pages = totalPages(logs.data?.total ?? 0, LIMIT);

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Who did what, and when. Entries can never be edited or deleted."
        actions={
          <Select items={FILTER_ITEMS} value={action} onValueChange={(v) => { setAction(v ?? 'ALL'); setPage(1); }}>
            <SelectTrigger aria-label="Filter by action" className="w-56 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All actions</SelectItem>
              {AUDIT_ACTIONS.map((a) => <SelectItem key={a} value={a}>{actionLabel(a)}</SelectItem>)}
            </SelectContent>
          </Select>
        }
      />

      {logs.isPending && <p className="text-muted-foreground">Loading…</p>}
      {logs.isError && <p role="alert" className="text-destructive">{getErrorMessage(logs.error)}</p>}
      {logs.data?.items.length === 0 && <p className="text-muted-foreground">No entries.</p>}

      {logs.data && logs.data.items.length > 0 && (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead className="pr-6">Resource</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.data.items.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="pl-6 whitespace-nowrap text-muted-foreground">{formatDateTime(entry.createdAt)}</TableCell>
                    <TableCell>{actorLabel(entry.actorId, users.data ?? [])}</TableCell>
                    <TableCell><Badge variant="secondary">{actionLabel(entry.action)}</Badge></TableCell>
                    <TableCell className="pr-6">
                      {entry.resourceType} <span className="text-xs text-muted-foreground">…{shortId(entry.resourceId)}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>{logs.data?.total ?? 0} entries · page {page} of {pages}</span>
        <span className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </span>
      </div>
    </>
  );
}
