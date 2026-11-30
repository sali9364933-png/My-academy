import { useEffect, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  getFirestoreHomeworkPdfBlobUrl,
  subscribeStudentHomework,
} from '../../services/firestoreService';
import type { HomeworkRecord, SubjectName } from '../../types';
import { formatFileSize, getBatchLabel, SUBJECT_OPTIONS } from '../../utils/batches';

export function StudentHomeworkPage() {
  const { studentProfile } = useAuth();
  const { showToast } = useToast();
  const [homework, setHomework] = useState<HomeworkRecord[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | SubjectName>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [previewHw, setPreviewHw] = useState<HomeworkRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [loadingPdfId, setLoadingPdfId] = useState<string | null>(null);

  useEffect(() => {
    if (!studentProfile?.batchId) return;
    setLoading(true);
    const unsub = subscribeStudentHomework(
      studentProfile.batchId,
      (items) => {
        setHomework(items);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [studentProfile?.batchId]);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    };
  }, [previewBlobUrl]);

  if (!studentProfile) return null;

  const resolvePdfUrl = async (hw: HomeworkRecord): Promise<{ url: string; isBlob: boolean }> => {
    if (hw.pdfUrl.startsWith('/api/') && hw.pdfStoragePath.startsWith('firestore://homeworkFiles/')) {
      try {
        const res = await fetch(hw.pdfUrl, { method: 'HEAD' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/pdf')) {
          return { url: hw.pdfUrl, isBlob: false };
        }
      } catch {
        // Static hosting (e.g. Vercel) without Express API -> assemble PDF directly from Firestore
      }
      const blobUrl = await getFirestoreHomeworkPdfBlobUrl(hw.pdfStoragePath);
      return { url: blobUrl, isBlob: true };
    }
    return { url: hw.pdfUrl, isBlob: false };
  };

  const handleOpenPreview = async (hw: HomeworkRecord) => {
    setLoadingPdfId(hw.id);
    try {
      const resolved = await resolvePdfUrl(hw);
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
      setPreviewBlobUrl(resolved.isBlob ? resolved.url : null);
      setPreviewUrl(resolved.url);
      setPreviewHw(hw);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to load PDF.';
      showToast('error', 'PDF Load Failed', msg);
    } finally {
      setLoadingPdfId(null);
    }
  };

  const handleClosePreview = () => {
    setPreviewHw(null);
    setPreviewUrl('');
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
  };

  const handleDownloadPdf = async (hw: HomeworkRecord) => {
    setLoadingPdfId(hw.id);
    try {
      const resolved = await resolvePdfUrl(hw);
      const a = document.createElement('a');
      a.href = resolved.isBlob
        ? resolved.url
        : `${resolved.url}${resolved.url.startsWith('/api/') ? '?download=1' : ''}`;
      a.download = hw.pdfFileName || 'homework.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (resolved.isBlob) {
        setTimeout(() => URL.revokeObjectURL(resolved.url), 10000);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to download PDF.';
      showToast('error', 'Download Failed', msg);
    } finally {
      setLoadingPdfId(null);
    }
  };

  const filtered = homework.filter((hw) => {
    if (subjectFilter !== 'ALL' && hw.subject !== subjectFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      hw.title.toLowerCase().includes(q) ||
      hw.subject.toLowerCase().includes(q) ||
      hw.instructions.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-[#22D3EE]">Assignments</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">
          PDF Homework — {getBatchLabel(studentProfile.batchId)}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Open or download official PDF assignments published for your batch.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search homework by title or instruction..."
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', ...SUBJECT_OPTIONS] as const).map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubjectFilter(sub)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subjectFilter === sub
                  ? 'bg-[#0B3D91] text-white'
                  : 'border border-white/10 bg-[#0D1525] text-slate-300 hover:text-white'
              }`}
            >
              {sub === 'ALL' ? 'All Subjects' : sub}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-8 text-center text-sm text-slate-400">
          Loading PDF homework...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-10 text-center">
          <FileText className="h-8 w-8 text-slate-500 mx-auto" />
          <p className="mt-3 text-sm font-medium text-white">No Homework Assignments Found</p>
          <p className="mt-1 text-xs text-slate-400">
            Published PDF homework for {getBatchLabel(studentProfile.batchId)} will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((hw) => (
            <article
              key={hw.id}
              className="rounded-xl border border-white/10 bg-[#0D1525] p-5 flex flex-col md:flex-row md:items-center justify-between gap-5"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="text-[#22D3EE] font-medium">{hw.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>Published {hw.publishDate}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-amber-300">Deadline {hw.deadline}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-white">{hw.title}</h2>
                {hw.instructions && (
                  <p className="text-sm text-slate-300 leading-relaxed">{hw.instructions}</p>
                )}
                <p className="text-xs font-mono-tabular text-slate-400">
                  {hw.pdfFileName} · {formatFileSize(hw.pdfFileSize)}
                </p>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={loadingPdfId === hw.id}
                  onClick={() => void handleOpenPreview(hw)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#22D3EE]/40 px-3.5 py-2 text-xs font-medium text-[#22D3EE] hover:bg-[#22D3EE]/10 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{loadingPdfId === hw.id ? 'Loading...' : 'Preview PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={loadingPdfId === hw.id}
                  onClick={() => void handleDownloadPdf(hw)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3D91] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#134db3] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {previewHw && previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6">
          <div className="w-full max-w-4xl h-[86vh] rounded-2xl border border-white/15 bg-[#0D1525] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-5 w-5 text-[#22D3EE] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{previewHw.title}</p>
                  <p className="text-xs text-slate-400 truncate font-mono-tabular">
                    {previewHw.pdfFileName} · {formatFileSize(previewHw.pdfFileSize)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(previewHw)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3D91] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#134db3]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={handleClosePreview}
                  aria-label="Close PDF preview"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#070B14]">
              <iframe
                src={previewUrl}
                title={previewHw.title}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
