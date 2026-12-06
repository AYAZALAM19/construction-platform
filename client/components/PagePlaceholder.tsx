import { Construction } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from './PageHeader';

export function PagePlaceholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
          <Construction className="size-10 text-primary" />
          <p className="font-medium">Under construction</p>
          <p className="text-sm text-muted-foreground">This page is built in a later step.</p>
        </CardContent>
      </Card>
    </>
  );
}
