import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, FileArchive, Loader2, Upload, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import type { ImportJobDto } from '@/lib/types';
import { cn, formatShortDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card, Progress } from '@/components/ui/primitives';

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'done':
      return <Badge variant="success">Tugadi</Badge>;
    case 'failed':
      return <Badge variant="danger">Xato</Badge>;
    case 'parsing':
      return <Badge variant="accent">Qayta ishlanmoqda</Badge>;
    default:
      return <Badge variant="muted">Navbatda</Badge>;
  }
}

export function ImportPage() {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const { data: jobs = [] } = useQuery({
    queryKey: ['imports'],
    queryFn: () => api.imports.list(),
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      const active = list.some((j) => j.status === 'queued' || j.status === 'parsing');
      return active ? 1500 : false;
    },
  });

  const prevDoneCountRef = useRef<number>(0);
  useEffect(() => {
    const doneCount = jobs.filter((j) => j.status === 'done').length;
    if (doneCount > prevDoneCountRef.current) {
      void qc.invalidateQueries({ queryKey: ['chats'] });
    }
    prevDoneCountRef.current = doneCount;
  }, [jobs, qc]);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => api.imports.upload(file),
    onSuccess: async () => {
      setUploadError(null);
      await qc.invalidateQueries({ queryKey: ['imports'] });
    },
    onError: (err) => {
      setUploadError(err instanceof Error ? err.message : 'Yuklashda xato');
    },
  });

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.zip') && !lower.endsWith('.json')) {
        setUploadError('Faqat .zip yoki .json fayl qabul qilinadi');
        return;
      }
      uploadMutation.mutate(file);
    },
    [uploadMutation],
  );

  const renderProgress = (job: ImportJobDto) => {
    if (job.status === 'done') return 100;
    if (job.totalCount && job.totalCount > 0) {
      return Math.round(((job.processedCount + job.skippedCount) / job.totalCount) * 100);
    }
    if (job.status === 'parsing') return 45;
    return 10;
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-[56px] shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
        <Link
          to="/"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-[15px] font-semibold leading-tight text-foreground">
            Eksport import qilish
          </h1>
          <p className="text-xs text-muted-foreground">
            Telegram Desktop `.zip` yoki `result.json`
          </p>
        </div>
      </header>

      <div className="tg-wallpaper min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        <div className="mx-auto max-w-2xl space-y-5">
          {/* Dropzone */}
          <Card
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              'tg-bubble-shadow flex flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-surface/95 p-9 text-center backdrop-blur-md transition-colors',
              dragging ? 'border-accent bg-accent-soft/70' : 'border-border hover:border-accent/60',
            )}
          >
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
              {uploadMutation.isPending ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <FileArchive className="h-7 w-7" />
              )}
            </div>
            <div className="text-[15px] font-semibold text-foreground">
              {uploadMutation.isPending
                ? 'Fayl yuklanmoqda...'
                : 'Eksport .zip faylini shu yerga tashlang'}
            </div>
            <div className="mt-1 max-w-sm text-xs text-muted-foreground">
              Rasm va video preview’lar chiqishi uchun Telegram eksport papkasini to‘liq `.zip` qilib yuklang.
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Button
              className="mt-4 rounded-full px-5"
              disabled={uploadMutation.isPending}
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Fayl tanlash
            </Button>
            {uploadError && (
              <div className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-1.5 text-xs text-danger">
                {uploadError}
              </div>
            )}
          </Card>

          {/* Job History */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="tg-pill rounded-full px-3 py-0.5 text-xs font-medium">
                Import tarixi
              </span>
            </div>

            {jobs.length === 0 ? (
              <Card className="tg-bubble-shadow rounded-2xl border-0 bg-surface/90 p-6 text-center text-xs text-muted-foreground backdrop-blur-md">
                Hali import vazifalari yo‘q.
              </Card>
            ) : (
              <div className="space-y-2.5">
                {jobs.map((job) => (
                  <Card
                    key={job.id}
                    className="tg-bubble-shadow rounded-2xl border-border/60 bg-surface/95 p-4 backdrop-blur-md"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {job.status === 'done' && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                        )}
                        {job.status === 'failed' && (
                          <XCircle className="h-4 w-4 shrink-0 text-danger" />
                        )}
                        {(job.status === 'queued' || job.status === 'parsing') && (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
                        )}
                        <span className="truncate text-sm font-semibold text-foreground">
                          {job.chatTitle ?? job.originalName ?? 'Eksport fayli'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={job.status} />
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatShortDate(job.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3">
                      <Progress value={renderProgress(job)} />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          Qo‘shildi: <strong className="text-foreground">{job.processedCount}</strong>
                          {' · '}
                          O‘tkazildi: <strong className="text-foreground">{job.skippedCount}</strong>
                          {job.totalCount !== null ? ` · Jami: ${job.totalCount}` : ''}
                        </span>
                        {job.chatId && job.status === 'done' && (
                          <Link
                            to={`/chats/${job.chatId}`}
                            className="font-semibold text-accent hover:underline"
                          >
                            Chatni ochish →
                          </Link>
                        )}
                      </div>
                    </div>

                    {job.errorLog && (
                      <div className="mt-2.5 rounded-xl border border-danger/30 bg-danger/10 p-2 text-xs font-mono text-danger break-all">
                        {job.errorLog}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
