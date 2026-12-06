'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { createDocument, deleteDocument, fetchDocuments, type DocumentItem } from '@/lib/documents-api';
import { CATEGORY_LABELS, DOCUMENT_CATEGORIES, canAddDocument, canDeleteDocument, isSafeUrl, type DocumentCategory } from '@/lib/documents';
import { getErrorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/projects';
import { fetchProjects } from '@/lib/projects-api';
import { useAuthStore } from '@/stores/auth.store';

const ALL = 'ALL'; // the filter Select needs a real value for "every project"

export default function DocumentsPage() {
  const user = useAuthStore((state) => state.user);
  const [projectFilter, setProjectFilter] = useState<string>(ALL);
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<DocumentItem | null>(null);

  // Same key as the dashboard and projects pages, so the cached list is reused.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects() });
  // Query keys start with "documents" so live socket events can refresh them.
  const documents = useQuery({
    queryKey: ['documents', projectFilter],
    queryFn: () => fetchDocuments(projectFilter === ALL ? undefined : projectFilter),
  });

  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? '—';
  const filterItems: Record<string, string> = {
    [ALL]: 'All projects',
    ...Object.fromEntries((projects.data ?? []).map((p) => [p.id, p.name])),
  };

  return (
    <>
      <PageHeader
        title="Documents"
        description="Drawings, permits, contracts and reports, as links."
        actions={
          <>
            <Select items={filterItems} value={projectFilter} onValueChange={(v) => setProjectFilter(v ?? ALL)}>
              <SelectTrigger aria-label="Filter by project" className="w-48 bg-card"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(filterItems).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            {user && canAddDocument(user.role) && (
              <Button onClick={() => setAdding(true)}><Plus /> Add document</Button>
            )}
          </>
        }
      />

      {documents.isPending && <p className="text-muted-foreground">Loading…</p>}
      {documents.isError && <p role="alert" className="text-destructive">{getErrorMessage(documents.error)}</p>}
      {documents.data?.length === 0 && <p className="text-muted-foreground">No documents yet.</p>}

      {!!documents.data?.length && (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Added by</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.data.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>
                      {isSafeUrl(d.url) ? (
                        <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium hover:text-primary hover:underline">
                          {d.name} <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="font-medium">{d.name}</span>
                      )}
                      {d.description && <p className="text-xs text-muted-foreground">{d.description}</p>}
                    </TableCell>
                    <TableCell><Badge variant="secondary">{CATEGORY_LABELS[d.category]}</Badge></TableCell>
                    <TableCell className="text-sm">{projectName(d.projectId)}</TableCell>
                    <TableCell className="text-sm">
                      {d.uploadedBy.name}
                      <span className="block text-xs text-muted-foreground">{formatDate(d.createdAt)}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      {user && canDeleteDocument(user.role, d, user.id) && (
                        <Button variant="destructive" size="sm" aria-label={`Delete ${d.name}`} onClick={() => setToDelete(d)}>
                          <Trash2 />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {adding && (
        <AddDocumentDialog
          projects={projects.data ?? []}
          defaultProjectId={projectFilter === ALL ? undefined : projectFilter}
          onClose={() => setAdding(false)}
        />
      )}
      {toDelete && <DeleteDialog document={toDelete} onClose={() => setToDelete(null)} />}
    </>
  );
}

function AddDocumentDialog({
  projects, defaultProjectId, onClose,
}: { projects: { id: string; name: string }[]; defaultProjectId?: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState(defaultProjectId ?? '');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('DRAWING');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');

  const projectItems = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  const add = useMutation({
    mutationFn: () => createDocument({ projectId, name, category, url, ...(description && { description }) }),
    onSuccess: () => {
      toast.success('Document added');
      queryClient.invalidateQueries({ queryKey: ['documents'] }); // every project filter
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add document</DialogTitle>
          <DialogDescription>Paste the link (http or https) to the file. The file itself is not uploaded here.</DialogDescription>
        </DialogHeader>
        <form id="document-form" onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>Project</Label>
            <Select items={projectItems} value={projectId || null} onValueChange={(v) => setProjectId(v ?? '')}>
              <SelectTrigger aria-label="Project" className="w-full"><SelectValue placeholder="Choose a project…" /></SelectTrigger>
              <SelectContent>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="d-name">Name</Label>
            <Input id="d-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select items={CATEGORY_LABELS} value={category} onValueChange={(v) => v && setCategory(v as DocumentCategory)}>
              <SelectTrigger aria-label="Category" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DOCUMENT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="d-url">Link</Label>
            <Input id="d-url" type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="d-desc">Description (optional)</Label>
            <Textarea id="d-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="document-form" disabled={!projectId || add.isPending}>
            {add.isPending ? 'Adding…' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ document, onClose }: { document: DocumentItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteDocument(document.id),
    onSuccess: () => {
      toast.success('Document deleted');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete document?</DialogTitle>
          <DialogDescription>
            &ldquo;{document.name}&rdquo; will be removed from the project. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
