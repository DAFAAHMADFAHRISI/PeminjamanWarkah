import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentLoadingTask } from 'pdfjs-dist';

export function ReceiptPdfViewer({ url }: { url: string }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const container = pagesRef.current;
    let cancelled = false;
    let task: PDFDocumentLoadingTask | undefined;

    async function render() {
      setStatus('loading');
      container?.replaceChildren();
      try {
        const [pdfjs, worker] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        ]);
        if (cancelled || !container) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        task = pdfjs.getDocument({ url, isEvalSupported: false });
        const pdf = await task.promise;

        for (let number = 1; number <= pdf.numPages && !cancelled; number++) {
          const page = await pdf.getPage(number);
          if (cancelled) return;
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvas.className = 'block h-auto w-full rounded-sm bg-white shadow-sm';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Tanda terima PDF, halaman ${number} dari ${pdf.numPages}`);
          await page.render({ canvas, viewport }).promise;
          if (cancelled) return;
          container.append(canvas);
          setStatus('ready');
          page.cleanup();
        }
      } catch {
        if (!cancelled) setStatus('error');
      }
    }

    void render();
    return () => {
      cancelled = true;
      if (task) void task.destroy().catch(() => {});
    };
  }, [url]);

  return (
    <section aria-label="Pratinjau tanda terima PDF" className="rounded-xl border border-slate-200 bg-slate-200/60 p-1.5 sm:p-4">
      <div ref={pagesRef} className="space-y-3" />
      {status === 'loading' && <p role="status" className="px-3 py-8 text-center text-sm text-slate-600">Menampilkan PDF…</p>}
      {status === 'error' && <p role="status" className="px-3 py-5 text-center text-sm text-slate-700">Pratinjau tidak bisa ditampilkan di browser ini. Pilih Buka PDF atau Unduh PDF.</p>}
    </section>
  );
}
