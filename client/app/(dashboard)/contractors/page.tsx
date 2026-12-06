'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Pager } from '@/components/Pager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  assignProject, createContractor, fetchContractorsPage, unassignProject, updateContractor, type Contractor,
} from '@/lib/contractors-api';
import { TRADES, canManageContractors, linkableUsers, projectNames } from '@/lib/contractors';
import { getErrorMessage } from '@/lib/errors';
import { fetchProjects } from '@/lib/projects-api';
import { fetchUsers } from '@/lib/users-api';
import { useDebounced } from '@/lib/useDebounced';
import { useAuthStore } from '@/stores/auth.store';

const NO_USER = 'NONE'; // the Select needs a real value for "nobody linked"

const PAGE_SIZE = 10;

export default function ContractorsPage() {
  const user = useAuthStore((state) => state.user);
  const canManage = !!user && canManageContractors(user.role);
  // null = dialog closed, 'new' = creating, an id = editing that contractor.
  const [dialog, setDialog] = useState<string | 'new' | null>(null);

  // Query keys start with "contractors" so live socket events can refresh them.
  // Search and paging are done by the server; the key holds every option, so each page is cached separately.
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounced(search.trim());
  const list = useQuery({
    queryKey: ['contractors', 'page', debouncedSearch, page],
    queryFn: () => fetchContractorsPage({ search: debouncedSearch, sort: 'name', order: 'asc', page, limit: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  });
  const contractors = { ...list, data: list.data?.items };
  // Same key as the dashboard and projects pages, so the cached list is reused.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects() });
  // Only managers may list users (the API enforces it too), so other roles do not ask.
  const users = useQuery({ queryKey: ['users'], queryFn: fetchUsers, enabled: canManage });

  const userName = (id: string | null) => (id ? (users.data?.find((u) => u.id === id)?.name ?? 'Linked user') : '—');
  const editing = dialog && dialog !== 'new' ? contractors.data?.find((c) => c.id === dialog) : undefined;

  return (
    <>
      <PageHeader
        title="Contractors"
        description={user?.role === 'CONTRACTOR' ? 'Your company record.' : 'Contractor companies working on your sites.'}
        actions={
          <>
            <Input aria-label="Search contractors" className="w-56 bg-card" placeholder="Search name, trade or contact" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            {canManage && (
              <Button onClick={() => setDialog('new')}>
                <Plus /> New contractor
              </Button>
            )}
          </>
        }
      />

      {contractors.isPending && <p className="text-muted-foreground">Loading…</p>}
      {contractors.isError && <p role="alert" className="text-destructive">{getErrorMessage(contractors.error)}</p>}
      {contractors.data?.length === 0 && <p className="text-muted-foreground">{debouncedSearch ? 'No contractor matches your search.' : 'No contractors yet.'}</p>}

      {!!contractors.data?.length && (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Projects</TableHead>
                  <TableHead>Login user</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {contractors.data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.trade}</p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {c.contactName || '—'}
                      <span className="block text-xs text-muted-foreground">{[c.phone, c.email].filter(Boolean).join(' · ')}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {projectNames(c.projectIds, projects.data ?? []).map((name) => (
                          <Badge key={name} variant="secondary">{name}</Badge>
                        ))}
                        {c.projectIds.length === 0 && <span className="text-sm text-muted-foreground">—</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{userName(c.userId)}</TableCell>
                    <TableCell>
                      <Badge variant={c.isActive ? 'secondary' : 'outline'}>{c.isActive ? 'Active' : 'Inactive'}</Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => setDialog(c.id)}>Edit</Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Mounted only while open, so the form starts fresh with the right values every time. */}
      {canManage && dialog && (dialog === 'new' || editing) && (
        <ContractorDialog
          contractor={editing}
          contractors={contractors.data ?? []}
          onClose={() => setDialog(null)}
        />
      )}
      {list.data && <Pager page={page} total={list.data.total} limit={PAGE_SIZE} onPage={setPage} />}
    </>
  );
}

function ContractorDialog({
  contractor, contractors, onClose,
}: { contractor?: Contractor; contractors: Contractor[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(contractor?.name ?? '');
  const [trade, setTrade] = useState(contractor?.trade ?? '');
  const [contactName, setContactName] = useState(contractor?.contactName ?? '');
  const [phone, setPhone] = useState(contractor?.phone ?? '');
  const [email, setEmail] = useState(contractor?.email ?? '');
  const [userId, setUserId] = useState<string>(contractor?.userId ?? NO_USER);
  const [isActive, setIsActive] = useState(contractor?.isActive ?? true);
  const [projectToAdd, setProjectToAdd] = useState('');

  const users = useQuery({ queryKey: ['users'], queryFn: fetchUsers });
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects() });

  const available = linkableUsers(users.data ?? [], contractors, contractor?.userId);
  const userItems: Record<string, string> = {
    [NO_USER]: 'No linked user',
    ...Object.fromEntries(available.map((u) => [u.id, `${u.name} (${u.email})`])),
  };
  const assignedIds = contractor?.projectIds ?? [];
  const unassigned = (projects.data ?? []).filter((p) => !assignedIds.includes(p.id));
  const projectItems = Object.fromEntries(unassigned.map((p) => [p.id, p.name]));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contractors'] });
  const onError = (err: unknown) => toast.error(getErrorMessage(err));

  const save = useMutation({
    mutationFn: () => {
      const input = {
        name, trade, contactName, phone, email, userId: userId === NO_USER ? null : userId,
      };
      // On create we only send a userId when one is picked; empty optional fields are left out.
      return contractor
        ? updateContractor(contractor.id, { ...input, isActive })
        : createContractor({
            name, trade,
            ...(contactName && { contactName }), ...(phone && { phone }), ...(email && { email }),
            ...(userId !== NO_USER && { userId }),
          });
    },
    onSuccess: () => {
      toast.success(contractor ? 'Contractor updated' : 'Contractor created');
      refresh();
      onClose();
    },
    onError,
  });
  const add = useMutation({
    mutationFn: () => assignProject(contractor!.id, projectToAdd),
    onSuccess: () => { setProjectToAdd(''); refresh(); },
    onError,
  });
  const remove = useMutation({
    mutationFn: (projectId: string) => unassignProject(contractor!.id, projectId),
    onSuccess: refresh,
    onError,
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contractor ? 'Edit contractor' : 'New contractor'}</DialogTitle>
          <DialogDescription>A contractor company. Link a login user so they can see this record.</DialogDescription>
        </DialogHeader>

        <form id="contractor-form" onSubmit={handleSubmit} className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="c-name">Company name</Label>
            <Input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="c-trade">Trade</Label>
            <Input id="c-trade" required list="trades" value={trade} onChange={(e) => setTrade(e.target.value)} />
            <datalist id="trades">{TRADES.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-contact">Contact person</Label>
            <Input id="c-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-phone">Phone</Label>
            <Input id="c-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="c-email">Email</Label>
            <Input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="col-span-2 space-y-1.5">
            <Label>Login user</Label>
            <Select items={userItems} value={userId} onValueChange={(v) => setUserId(v ?? NO_USER)}>
              <SelectTrigger aria-label="Login user" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(userItems).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {contractor && (
            <label className="col-span-2 flex items-center gap-2 text-sm">
              <Checkbox checked={isActive} onCheckedChange={(checked) => setIsActive(checked === true)} />
              Active
            </label>
          )}
        </form>

        {/* Projects can only be assigned to a saved contractor (they use their own endpoints). */}
        {contractor && (
          <div className="space-y-2 border-t pt-3">
            <Label>Assigned projects</Label>
            <div className="flex flex-wrap gap-2">
              {assignedIds.length === 0 && <span className="text-sm text-muted-foreground">None yet.</span>}
              {assignedIds.map((id) => (
                <Badge key={id} variant="secondary" className="gap-1">
                  {projects.data?.find((p) => p.id === id)?.name ?? 'Project'}
                  <button type="button" aria-label="Remove project" onClick={() => remove.mutate(id)}>
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Select items={projectItems} value={projectToAdd || null} onValueChange={(v) => setProjectToAdd(v ?? '')}>
                <SelectTrigger aria-label="Project to assign" className="flex-1"><SelectValue placeholder="Assign a project…" /></SelectTrigger>
                <SelectContent>
                  {unassigned.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button type="button" variant="outline" disabled={!projectToAdd || add.isPending} onClick={() => add.mutate()}>
                Assign
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="contractor-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
