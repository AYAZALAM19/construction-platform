'use client';

import { useParams } from 'next/navigation';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <PagePlaceholder title={`Project ${id}`} />;
}
