'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { UserAvatar } from '@/components/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ASSIGNABLE_ROLES, ROLE_LABELS, canManageUsers, isOwnRow } from '@/lib/admin';
import { getErrorMessage } from '@/lib/errors';
import { createUser, fetchUsers, updateUser, type CreateUserInput } from '@/lib/users-api';
import { useAuthStore } from '@/stores/auth.store';

const EMPTY_FORM: CreateUserInput = { name: '', email: '', password: '', role: 'SITE_ENGINEER' };

export default function UsersPage() {
  const me = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const canManage = !!me && canManageUsers(me.role);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateUserInput>(EMPTY_FORM);

  const users = useQuery({ queryKey: ['users'], queryFn: fetchUsers });

  const create = useMutation({
    mutationFn: () => createUser(form),
    onSuccess: (user) => {
      toast.success(`${user.name} added`);
      setOpen(false);
      setForm(EMPTY_FORM);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const update = useMutation({
    mutationFn: ({ id, ...changes }: { id: string; role?: CreateUserInput['role']; isActive?: boolean }) => updateUser(id, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <>
      <PageHeader
        title="Users"
        description={canManage ? 'Add people to your organization and manage their access.' : 'People in your organization.'}
        actions={canManage && (
          <Button onClick={() => setOpen(true)}>
            <Plus /> New user
          </Button>
        )}
      />

      {users.isPending && <p className="text-muted-foreground">Loading…</p>}
      {users.isError && <p role="alert" className="text-destructive">{getErrorMessage(users.error)}</p>}

      {users.data && (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage && <TableHead className="pr-6 text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.data.map((u) => {
                  const own = isOwnRow(u.id, me?.id); // the API refuses changes to your own account
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="pl-6">
                        <span className="flex items-center gap-3">
                          <UserAvatar name={u.name} />
                          <span>
                            {u.name}{own && <span className="text-muted-foreground"> (you)</span>}
                            <span className="block text-xs text-muted-foreground">{u.email}</span>
                          </span>
                        </span>
                      </TableCell>
                      <TableCell>
                        {canManage && !own && u.role !== 'SUPER_ADMIN' ? (
                          <Select items={ROLE_LABELS} value={u.role} onValueChange={(role) => role && update.mutate({ id: u.id, role: role as CreateUserInput['role'] })}>
                            <SelectTrigger aria-label={`Role of ${u.name}`} className="w-44">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ASSIGNABLE_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="secondary">{ROLE_LABELS[u.role]}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.isActive ? 'default' : 'outline'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell className="pr-6 text-right">
                          <Button
                            variant={u.isActive ? 'destructive' : 'outline'} size="sm" disabled={own || update.isPending}
                            onClick={() => update.mutate({ id: u.id, isActive: !u.isActive })}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <DialogHeader>
              <DialogTitle>New user</DialogTitle>
              <DialogDescription>They can log in right away with this password. The user joins your organization.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="user-name">Name</Label>
              <Input id="user-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="user-email">Email</Label>
              <Input id="user-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="user-password">Password (min 8 characters)</Label>
              <Input id="user-password" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select items={ROLE_LABELS} value={form.role} onValueChange={(role) => role && setForm({ ...form, role: role as CreateUserInput['role'] })}>
                <SelectTrigger aria-label="Role" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ASSIGNABLE_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Adding…' : 'Add user'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
