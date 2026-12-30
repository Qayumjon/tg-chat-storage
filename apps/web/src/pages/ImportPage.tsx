import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileArchive, Loader2, Upload, XCircle } from 'lucide-react';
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

  // Refresh chat list automatically whenever a job finishes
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
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Telegram Eksport Import</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            `result.json` yoki media bilan birga ZIP qilingan eksport papkasini yuklang. Jarayon BullMQ worker’da bajariladi.
          </p>
        </div>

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
            'flex flex-col items-center justify-center border-2 border-dashed p-10 text-center transition-colors',
            dragging ? 'border-accent bg-accent-soft' : 'border-border hover:border-accent/60',
          )}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            {uploadMutation.isPending ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <FileArchive className="h-6 w-6" />
            )}
          </div>
          <div className="text-sm font-medium">
            {uploadMutation.isPending
              ? 'Fayl yuklanmoqda...'
              : 'Eksport .zip yoki result.json faylini shu yerga tashlang'}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Takroriy import xavfsiz — mavjud xabarlar dublikat bo‘lmaydi (`skipDuplicates`).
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
            className="mt-4"
            disabled={uploadMutation.isPending}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            Fayl tanlash
          </Button>
          {uploadError && (
            <div className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-1.5 text-xs text-danger">
              {uploadError}
            </div>
          )}
        </Card>

        {/* Job History */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground">Import tarixi</h2>
          {jobs.length === 0 ? (
            <Card className="p-6 text-center text-xs text-muted-foreground">
              Hali import vazifalari yo‘q.
            </Card>
          ) : (
            <div className="space-y-2.5">
              {jobs.map((job) => (
                <Card key={job.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {job.status === 'done' && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                      )}
                      {job.status === 'failed' && (
                        <XCircle className="h-4 w-4 shrink-0 text-danger" />
                      )}
                      {(job.status === 'queued' || job.status === 'parsing') && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
                      )}
                      <span className="truncate text-sm font-medium">
                        {job.chatTitle ?? job.originalName ?? 'Eksport fayli'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={job.status} />
                      <span className="text-xs text-muted-foreground">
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
                        O‘tkazib yuborildi (mavjud):{' '}
                        <strong className="text-foreground">{job.skippedCount}</strong>
                        {job.totalCount !== null ? ` · Jami: ${job.totalCount}` : ''}
                      </span>
                      {job.chatId && job.status === 'done' && (
                        <Link
                          to={`/chats/${job.chatId}`}
                          className="font-medium text-accent hover:underline"
                        >
                          Chatni ochish →
                        </Link>
                      )}
                    </div>
                  </div>

                  {job.errorLog && (
                    <div className="mt-2.5 rounded-lg border border-danger/30 bg-danger/10 p-2 text-xs font-mono text-danger break-all">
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
  );
}
