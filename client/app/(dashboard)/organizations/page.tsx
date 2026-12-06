'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { canCreateOrganization, formatDateTime } from '@/lib/admin';
import { getErrorMessage } from '@/lib/errors';
import { createOrganization, fetchOrganizations, type CreateOrganizationInput } from '@/lib/organizations-api';
import { useAuthStore } from '@/stores/auth.store';

const EMPTY_FORM: CreateOrganizationInput = { name: '', admin: { name: '', email: '', password: '' } };

export default function OrganizationsPage() {
  const me = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const canCreate = !!me && canCreateOrganization(me.role);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateOrganizationInput>(EMPTY_FORM);

  // The API already narrows this: SUPER_ADMIN gets every org, an ORG_ADMIN gets only their own.
  const organizations = useQuery({ queryKey: ['organizations'], queryFn: fetchOrganizations });

  const create = useMutation({
    mutationFn: () => createOrganization(form),
    onSuccess: ({ organization }) => {
      toast.success(`${organization.name} created`);
      setOpen(false);
      setForm(EMPTY_FORM);
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <>
      <PageHeader
        title="Organizations"
        description={canCreate ? 'Every company using the platform. Each one is fully separate.' : 'Your organization.'}
        actions={canCreate && (
          <Button onClick={() => setOpen(true)}>
            <Plus /> New organization
          </Button>
        )}
      />

      {organizations.isPending && <p className="text-muted-foreground">Loading…</p>}
      {organizations.isError && <p role="alert" className="text-destructive">{getErrorMessage(organizations.error)}</p>}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {organizations.data?.map((org) => (
          <li key={org.id}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Building2 className="size-5" />
                  </span>
                  {org.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-sm text-muted-foreground">
                <Badge variant={org.isActive ? 'default' : 'outline'}>{org.isActive ? 'Active' : 'Inactive'}</Badge>
                <span>Since {formatDateTime(org.createdAt)}</span>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <DialogHeader>
              <DialogTitle>New organization</DialogTitle>
              <DialogDescription>An organization always starts with its first admin. Both are created together or not at all.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="org-name">Organization name</Label>
              <Input id="org-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-name">Admin name</Label>
              <Input id="admin-name" required value={form.admin.name} onChange={(e) => setForm({ ...form, admin: { ...form.admin, name: e.target.value } })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-email">Admin email</Label>
              <Input id="admin-email" type="email" required value={form.admin.email} onChange={(e) => setForm({ ...form, admin: { ...form.admin, email: e.target.value } })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-password">Admin password (min 8 characters)</Label>
              <Input id="admin-password" type="password" required minLength={8} value={form.admin.password} onChange={(e) => setForm({ ...form, admin: { ...form.admin, password: e.target.value } })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create organization'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
