'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, PackagePlus, Truck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import { PageHeader } from '@/components/PageHeader';
import { Pager } from '@/components/Pager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getErrorMessage } from '@/lib/errors';
import { canAllocate, canManageInventory, canViewInventory, formatQuantity, isLowStock, parseQuantity } from '@/lib/inventory';
import {
  allocateStock, createItem, fetchAllocations, fetchItemsPage, restockItem, type InventoryItem,
} from '@/lib/inventory-api';
import { fetchProjects } from '@/lib/projects-api';
import { useDebounced } from '@/lib/useDebounced';
import { useAuthStore } from '@/stores/auth.store';

// Only one dialog is open at a time, so one piece of state describes which and for what.
type DialogState = { kind: 'create' } | { kind: 'restock'; item: InventoryItem } | { kind: 'allocate'; item: InventoryItem } | null;

const PAGE_SIZE = 10;

export default function InventoryPage() {
  const user = useAuthStore((state) => state.user);
  const [dialog, setDialog] = useState<DialogState>(null);
  const role = user?.role;

  // Query keys all start with 'inventory', so one invalidate refreshes everything (and live socket events can too).
  // Search, the low-stock filter and paging are done by the server; every option is part of the key.
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounced(search.trim());
  const list = useQuery({
    queryKey: ['inventory', 'items', debouncedSearch, lowOnly, page],
    queryFn: () => fetchItemsPage({ search: debouncedSearch, lowStock: lowOnly || undefined, page, limit: PAGE_SIZE }),
    enabled: !!role && canViewInventory(role),
    placeholderData: (previous) => previous,
  });
  const items = { ...list, data: list.data?.items };
  const allocations = useQuery({ queryKey: ['inventory', 'allocations'], queryFn: () => fetchAllocations(), enabled: !!role && canViewInventory(role) });

  if (!user) return null;
  if (!canViewInventory(user.role)) {
    return (
      <>
        <PageHeader title="Inventory" />
        <p className="text-muted-foreground">Your role cannot open the inventory.</p>
      </>
    );
  }

  const manage = canManageInventory(user.role);
  const allocate = canAllocate(user.role);

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Materials in stock and where they were sent."
        actions={
          <>
            <Input aria-label="Search materials" className="w-52 bg-card" placeholder="Search name or SKU" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={lowOnly} onCheckedChange={(checked) => { setLowOnly(checked === true); setPage(1); }} aria-label="Low stock only" />
              Low stock only
            </label>
            {manage && <Button onClick={() => setDialog({ kind: 'create' })}><PackagePlus /> New item</Button>}
          </>
        }
      />

      <Card>
        <CardContent>
          {items.isPending && <p className="text-muted-foreground">Loading…</p>}
          {items.isError && <p role="alert" className="text-destructive">{getErrorMessage(items.error)}</p>}
          {items.data?.length === 0 && <p className="text-muted-foreground">{debouncedSearch || lowOnly ? 'No item matches.' : 'No items yet.'}</p>}
          {!!items.data?.length && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>In stock</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.data.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <span className="font-medium">{item.name}</span>
                      {item.sku && <span className="block text-xs text-muted-foreground">SKU {item.sku}</span>}
                    </TableCell>
                    <TableCell>
                      <span className="mr-2">{formatQuantity(item.quantity, item.unit)}</span>
                      {isLowStock(item) && <Badge variant="destructive">Low stock</Badge>}
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      {manage && <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'restock', item })}><Package /> Restock</Button>}
                      {allocate && <Button size="sm" onClick={() => setDialog({ kind: 'allocate', item })}><Truck /> Allocate</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>{list.data && <Pager page={page} total={list.data.total} limit={PAGE_SIZE} onPage={setPage} />}

      <CardTitle>Allocation history</CardTitle></CardHeader>
        <CardContent>
          {allocations.data?.length === 0 && <p className="text-sm text-muted-foreground">Nothing allocated yet.</p>}
          {!!allocations.data?.length && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allocations.data.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-muted-foreground">{new Date(a.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</TableCell>
                    <TableCell>{a.item?.name ?? '—'}</TableCell>
                    <TableCell>{a.item ? formatQuantity(a.quantity, a.item.unit) : a.quantity}</TableCell>
                    <TableCell>{a.project?.name ?? '—'}</TableCell>
                    <TableCell>{a.allocatedBy?.name ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <CreateItemDialog open={dialog?.kind === 'create'} onClose={() => setDialog(null)} />
      <RestockDialog item={dialog?.kind === 'restock' ? dialog.item : null} onClose={() => setDialog(null)} />
      <AllocateDialog item={dialog?.kind === 'allocate' ? dialog.item : null} onClose={() => setDialog(null)} />
    </>
  );
}

function CreateItemDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', sku: '', unit: '', quantity: '', threshold: '' });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const create = useMutation({
    mutationFn: () =>
      createItem({
        name: form.name,
        unit: form.unit,
        sku: form.sku || undefined,
        quantity: form.quantity ? Number(form.quantity) : undefined,
        lowStockThreshold: form.threshold ? Number(form.threshold) : undefined,
      }),
    onSuccess: () => {
      toast.success('Item created');
      setForm({ name: '', sku: '', unit: '', quantity: '', threshold: '' });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>New inventory item</DialogTitle>
            <DialogDescription>Opening stock can be zero. Add more later with Restock.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="item-name">Name</Label>
              <Input id="item-name" required value={form.name} onChange={set('name')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-unit">Unit (bag, kg, pcs)</Label>
              <Input id="item-unit" required value={form.unit} onChange={set('unit')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-sku">SKU (optional)</Label>
              <Input id="item-sku" value={form.sku} onChange={set('sku')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-qty">Opening stock</Label>
              <Input id="item-qty" type="number" min="0" step="any" value={form.quantity} onChange={set('quantity')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-threshold">Low stock at</Label>
              <Input id="item-threshold" type="number" min="0" step="any" value={form.threshold} onChange={set('threshold')} />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Create item'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RestockDialog({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [quantity, setQuantity] = useState('');
  const parsed = parseQuantity(quantity);

  const restock = useMutation({
    mutationFn: () => restockItem(item!.id, parsed!),
    onSuccess: (updated) => {
      toast.success(`Stock is now ${formatQuantity(updated.quantity, updated.unit)}`);
      setQuantity('');
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed !== null) restock.mutate();
  };

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Restock {item?.name}</DialogTitle>
            <DialogDescription>Currently {item ? formatQuantity(item.quantity, item.unit) : ''} in stock.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="restock-qty">Quantity to add</Label>
            <Input id="restock-qty" type="number" min="0" step="any" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={parsed === null || restock.isPending}>{restock.isPending ? 'Saving…' : 'Add stock'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AllocateDialog({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState('');
  const [quantity, setQuantity] = useState('');
  const parsed = parseQuantity(quantity);

  // Same key as the projects page, so the list is usually already cached.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects(), enabled: !!item });
  const projectLabels = Object.fromEntries((projects.data ?? []).map((p) => [p.id, p.name]));

  const allocate = useMutation({
    mutationFn: () => allocateStock({ itemId: item!.id, projectId, quantity: parsed! }),
    onSuccess: ({ item: updated }) => {
      toast.success(`Allocated. ${formatQuantity(updated.quantity, updated.unit)} left`);
      setQuantity('');
      setProjectId('');
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onClose();
    },
    // The server is the judge: for example 409 INSUFFICIENT_STOCK when someone else took the stock first.
    onError: (err) => {
      toast.error(getErrorMessage(err));
      queryClient.invalidateQueries({ queryKey: ['inventory'] }); // show the real stock now
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed !== null && projectId) allocate.mutate();
  };
  const tooMuch = item && parsed !== null && parsed > item.quantity;

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Allocate {item?.name}</DialogTitle>
            <DialogDescription>In stock: {item ? formatQuantity(item.quantity, item.unit) : ''}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Project</Label>
            <Select items={projectLabels} value={projectId || null} onValueChange={(v) => setProjectId(v ?? '')}>
              <SelectTrigger aria-label="Project" className="w-full"><SelectValue placeholder="Choose a project…" /></SelectTrigger>
              <SelectContent>
                {projects.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="alloc-qty">Quantity</Label>
            <Input id="alloc-qty" type="number" min="0" step="any" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            {tooMuch && <p className="text-xs text-destructive">More than the stock on hand. The server will refuse this.</p>}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={parsed === null || !projectId || allocate.isPending}>
              {allocate.isPending ? 'Allocating…' : 'Allocate'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
