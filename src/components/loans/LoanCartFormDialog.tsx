import { zodResolver } from '@hookform/resolvers/zod';
import { FileText, Send, ShoppingCart } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import type { LandDocument } from '@/types/database';
import { createLoanCartEntry, loanDate, loanDetailsSchema, type LoanCartEntry, type LoanDetails } from '@/utils/loanCart';

interface Props {
  document: LandDocument;
  mode?: 'cart' | 'direct';
  isSubmitting?: boolean;
  onSave: (entry: LoanCartEntry) => void;
  onClose: () => void;
}

export function LoanCartFormDialog({
  document,
  mode = 'cart',
  isSubmitting = false,
  onSave,
  onClose,
}: Props) {
  const { register, handleSubmit, setError, formState: { errors } } = useForm<LoanDetails>({
    resolver: zodResolver(loanDetailsSchema),
    defaultValues: { purpose: '', plannedReturnDate: loanDate(7), additionalNotes: '' },
  });

  const save = (details: LoanDetails) => {
    if (details.plannedReturnDate < loanDate()) {
      setError('plannedReturnDate', { message: 'Tanggal pengembalian tidak boleh di masa lalu' });
      return;
    }
    onSave(createLoanCartEntry(document, details));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-5">
          <DialogTitle>{mode === 'direct' ? 'Ajukan Peminjaman Surat' : 'Formulir Peminjaman Surat'}</DialogTitle>
          <DialogDescription>
            {mode === 'direct'
              ? 'Isi detail peminjaman untuk langsung mengirim pengajuan.'
              : 'Isi detail surat ini sebelum menyimpannya ke keranjang.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <FileText className="h-5 w-5 shrink-0 text-brand-navy" />
          <div>
            <p className="font-semibold text-brand-navy">{document.category?.name ?? 'Dokumen'} · {document.document_number}</p>
            <p className="mt-1 text-xs text-slate-500">{document.desa_kelurahan}, {document.kecamatan}</p>
          </div>
        </div>
        <form className="space-y-4" onSubmit={handleSubmit(save)} noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="loan-purpose">Tujuan Peminjaman <span className="text-red-600">*</span></Label>
            <Input id="loan-purpose" placeholder="Contoh: Verifikasi data pertanahan" maxLength={200} required {...register('purpose')} />
            {errors.purpose && <p role="alert" className="text-xs text-red-600">{errors.purpose.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="loan-date">Rencana Pengembalian <span className="text-red-600">*</span></Label>
            <Input id="loan-date" type="date" min={loanDate()} required {...register('plannedReturnDate')} />
            {errors.plannedReturnDate && <p role="alert" className="text-xs text-red-600">{errors.plannedReturnDate.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="loan-notes">Catatan Tambahan (Opsional)</Label>
            <Textarea id="loan-notes" maxLength={500} placeholder="Catatan untuk petugas arsip..." {...register('additionalNotes')} />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild><Button type="button" variant="outline" disabled={isSubmitting}>Batal</Button></DialogClose>
            <Button type="submit" variant="gold" disabled={isSubmitting}>
              {mode === 'direct' ? (
                <>
                  <Send className="h-4 w-4" />
                  {isSubmitting ? 'Mengirim...' : 'Ajukan Peminjaman'}
                </>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" />
                  Simpan ke Keranjang
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
