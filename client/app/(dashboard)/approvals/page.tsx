'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  canDecide, canRequestApproval, countByTab, filterByTab, formatAmount, formatDateTime, STATUS_LABELS, TAB_LABELS, TYPE_LABELS, type Tab,
} from '@/lib/approvals';
import { createApproval, decideApproval, fetchApprovals, type Approval, type ApprovalStatus, type ApprovalType, type Decision } from '@/lib/approvals-api';
import { getErrorMessage } from '@/lib/errors';
import { fetchProjects } from '@/lib/projects-api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

const TABS = Object.keys(TAB_LABELS) as Tab[];

const STATUS_STYLE: Record<ApprovalStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-red-100 text-red-800',
};

function StatusBadge({ status }: { status: ApprovalStatus }) {
  return <Badge variant="secondary" className={cn(STATUS_STYLE[status])}>{STATUS_LABELS[status]}</Badge>;
}

// ---------- dialog: ask for a new approval ----------
function NewRequestDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState('');
  const [type, setType] = useState<ApprovalType>('MATERIAL');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  // Same key as the dashboard, so the cached project list is reused.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects(), enabled: open });
  const projectLabels = Object.fromEntries((projects.data ?? []).map((p) => [p.id, p.name]));

  const create = useMutation({
    mutationFn: () =>
      createApproval({
        projectId, type, title,
        description: description || undefined,
        amount: amount === '' ? undefined : Number(amount),
      }),
    onSuccess: () => {
      toast.success('Approval requested');
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      setProjectId(''); setTitle(''); setAmount(''); setDescription('');
      onOpenChange(false);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request an approval</DialogTitle>
          <DialogDescription>A project manager or admin will review it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="approval-project">Project</Label>
            <Select items={projectLabels} value={projectId || null} onValueChange={(v) => setProjectId(v ?? '')}>
              <SelectTrigger id="approval-project" aria-label="Project" className="w-full">
                <SelectValue placeholder="Choose a project…" />
              </SelectTrigger>
              <SelectContent>
                {(projects.data ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="approval-type">Type</Label>
              <Select items={TYPE_LABELS} value={type} onValueChange={(v) => v && setType(v as ApprovalType)}>
                <SelectTrigger id="approval-type" aria-label="Type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(TYPE_LABELS) as ApprovalType[]).map((t) => <SelectItem key={t} value={t}>{TYPE_LABELS[t]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="approval-amount">Amount (₹)</Label>
              <Input id="approval-amount" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="approval-title">Title</Label>
            <Input id="approval-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 50 bags of cement" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="approval-description">Details (optional)</Label>
            <Textarea id="approval-description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !projectId || !title.trim()}>
              {create.isPending ? 'Sending…' : 'Send request'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------- dialog: approve or reject with a required comment ----------
function DecisionDialog({ approval, onClose }: { approval: Approval | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');

  const decide = useMutation({
    mutationFn: (decision: Decision) => decideApproval(approval!.id, decision, comment.trim()),
    onSuccess: (updated) => {
      toast.success(updated.status === 'APPROVED' ? 'Approved' : 'Rejected');
      setComment('');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
    // Success or failure (for example "already decided"), reload the list so it shows the truth.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['approvals'] }),
  });

  const blank = comment.trim() === '';
  return (
    <Dialog open={approval !== null} onOpenChange={(open) => { if (!open) { setComment(''); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Review: {approval?.title}</DialogTitle>
          <DialogDescription>
            {approval?.requestedBy?.name ?? 'Someone'} asked for {formatAmount(approval?.amount)} on {approval?.projectId?.name ?? 'a project'}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="decision-comment">Comment (required)</Label>
          <Textarea id="decision-comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Why are you approving or rejecting?" />
        </div>
        <DialogFooter>
          <Button type="button" variant="destructive" disabled={blank || decide.isPending} onClick={() => decide.mutate('REJECTED')}>Reject</Button>
          <Button type="button" disabled={blank || decide.isPending} onClick={() => decide.mutate('APPROVED')}>Approve</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- one approval ----------
function ApprovalCard({ approval, onReview }: { approval: Approval; onReview: (a: Approval) => void }) {
  const user = useAuthStore((state) => state.user);
  const [showHistory, setShowHistory] = useState(false);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>{approval.title}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {TYPE_LABELS[approval.type]} · {approval.projectId?.name ?? 'Unknown project'} · {formatAmount(approval.amount)}
          </p>
        </div>
        <StatusBadge status={approval.status} />
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {approval.description && <p>{approval.description}</p>}
        <p className="text-muted-foreground">
          Requested by <span className="font-medium text-foreground">{approval.requestedBy?.name ?? 'Unknown'}</span> on {formatDateTime(approval.createdAt)}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {canDecide(user, approval) && <Button size="sm" onClick={() => onReview(approval)}>Review</Button>}
          {approval.history.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setShowHistory((v) => !v)}>
              {showHistory ? <ChevronUp /> : <ChevronDown />} History ({approval.history.length})
            </Button>
          )}
        </div>

        {showHistory && (
          <ul className="divide-y rounded-md border">
            {approval.history.map((entry, i) => (
              <li key={i} className="space-y-1 p-3">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{entry.reviewer?.name ?? 'Unknown reviewer'}</span>
                  <StatusBadge status={entry.decision} />
                  <span className="text-xs text-muted-foreground">{formatDateTime(entry.at)}</span>
                </p>
                <p className="text-muted-foreground">“{entry.comment}”</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function ApprovalsPage() {
  const user = useAuthStore((state) => state.user);
  const [tab, setTab] = useState<Tab>('PENDING');
  const [newOpen, setNewOpen] = useState(false);
  const [reviewing, setReviewing] = useState<Approval | null>(null);

  // One list for every tab: the tabs just filter it, so the counts are always right.
  const approvals = useQuery({ queryKey: ['approvals'], queryFn: fetchApprovals });
  const items = approvals.data ?? [];
  const counts = countByTab(items);
  const visible = filterByTab(items, tab);

  return (
    <>
      <PageHeader
        title="Approvals"
        description="Requests for materials, expenses and changes. Nobody can approve their own request."
        actions={
          user && canRequestApproval(user.role) ? (
            <Button onClick={() => setNewOpen(true)}><Plus /> New request</Button>
          ) : undefined
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          {TABS.map((t) => <TabsTrigger key={t} value={t}>{TAB_LABELS[t]} ({counts[t]})</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {approvals.isPending && <p className="mt-6 text-muted-foreground">Loading…</p>}
      {approvals.isError && <p role="alert" className="mt-6 text-destructive">{getErrorMessage(approvals.error)}</p>}
      {approvals.isSuccess && visible.length === 0 && <p className="mt-6 text-muted-foreground">Nothing here.</p>}

      <ul className="mt-6 grid gap-4 lg:grid-cols-2">
        {visible.map((a) => (
          <li key={a.id}><ApprovalCard approval={a} onReview={setReviewing} /></li>
        ))}
      </ul>

      <NewRequestDialog open={newOpen} onOpenChange={setNewOpen} />
      <DecisionDialog approval={reviewing} onClose={() => setReviewing(null)} />
    </>
  );
}
