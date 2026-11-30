import { useRef, useState } from 'react';
import {
  FileArchive,
  FolderOpen,
  Loader2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import type { AtlasDataset, Locale } from '../types/genealogy';
import { getTranslations } from '../lib/i18n';
import { loadFromDirectoryHandle, loadFromFiles } from '../lib/loaders';

interface ImportModalProps {
  locale: Locale;
  onClose: () => void;
  onDatasetLoaded: (dataset: AtlasDataset) => void;
  onLoadDemo: () => void;
}

interface WebkitEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => { readEntries: (cb: (entries: WebkitEntryLike[]) => void) => void };
}

export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items || []);
  const entries: WebkitEntryLike[] = [];
  for (const it of items) {
    const raw = (it as unknown as { webkitGetAsEntry?: () => WebkitEntryLike | null }).webkitGetAsEntry?.();
    if (raw) entries.push(raw);
  }

  if (entries.length === 0) {
    return Array.from(dataTransfer.files || []);
  }

  const out: File[] = [];
  const walk = async (entry: WebkitEntryLike, prefix: string) => {
    if (entry.isFile && entry.file) {
      await new Promise<void>((resolve) => {
        entry.file!(
          (file) => {
            const relPath = prefix ? `${prefix}/${file.name}` : file.name;
            Object.defineProperty(file, 'webkitRelativePath', { value: relPath, configurable: true });
            out.push(file);
            resolve();
          },
          () => resolve(),
        );
      });
    } else if (entry.isDirectory && entry.createReader) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'inbox') return;
      const reader = entry.createReader();
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      while (true) {
        const batch = await new Promise<WebkitEntryLike[]>((resolve) => reader.readEntries(resolve));
        if (!batch || batch.length === 0) break;
        for (const child of batch) {
          await walk(child, nextPrefix);
        }
      }
    }
  };

  for (const e of entries) {
    await walk(e, '');
  }
  return out;
}

export function ImportModal({
  locale,
  onClose,
  onDatasetLoaded,
  onLoadDemo,
}: ImportModalProps) {
  const t = getTranslations(locale);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLoadFiles = async (files: FileList | File[]) => {
    setError(null);
    setLoading(true);
    try {
      const ds = await loadFromFiles(files);
      onDatasetLoaded(ds);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePickDirectory = async () => {
    const picker = (window as Window & { showDirectoryPicker?: () => Promise<unknown> }).showDirectoryPicker;
    if (typeof picker === 'function') {
      setError(null);
      setLoading(true);
      try {
        const handle = await picker();
        const ds = await loadFromDirectoryHandle(handle as Parameters<typeof loadFromDirectoryHandle>[0]);
        onDatasetLoaded(ds);
        onClose();
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        setLoading(false);
      }
    } else {
      folderInputRef.current?.click();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif-editorial text-xl font-semibold">{t.importModal.title}</h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">{t.importModal.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setDragOver(false);
              const files = await extractDroppedFiles(e.dataTransfer);
              if (files.length > 0) await handleLoadFiles(files);
            }}
            className={`rounded-2xl border-2 border-dashed p-7 text-center transition ${
              dragOver
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--bg)]/60'
            }`}
          >
            {loading ? (
              <div className="py-4 space-y-2">
                <Loader2 className="w-8 h-8 mx-auto animate-spin text-[var(--accent)]" />
                <div className="text-sm font-medium">{t.importModal.loading}</div>
              </div>
            ) : (
              <>
                <UploadCloud className="w-10 h-10 mx-auto text-[var(--accent)] mb-3" />
                <p className="text-sm font-medium text-[var(--ink)]">{t.importModal.dropHint}</p>
                <p className="text-xs text-[var(--ink-muted)] mt-2 max-w-md mx-auto leading-relaxed">
                  {t.importModal.supportedFormats}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                  <button
                    type="button"
                    onClick={handlePickDirectory}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-92 transition cursor-pointer shadow-xs"
                  >
                    <FolderOpen className="w-4 h-4" />
                    {t.importModal.pickFolder}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
                  >
                    <FileArchive className="w-4 h-4" />
                    {t.importModal.pickFiles}
                  </button>
                </div>
              </>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-[var(--rejected-bg)] text-[var(--rejected)] px-4 py-3 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Privacy guarantee */}
          <div className="flex items-start gap-2.5 rounded-xl bg-[var(--fact-bg)]/65 text-[var(--fact)] px-4 py-3 text-xs">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t.importModal.privacyGuarantee}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                onLoadDemo();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t.importModal.tryDemo}
            </button>
            <span className="text-[11px] font-mono-code text-[var(--ink-muted)] truncate max-w-[290px]">
              GENKIT_WORKSPACE=… npm run dev
            </span>
          </div>
        </div>

        {/* Hidden native inputs */}
        <input
          ref={folderInputRef}
          type="file"
          multiple
          {...({ webkitdirectory: '' } as Record<string, string>)}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) handleLoadFiles(e.target.files);
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,.json,.ged,.gedcom,.html,.htm"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) handleLoadFiles(e.target.files);
          }}
        />
      </div>
    </div>
  );
}
