import { Eye, FileText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDate } from '@/utils/format';

interface LoanPreview {
  title: string;
  number: string;
  location?: string;
  purpose: string;
  plannedReturnDate: string;
  additionalNotes?: string | null;
}

export function LoanDetailsDialog({ details, onClose }: { details: LoanPreview | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(details)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-5">
          <DialogTitle>Detail Peminjaman Surat</DialogTitle>
          <DialogDescription>Data peminjaman yang tersimpan untuk surat ini.</DialogDescription>
          <Badge variant="secondary" className="w-fit gap-1.5"><Eye className="h-3 w-3" />Hanya lihat</Badge>
        </DialogHeader>
        {details && (
          <>
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <FileText className="h-5 w-5 shrink-0 text-brand-navy" />
              <div className="min-w-0">
                <p className="break-words font-semibold text-brand-navy">{details.title} · {details.number}</p>
                {details.location && <p className="mt-1 text-xs text-slate-500">{details.location}</p>}
              </div>
            </div>
            <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
              {[
                ['Tujuan peminjaman', details.purpose],
                ['Rencana pengembalian', formatDate(details.plannedReturnDate, 'dd MMMM yyyy')],
                ['Catatan tambahan', details.additionalNotes || 'Tidak ada catatan'],
              ].map(([label, value]) => (
                <div key={label} className="px-4 py-3">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words font-medium text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <div className="flex justify-end">
          <DialogClose asChild><Button type="button" variant="outline">Tutup</Button></DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
