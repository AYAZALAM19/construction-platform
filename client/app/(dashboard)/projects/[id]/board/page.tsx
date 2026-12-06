'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PageHeader } from '@/components/PageHeader';
import { TaskBoard } from '@/components/board/TaskBoard';
import { buttonVariants } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import { fetchProject } from '@/lib/projects-api';
import { cn } from '@/lib/utils';

export default function ProjectBoardPage() {
  const { id } = useParams<{ id: string }>();
  // Same key as the project page, so the cached project (and its members) is reused.
  const project = useQuery({ queryKey: ['project', id], queryFn: () => fetchProject(id) });

  if (project.isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (project.isError) return <p role="alert" className="text-destructive">{getErrorMessage(project.error)}</p>;

  return (
    <>
      <PageHeader
        title={`${project.data.name} board`}
        description="Drag a card to change its status. Click a card to edit it."
        actions={<Link href={`/projects/${id}`} className={cn(buttonVariants({ variant: 'outline' }))}>← Back to project</Link>}
      />
      <TaskBoard projectId={id} members={project.data.members} />
    </>
  );
}
