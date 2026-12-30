import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { ChatViewer } from '@/components/ChatViewer';

export function ChatPage() {
  const { chatId } = useParams<{ chatId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const {
    data: chat,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['chat', chatId],
    queryFn: () => api.chats.get(chatId!),
    enabled: Boolean(chatId),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.chats.remove(chatId!),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['chats'] });
      navigate('/', { replace: true });
    },
  });

  const handleDelete = () => {
    if (!chat) return;
    if (window.confirm(`"${chat.title}" chatini va uning barcha xabarlarini o‘chirmoqchimisiz?`)) {
      deleteMutation.mutate();
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (error || !chat) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-danger">
        {error instanceof Error ? error.message : 'Chat topilmadi'}
      </div>
    );
  }

  return (
    <ChatViewer
      chat={chat}
      onDeleteChat={handleDelete}
      isDeleting={deleteMutation.isPending}
    />
  );
}
