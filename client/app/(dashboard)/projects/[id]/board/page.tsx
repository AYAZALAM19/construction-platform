'use client';

import { useParams } from 'next/navigation';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export default function ProjectBoardPage() {
  const { id } = useParams<{ id: string }>();
  return <PagePlaceholder title={`Board for project ${id}`} />;
}
