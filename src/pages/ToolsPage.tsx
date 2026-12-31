import { useEffect, useState, type ChangeEvent } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  LifeBuoy,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wand2,
} from 'lucide-react';
import { downloadBytes } from '../utils/pdfExport';
import { formatBytes, validateFileUpload } from '../utils/validation';
import type { AppRoute } from '../types/commonly';

interface ToolsPageProps {
  initialTab?: string;
  prefill?: Record<string, string>;
  onNavigate?: (route: AppRoute) => void;
}

type ToolTab = 'image-to-pdf' | 'pdf-merge' | 'pdf-compress' | 'image-resize';

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
}

interface PdfMergeItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
}

export function ToolsPage({ initialTab, prefill, onNavigate }: ToolsPageProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>(() => {
    if (
      initialTab === 'image-to-pdf' ||
      initialTab === 'pdf-merge' ||
      initialTab === 'pdf-compress' ||
      initialTab === 'image-resize'
    ) {
      return initialTab;
    }
    return 'image-to-pdf';
  });

  useEffect(() => {
    if (
      initialTab === 'image-to-pdf' ||
      initialTab === 'pdf-merge' ||
      initialTab === 'pdf-compress' ||
      initialTab === 'image-resize'
    ) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Image to PDF state
  const [images, setImages] = useState<ImageItem[]>([]);
  const [imgPageSize, setImgPageSize] = useState<'a4' | 'fit'>(() =>
    prefill?.pageSize === 'Fit to image size' ? 'fit' : 'a4'
  );
  const [imgMargin, setImgMargin] = useState<'standard' | 'none'>('standard');
  const [imgPdfResult, setImgPdfResult] = useState<Uint8Array | null>(null);
  const [imgWorking, setImgWorking] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);

  // PDF Merge state
  const [mergeFiles, setMergeFiles] = useState<PdfMergeItem[]>([]);
  const [mergeResult, setMergeResult] = useState<Uint8Array | null>(null);
  const [mergeWorking, setMergeWorking] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);

  // PDF Compress state
  const [compressFile, setCompressFile] = useState<{
    name: string;
    originalSize: number;
    compressedBytes: Uint8Array;
    compressedSize: number;
    pageCount: number;
  } | null>(null);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [compressWorking, setCompressWorking] = useState(false);
  const [compressError, setCompressError] = useState<string | null>(null);

  // Image Resize state
  const [resizeSource, setResizeSource] = useState<{
    file: File;
    url: string;
    origW: number;
    origH: number;
  } | null>(null);
  const [targetW, setTargetW] = useState<number>(800);
  const [targetH, setTargetH] = useState<number>(600);
  const [lockAspect, setLockAspect] = useState(true);
  const [resizeFormat, setResizeFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [jpegQuality, setJpegQuality] = useState<number>(85);
  const [resizedOutput, setResizedOutput] = useState<{
    url: string;
    bytes: Uint8Array;
    size: number;
    w: number;
    h: number;
    ext: string;
    mime: string;
  } | null>(null);
  const [resizeError, setResizeError] = useState<string | null>(null);
  const [resizeWorking, setResizeWorking] = useState(false);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      if (resizeSource) URL.revokeObjectURL(resizeSource.url);
      if (resizedOutput) URL.revokeObjectURL(resizedOutput.url);
    };
  }, [images, resizeSource, resizedOutput]);

  // --- Handlers: Image to PDF ---
  const handleAddImages = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setImgError(null);
    setImgPdfResult(null);

    const added: ImageItem[] = [];
    for (const file of fileList) {
      const err = validateFileUpload(file, ['jpg', 'jpeg', 'png']);
      if (err) {
        setImgError(err);
        continue;
      }
      const url = URL.createObjectURL(file);
      try {
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const imageEl = new Image();
          imageEl.onload = () => resolve({ w: imageEl.naturalWidth, h: imageEl.naturalHeight });
          imageEl.onerror = () => reject(new Error('Invalid image'));
          imageEl.src = url;
        });
        added.push({
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          previewUrl: url,
          width: dims.w,
          height: dims.h,
        });
      } catch {
        URL.revokeObjectURL(url);
        setImgError(`"${file.name}" could not be decoded as an image.`);
      }
    }

    if (added.length > 0) {
      setImages((prev) => [...prev, ...added]);
    }
  };

  const moveImage = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
    setImgPdfResult(null);
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const item = prev[index];
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
    setImgPdfResult(null);
  };

  const buildImagePdf = async () => {
    if (images.length === 0) return;
    setImgWorking(true);
    setImgError(null);

    try {
      const pdfDoc = await PDFDocument.create();
      const marginPt = imgMargin === 'standard' ? 28 : 0;

      for (const item of images) {
        const buffer = await item.file.arrayBuffer();
        const isPng = item.file.type === 'image/png' || item.file.name.toLowerCase().endsWith('.png');
        const embedded = isPng ? await pdfDoc.embedPng(buffer) : await pdfDoc.embedJpg(buffer);

        if (imgPageSize === 'fit') {
          const pw = embedded.width + marginPt * 2;
          const ph = embedded.height + marginPt * 2;
          const page = pdfDoc.addPage([pw, ph]);
          page.drawImage(embedded, {
            x: marginPt,
            y: marginPt,
            width: embedded.width,
            height: embedded.height,
          });
        } else {
          // A4 portrait or landscape depending on image aspect
          const isLandscape = embedded.width > embedded.height;
          const pageW = isLandscape ? 841.89 : 595.28;
          const pageH = isLandscape ? 595.28 : 841.89;
          const page = pdfDoc.addPage([pageW, pageH]);

          const availW = pageW - marginPt * 2;
          const availH = pageH - marginPt * 2;
          const scale = Math.min(availW / embedded.width, availH / embedded.height);
          const drawW = embedded.width * scale;
          const drawH = embedded.height * scale;

          page.drawImage(embedded, {
            x: (pageW - drawW) / 2,
            y: (pageH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        }
      }

      const bytes = await pdfDoc.save();
      setImgPdfResult(bytes);
    } catch {
      setImgError('Failed to build PDF from one of the images. Ensure all files are valid JPG or PNG.');
    } finally {
      setImgWorking(false);
    }
  };

  // --- Handlers: PDF Merge ---
  const handleAddMergePdfs = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setMergeError(null);
    setMergeResult(null);

    const added: PdfMergeItem[] = [];
    for (const file of fileList) {
      const err = validateFileUpload(file, ['pdf']);
      if (err) {
        setMergeError(err);
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFDocument.load(bytes);
        added.push({
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          bytes,
          pageCount: doc.getPageCount(),
        });
      } catch {
        setMergeError(`"${file.name}" could not be read (it may be encrypted or corrupted).`);
      }
    }

    if (added.length > 0) {
      setMergeFiles((prev) => [...prev, ...added]);
    }
  };

  const moveMergePdf = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= mergeFiles.length) return;
    setMergeFiles((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
    setMergeResult(null);
  };

  const removeMergePdf = (index: number) => {
    setMergeFiles((prev) => prev.filter((_, i) => i !== index));
    setMergeResult(null);
  };

  const runMergePdfs = async () => {
    if (mergeFiles.length < 2) {
      setMergeError('Please add at least 2 PDF files to merge.');
      return;
    }
    setMergeWorking(true);
    setMergeError(null);

    try {
      const merged = await PDFDocument.create();
      for (const item of mergeFiles) {
        const src = await PDFDocument.load(item.bytes);
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const bytes = await merged.save();
      setMergeResult(bytes);
    } catch {
      setMergeError('Could not merge one of the PDFs. Make sure none are password-protected.');
    } finally {
      setMergeWorking(false);
    }
  };

  // --- Handlers: PDF Compress ---
  const handleCompressPdf = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const err = validateFileUpload(file, ['pdf']);
    if (err) {
      setCompressError(err);
      return;
    }

    setCompressError(null);
    setCompressWorking(true);
    setCompressFile(null);

    try {
      const origBytes = new Uint8Array(await file.arrayBuffer());
      const src = await PDFDocument.load(origBytes);
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, src.getPageIndices());
      copied.forEach((p) => outDoc.addPage(p));

      if (!stripMetadata) {
        if (src.getTitle()) outDoc.setTitle(src.getTitle()!);
        if (src.getAuthor()) outDoc.setAuthor(src.getAuthor()!);
      }

      const compressedBytes = await outDoc.save({ useObjectStreams: true });
      setCompressFile({
        name: file.name,
        originalSize: file.size,
        compressedBytes,
        compressedSize: compressedBytes.byteLength,
        pageCount: src.getPageCount(),
      });
    } catch {
      setCompressError('Could not process this PDF. Encrypted or malformed PDFs cannot be compressed in browser.');
    } finally {
      setCompressWorking(false);
    }
  };

  // --- Handlers: Image Resize ---
  const handleSelectResizeImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const err = validateFileUpload(file, ['jpg', 'jpeg', 'png']);
    if (err) {
      setResizeError(err);
      return;
    }

    setResizeError(null);
    if (resizeSource) URL.revokeObjectURL(resizeSource.url);
    if (resizedOutput) {
      URL.revokeObjectURL(resizedOutput.url);
      setResizedOutput(null);
    }

    const url = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = url;
      });
      setResizeSource({ file, url, origW: dims.w, origH: dims.h });
      setTargetW(dims.w);
      setTargetH(dims.h);
      setResizeFormat(
        file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')
          ? 'image/png'
          : 'image/jpeg'
      );
    } catch {
      URL.revokeObjectURL(url);
      setResizeError('Could not decode this image file.');
    }
  };

  const handleWidthChange = (nextW: number) => {
    const clamped = Math.max(1, Math.min(8000, Math.round(nextW || 1)));
    setTargetW(clamped);
    if (lockAspect && resizeSource) {
      setTargetH(Math.max(1, Math.round((clamped * resizeSource.origH) / resizeSource.origW)));
    }
  };

  const handleHeightChange = (nextH: number) => {
    const clamped = Math.max(1, Math.min(8000, Math.round(nextH || 1)));
    setTargetH(clamped);
    if (lockAspect && resizeSource) {
      setTargetW(Math.max(1, Math.round((clamped * resizeSource.origW) / resizeSource.origH)));
    }
  };

  const runImageResize = async () => {
    if (!resizeSource) return;
    setResizeWorking(true);
    setResizeError(null);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Load failed'));
        el.src = resizeSource.url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      if (resizeFormat === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, resizeFormat, resizeFormat === 'image/jpeg' ? jpegQuality / 100 : undefined)
      );
      if (!blob) throw new Error('Export failed');

      const bytes = new Uint8Array(await blob.arrayBuffer());
      const outUrl = URL.createObjectURL(blob);
      if (resizedOutput) URL.revokeObjectURL(resizedOutput.url);

      setResizedOutput({
        url: outUrl,
        bytes,
        size: blob.size,
        w: targetW,
        h: targetH,
        ext: resizeFormat === 'image/png' ? 'png' : 'jpg',
        mime: resizeFormat,
      });
    } catch {
      setResizeError('Could not resize this image. Try smaller target dimensions.');
    } finally {
      setResizeWorking(false);
    }
  };

  const tabs: Array<{ id: ToolTab; label: string }> = [
    { id: 'image-to-pdf', label: 'Image to PDF' },
    { id: 'pdf-merge', label: 'PDF Merge' },
    { id: 'pdf-compress', label: 'PDF Compress' },
    { id: 'image-resize', label: 'Image Resize' },
  ];

  return (
    <div className="animate-fade-up mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="max-w-3xl space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          FREE TOOLS &amp; UTILITIES
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Everyday tools, all in one place
        </h1>
        <p className="text-base text-neutral-600 dark:text-neutral-300">
          Jump to company ops, forms, documents, calculators, or use the local browser file tools below.
        </p>
      </div>

      {onNavigate && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { route: '/scam-check' as AppRoute, label: 'ScamCheck', desc: 'Check suspicious SMS & WhatsApp', icon: ShieldAlert },
            { route: '/workspace' as AppRoute, label: 'Business Ops', desc: 'PRDs, invoices, postmortems', icon: Briefcase },
            { route: '/forms' as AppRoute, label: 'Forms', desc: 'PDF field explainer & autofill', icon: Wand2 },
            { route: '/documents' as AppRoute, label: 'Documents', desc: 'Letters, cover notes, resumes', icon: FileText },
            { route: '/calculators' as AppRoute, label: 'Calculators', desc: 'Planning & quick math', icon: Calculator },
            { route: '/everyday-help' as AppRoute, label: 'Everyday Help', desc: 'Bills & complaint letters', icon: LifeBuoy },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="group flex flex-col items-start justify-between rounded-2xl border border-neutral-200 bg-white p-4 text-left transition-colors hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#111111] dark:hover:border-white"
              >
                <div className="flex w-full items-center justify-between">
                  <Icon className="h-4 w-4 text-neutral-950 dark:text-white" aria-hidden="true" />
                  <ArrowRight className="h-3.5 w-3.5 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-950 dark:group-hover:text-white" aria-hidden="true" />
                </div>
                <div className="mt-3">
                  <p className="text-sm font-bold text-neutral-950 dark:text-white">{item.label}</p>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-10 border-t border-neutral-200 pt-8 dark:border-neutral-800">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          BROWSER FILE TOOLS
        </p>
        <h2 className="mt-1 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
          Fast file tools that never leave your device
        </h2>
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-200">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
        <p>
          <strong>Zero server uploads:</strong> All files are processed locally inside your browser memory. Max file size: 10 MB per file (JPG, PNG, or PDF).
        </p>
      </div>

      {/* Tool Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800" role="tablist">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: IMAGE TO PDF */}
      {activeTab === 'image-to-pdf' && (
        <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">Image to PDF</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Add JPG or PNG images, reorder them, and export a single PDF.
              </p>
            </div>
            {images.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
                  setImages([]);
                  setImgPdfResult(null);
                  setImgError(null);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear all</span>
              </button>
            )}
          </div>

          <label
            htmlFor="img-to-pdf-input"
            className="flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-400 bg-neutral-50 p-6 text-center hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0E0E0E] dark:hover:border-white"
          >
            <FileUp className="h-6 w-6 text-neutral-950 dark:text-white" aria-hidden="true" />
            <span className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
              Select JPG or PNG images (max 10 MB each)
            </span>
            <span className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              You can select multiple files at once or add more later
            </span>
            <input
              id="img-to-pdf-input"
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              multiple
              onChange={handleAddImages}
              className="sr-only"
            />
          </label>

          {imgError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{imgError}</span>
            </div>
          )}

          {images.length > 0 && (
            <div className="space-y-6">
              <ul className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
                {images.map((item, idx) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-12 w-12 rounded-lg border border-neutral-200 object-cover dark:border-neutral-700"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-neutral-950 dark:text-white">
                          {idx + 1}. {item.file.name}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                          {item.width} × {item.height}px · {formatBytes(item.file.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Move ${item.file.name} up`}
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 disabled:opacity-35 dark:border-neutral-700"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${item.file.name} down`}
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 disabled:opacity-35 dark:border-neutral-700"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeImage(idx)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="img-page-size" className="block text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Page size
                  </label>
                  <select
                    id="img-page-size"
                    value={imgPageSize}
                    onChange={(e) => {
                      setImgPageSize(e.target.value as 'a4' | 'fit');
                      setImgPdfResult(null);
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  >
                    <option value="a4">A4 (auto-orient per image)</option>
                    <option value="fit">Fit to image dimensions</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="img-margin" className="block text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Page margin
                  </label>
                  <select
                    id="img-margin"
                    value={imgMargin}
                    onChange={(e) => {
                      setImgMargin(e.target.value as 'standard' | 'none');
                      setImgPdfResult(null);
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  >
                    <option value="standard">Clean margin (28pt)</option>
                    <option value="none">No margin (full bleed)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={imgWorking}
                  onClick={buildImagePdf}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                >
                  <span>{imgWorking ? 'Building PDF...' : `Create PDF (${images.length} pages)`}</span>
                </button>

                {imgPdfResult && (
                  <button
                    type="button"
                    onClick={() => downloadBytes(imgPdfResult, 'images_to_pdf.pdf')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-950 px-5 py-2.5 text-sm font-medium text-neutral-950 hover:bg-neutral-50 dark:border-white dark:text-white dark:hover:bg-neutral-900"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download PDF ({formatBytes(imgPdfResult.byteLength)})</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PDF MERGE */}
      {activeTab === 'pdf-merge' && (
        <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">PDF Merge</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Select two or more PDF files, set the order, and combine them into one document.
              </p>
            </div>
            {mergeFiles.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMergeFiles([]);
                  setMergeResult(null);
                  setMergeError(null);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear all</span>
              </button>
            )}
          </div>

          <label
            htmlFor="pdf-merge-input"
            className="flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-400 bg-neutral-50 p-6 text-center hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0E0E0E] dark:hover:border-white"
          >
            <FileUp className="h-6 w-6 text-neutral-950 dark:text-white" aria-hidden="true" />
            <span className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
              Add PDF files to merge (max 10 MB each)
            </span>
            <input
              id="pdf-merge-input"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              onChange={handleAddMergePdfs}
              className="sr-only"
            />
          </label>

          {mergeError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{mergeError}</span>
            </div>
          )}

          {mergeFiles.length > 0 && (
            <div className="space-y-5">
              <ul className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
                {mergeFiles.map((item, idx) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-neutral-950 dark:text-white">
                        {idx + 1}. {item.file.name}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                        {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(item.file.size)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Move ${item.file.name} up`}
                        disabled={idx === 0}
                        onClick={() => moveMergePdf(idx, -1)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 disabled:opacity-35 dark:border-neutral-700"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${item.file.name} down`}
                        disabled={idx === mergeFiles.length - 1}
                        onClick={() => moveMergePdf(idx, 1)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 disabled:opacity-35 dark:border-neutral-700"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeMergePdf(idx)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={mergeWorking || mergeFiles.length < 2}
                  onClick={runMergePdfs}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-950"
                >
                  <span>
                    {mergeWorking
                      ? 'Merging...'
                      : `Merge ${mergeFiles.length} PDFs (${mergeFiles.reduce((s, f) => s + f.pageCount, 0)} pages)`}
                  </span>
                </button>

                {mergeResult && (
                  <button
                    type="button"
                    onClick={() => downloadBytes(mergeResult, 'merged_document.pdf')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-950 px-5 py-2.5 text-sm font-medium text-neutral-950 hover:bg-neutral-50 dark:border-white dark:text-white dark:hover:bg-neutral-900"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download merged PDF ({formatBytes(mergeResult.byteLength)})</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PDF COMPRESS */}
      {activeTab === 'pdf-compress' && (
        <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div>
            <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">PDF Compress</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Re-packs PDF object streams and strips redundant document metadata locally in your browser without degrading text clarity.
            </p>
          </div>

          <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm text-neutral-800 dark:text-neutral-200">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
              className="h-4 w-4 accent-neutral-950 dark:accent-white"
            />
            <span>Strip optional author/title metadata tags</span>
          </label>

          <label
            htmlFor="pdf-compress-input"
            className="flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-400 bg-neutral-50 p-6 text-center hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0E0E0E] dark:hover:border-white"
          >
            <FileUp className="h-6 w-6 text-neutral-950 dark:text-white" aria-hidden="true" />
            <span className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
              {compressWorking ? 'Optimizing PDF...' : 'Select a PDF to optimize (max 10 MB)'}
            </span>
            <input
              id="pdf-compress-input"
              type="file"
              accept="application/pdf,.pdf"
              disabled={compressWorking}
              onChange={handleCompressPdf}
              className="sr-only"
            />
          </label>

          {compressError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{compressError}</span>
            </div>
          )}

          {compressFile && (
            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-5 space-y-4 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                    {compressFile.name} ({compressFile.pageCount} pages)
                  </p>
                  <p className="font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
                    Original: {formatBytes(compressFile.originalSize)} → Output:{' '}
                    {formatBytes(compressFile.compressedSize)}
                    {compressFile.compressedSize < compressFile.originalSize
                      ? ` (${(((compressFile.originalSize - compressFile.compressedSize) / compressFile.originalSize) * 100).toFixed(1)}% smaller)`
                      : ' (already compact — lossless re-pack did not shrink this file further)'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    downloadBytes(
                      compressFile.compressedBytes,
                      compressFile.name.replace(/\.pdf$/i, '_optimized.pdf')
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompressFile(null)}
                  className="min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: IMAGE RESIZE */}
      {activeTab === 'image-resize' && (
        <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div>
            <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">Image Resize</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Change pixel dimensions and export quality for portal upload size limits, processed locally on your device.
            </p>
          </div>

          <label
            htmlFor="img-resize-input"
            className="flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-400 bg-neutral-50 p-6 text-center hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0E0E0E] dark:hover:border-white"
          >
            <FileUp className="h-6 w-6 text-neutral-950 dark:text-white" aria-hidden="true" />
            <span className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
              Select a JPG or PNG image (max 10 MB)
            </span>
            <input
              id="img-resize-input"
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              onChange={handleSelectResizeImage}
              className="sr-only"
            />
          </label>

          {resizeError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{resizeError}</span>
            </div>
          )}

          {resizeSource && (
            <div className="space-y-6">
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm dark:border-neutral-800 dark:bg-[#0A0A0A]">
                <p className="font-medium text-neutral-950 dark:text-white">{resizeSource.file.name}</p>
                <p className="mt-1 font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
                  Original: {resizeSource.origW} × {resizeSource.origH}px · {formatBytes(resizeSource.file.size)}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <label htmlFor="resize-w" className="block text-sm font-medium">
                    Width (px)
                  </label>
                  <input
                    id="resize-w"
                    type="number"
                    min={1}
                    max={8000}
                    value={targetW}
                    onChange={(e) => handleWidthChange(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="resize-h" className="block text-sm font-medium">
                    Height (px)
                  </label>
                  <input
                    id="resize-h"
                    type="number"
                    min={1}
                    max={8000}
                    value={targetH}
                    onChange={(e) => handleHeightChange(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="resize-format" className="block text-sm font-medium">
                    Output format
                  </label>
                  <select
                    id="resize-format"
                    value={resizeFormat}
                    onChange={(e) => setResizeFormat(e.target.value as 'image/jpeg' | 'image/png')}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  >
                    <option value="image/jpeg">JPEG (.jpg)</option>
                    <option value="image/png">PNG (.png)</option>
                  </select>
                </div>

                {resizeFormat === 'image/jpeg' && (
                  <div className="space-y-1.5">
                    <label htmlFor="resize-quality" className="block text-sm font-medium">
                      Quality ({jpegQuality}%)
                    </label>
                    <input
                      id="resize-quality"
                      type="range"
                      min={30}
                      max={100}
                      value={jpegQuality}
                      onChange={(e) => setJpegQuality(Number(e.target.value))}
                      className="mt-2 w-full accent-neutral-950 dark:accent-white"
                    />
                  </div>
                )}
              </div>

              <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={lockAspect}
                  onChange={(e) => setLockAspect(e.target.checked)}
                  className="h-4 w-4 accent-neutral-950 dark:accent-white"
                />
                <span>Keep original proportions</span>
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={resizeWorking}
                  onClick={runImageResize}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                >
                  <span>{resizeWorking ? 'Resizing...' : 'Resize image'}</span>
                </button>

                {resizedOutput && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadBytes(
                        resizedOutput.bytes,
                        `${resizeSource.file.name.replace(/\.[^.]+$/, '')}_${resizedOutput.w}x${resizedOutput.h}.${resizedOutput.ext}`,
                        resizedOutput.mime
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-950 px-5 py-2.5 text-sm font-medium text-neutral-950 dark:border-white dark:text-white"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Download ({resizedOutput.w}×{resizedOutput.h} · {formatBytes(resizedOutput.size)})
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
