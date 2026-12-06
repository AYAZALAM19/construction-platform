'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { addComment, fetchComments } from '@/lib/comments-api';
import { getErrorMessage } from '@/lib/errors';

// The conversation of one task. New comments from other people arrive live (query key "comments").
export function TaskComments({ taskId }: { taskId: string }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const comments = useQuery({ queryKey: ['comments', taskId], queryFn: () => fetchComments(taskId) });
  const send = useMutation({
    mutationFn: () => addComment(taskId, text.trim()),
    onSuccess: () => {
      setText('');
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send.mutate();
  };

  return (
    <section className="mt-2 border-t pt-4" aria-label="Comments">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><MessageSquare className="size-4" /> Comments ({comments.data?.length ?? 0})</h3>
      <ul className="max-h-40 space-y-3 overflow-y-auto">
        {comments.data?.length === 0 && <li className="text-sm text-muted-foreground">No comments yet.</li>}
        {comments.data?.map((c) => (
          <li key={c.id} className="flex gap-2 text-sm">
            <UserAvatar name={c.author.name} />
            <div>
              <p><span className="font-medium">{c.author.name}</span> <span className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span></p>
              <p className="whitespace-pre-wrap">{c.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <Input aria-label="Write a comment" placeholder="Write a comment…" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
        <Button type="submit" disabled={!text.trim() || send.isPending}>Send</Button>
      </form>
      {send.isError && <p role="alert" className="mt-1 text-sm text-destructive">{getErrorMessage(send.error)}</p>}
    </section>
  );
}
