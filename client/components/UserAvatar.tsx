import { cn } from '@/lib/utils';

// Round badge with the initials of the name, for example "Asha Admin" -> "AA".
export function UserAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return (
    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground', className)}>
      {initials}
    </span>
  );
}
