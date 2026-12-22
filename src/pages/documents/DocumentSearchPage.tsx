import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Eye, FilePlus2, Plus, Search, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { DocumentFormDialog } from '@/components/documents/DocumentFormDialog';
import { LoanCartFormDialog } from '@/components/loans/LoanCartFormDialog';
import { useAuth } from '@/hooks/useAuth';
import { useLoanCart } from '@/hooks/useLoanCart';
import { documentService } from '@/services/documentService';
import { loanService } from '@/services/loanService';
import { wilayahService } from '@/services/wilayahService';
import type { DocumentStatus, LandDocument } from '@/types/database';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDateTime } from '@/utils/format';

const STATUS_OPTIONS: DocumentStatus[] = [
  'Tersedia',
  'Dipinjam',
  'Dalam Pemeriksaan',
  'Tidak Tersedia',
  'Arsip Nonaktif',
];

export function DocumentSearchPage({ availableOnly = false }: { availableOnly?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const { items, add } = useLoanCart();
  const isEmployee = role === 'pegawai';
  const canAddDocument = !availableOnly && (role === 'admin' || role === 'petugas');
  const [createOpen, setCreateOpen] = useState(false);
  const loanDocId = searchParams.get('docId');
  const cartIds = new Set(items.map((item) => item.documentId));
  const [loanDocument, setLoanDocument] = useState<LandDocument | null>(null);
  const [loanMode, setLoanMode] = useState<'cart' | 'direct'>('cart');

  const directLoanMutation = useMutation({
    mutationFn: (entry: Parameters<typeof loanService.submitLoanCart>[0][number]) =>
      loanService.submitLoanCart([entry]),
    onSuccess: () => {
      for (const key of ['loan-requests', 'my-loan-requests', 'documents-search', 'user-quota']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      setLoanDocument(null);
      toast.success('Pengajuan peminjaman berhasil dikirim.');
    },
    onError: (err: Error) => {
      toast.error('Gagal mengirim pengajuan', { description: err.message });
    },
  });
  const { data: linkedDocument, isError: linkedDocumentError } = useQuery({
    queryKey: ['document', loanDocId],
    queryFn: () => documentService.getDocumentById(loanDocId!),
    enabled: Boolean(loanDocId),
  });

  function clearLoanLink() {
    const next = new URLSearchParams(searchParams);
    next.delete('docId');
    setSearchParams(next, { replace: true });
  }

  useEffect(() => {
    if (!loanDocId || (!linkedDocument && !linkedDocumentError)) return;
    if (linkedDocument?.status !== 'Tersedia') {
      toast.error('Dokumen tidak tersedia untuk ditambahkan.');
    } else if (items.some((item) => item.documentId === linkedDocument.id)) {
      toast.info('Surat ini sudah ada di keranjang.');
    } else {
      setLoanDocument(linkedDocument);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('docId');
    setSearchParams(next, { replace: true });
  }, [loanDocId, linkedDocument, linkedDocumentError, items, searchParams, setSearchParams]);

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [categoryId, setCategoryId] = useState('');
  const [btType, setBtType] = useState('');
  const [status, setStatus] = useState<DocumentStatus | ''>('');
  const [documentYear, setDocumentYear] = useState('');
  const [storageLocation, setStorageLocation] = useState('');
  const [debouncedStorageLocation, setDebouncedStorageLocation] = useState('');
  const [kecamatanId, setKecamatanId] = useState('');
  const [desaId, setDesaId] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [selectedDoc, setSelectedDoc] = useState<LandDocument | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setSearch(q);
      setDebouncedSearch(q);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!search) {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!storageLocation) {
      setDebouncedStorageLocation('');
      return;
    }
    const timer = setTimeout(() => setDebouncedStorageLocation(storageLocation), 300);
    return () => clearTimeout(timer);
  }, [storageLocation]);

  const { data: categories = [] } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
  });

  const { data: kecamatanList = [] } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
  });

  const { data: desaOptions = [] } = useQuery({
    queryKey: ['wilayah-desa-options', kecamatanId],
    queryFn: () => wilayahService.getDesaList(kecamatanId),
    enabled: Boolean(kecamatanId),
  });

  const isBtCategory = categories.find((c) => c.id === categoryId)?.code === 'BT';
  const effectiveStatus = status;
  const { data: result, isLoading, isError } = useQuery({
    queryKey: ['documents-search', debouncedSearch, categoryId, btType, effectiveStatus, documentYear, debouncedStorageLocation, kecamatanId, desaId, page],
    queryFn: () =>
      documentService.searchDocuments({
        search: debouncedSearch,
        categoryId,
        btType: isBtCategory ? btType || undefined : undefined,
        status: effectiveStatus,
        excludeArchived: !effectiveStatus,
        documentYear: documentYear || undefined,
        storageLocation: !availableOnly ? debouncedStorageLocation || undefined : undefined,
        kecamatanId: kecamatanId || undefined,
        desaId: desaId || undefined,
        page,
        pageSize,
      }),
  });

  const { data: history = [] } = useQuery({
    queryKey: ['doc-history', selectedDoc?.id],
    queryFn: () => documentService.getDocumentLoanHistory(selectedDoc!.id),
    enabled: Boolean(selectedDoc?.id),
  });

  const docs = result?.data ?? [];
  const totalCount = result?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{availableOnly ? 'Ajukan Peminjaman Dokumen' : 'Pencarian & Katalog Arsip'}</h1>
          <p className="text-sm text-slate-500">
            {isEmployee
              ? 'Klik Pinjam untuk langsung mengajukan peminjaman, atau klik ikon keranjang untuk mengumpulkan beberapa surat.'
              : 'Cari surat, klik Pinjam untuk mengisi formulir per surat, lalu simpan ke keranjang.'}
          </p>
        </div>
        {canAddDocument && (
          <DocumentFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            onSaved={() => setPage(1)}
            trigger={(
              <Button type="button" variant="gold">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Dokumen
              </Button>
            )}
          />
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filter Pencarian</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="No. Dokumen (.00100/2009), No. Hak (00349 / 00295)..."
                className="pl-9"
              />
            </div>

            <Select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setBtType('');
                setPage(1);
              }}
            >
              <option value="">Semua Jenis Dokumen</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>

            <Select
              value={effectiveStatus}
              onChange={(e) => {
                setStatus(e.target.value as DocumentStatus | '');
                setPage(1);
              }}
            >
              <option value="">Semua Status</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>

            <Select
              value={kecamatanId}
              onChange={(e) => {
                setKecamatanId(e.target.value);
                setDesaId('');
                setPage(1);
              }}
            >
              <option value="">Semua Kecamatan</option>
              {kecamatanList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kecamatan}
                </option>
              ))}
            </Select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Select
                value={desaId}
                disabled={!kecamatanId}
                onChange={(e) => {
                  setDesaId(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-64"
              >
                <option value="">
                  {kecamatanId ? 'Semua Desa di Kecamatan Ini' : 'Pilih Kecamatan Dahulu'}
                </option>
                {desaOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nama_desa} ({d.kode_desa})
                  </option>
                ))}
              </Select>
              {isBtCategory && (
                <Select
                  value={btType}
                  onChange={(e) => {
                    setBtType(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-56"
                >
                  <option value="">Semua Tipe BT</option>
                  <option value="BT1">BT 1 — Hak Milik</option>
                  <option value="BT3">BT 3 — Hak Guna Bangunan</option>
                  <option value="BT4">BT 4 — Hak Pakai</option>
                  <option value="BT8">BT 8 — Hak Wakaf</option>
                </Select>
              )}
              <Input
                type="number"
                min={1900}
                max={2100}
                value={documentYear}
                onChange={(e) => {
                  setDocumentYear(e.target.value.slice(0, 4));
                  setPage(1);
                }}
                placeholder="Filter Tahun (mis. 2009)"
                className="w-full sm:w-48"
              />
              {!availableOnly && (
                <Input
                  value={storageLocation}
                  onChange={(e) => {
                    setStorageLocation(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter Rak (mis. Rak 2)"
                  className="w-full sm:w-48"
                />
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setCategoryId('');
                setBtType('');
                setStatus('');
                setDocumentYear('');
                setStorageLocation('');
                setDebouncedStorageLocation('');
                setKecamatanId('');
                setDesaId('');
                setPage(1);
              }}
            >
              Reset Filter
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Nomor Dokumen</th>
                  <th className="px-4 py-3">No. Hak / Bidang</th>
                  <th className="px-4 py-3">Desa / Kecamatan</th>
                  <th className="px-4 py-3">Lokasi Rak</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Memuat data dokumen...
                    </td>
                  </tr>
                ) : isError ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-red-600">Gagal memuat dokumen. Coba muat ulang halaman.</td></tr>
                ) : docs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada dokumen yang sesuai kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  docs.map((doc) => {
                    const displayStatus =
                      doc.status === 'Tersedia' && cartIds.has(doc.id) ? 'Diajukan' : doc.status;
                    return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Badge variant="default">{doc.category?.code ?? '-'}</Badge>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{doc.document_number}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {[doc.hak_number, doc.bidang_number].filter(Boolean).join(' / ') || '-'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {doc.desa_kelurahan}, {doc.kecamatan}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{doc.storage_location}</td>
                      <td className="px-4 py-3">
                        <Badge variant={getStatusBadgeVariant(displayStatus)}>{displayStatus}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => setSelectedDoc(doc)}>
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </Button>
                          {cartIds.has(doc.id) ? (
                            <Button variant="outline" size="sm" disabled>
                              <Check className="h-3.5 w-3.5" />
                              Di Keranjang
                            </Button>
                          ) : isEmployee ? (
                            doc.status === 'Tersedia' && (
                              <>
                                <Button
                                  variant="gold"
                                  size="sm"
                                  onClick={() => {
                                    if (loanDocId) clearLoanLink();
                                    setLoanMode('direct');
                                    setLoanDocument(doc);
                                  }}
                                >
                                  <FilePlus2 className="h-3.5 w-3.5" />
                                  Pinjam
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  title="Tambah ke Keranjang"
                                  aria-label={`Tambah ${doc.document_number} ke Keranjang`}
                                  onClick={() => {
                                    if (loanDocId) clearLoanLink();
                                    setLoanMode('cart');
                                    setLoanDocument(doc);
                                  }}
                                >
                                  <ShoppingCart className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )
                          ) : doc.status === 'Tersedia' && (
                            <Button
                              variant="gold"
                              size="sm"
                              onClick={() => {
                                if (loanDocId) clearLoanLink();
                                setLoanMode('cart');
                                setLoanDocument(doc);
                              }}
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                              Pinjam
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Menampilkan {docs.length} dari {totalCount} dokumen
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span>
                Hal {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loanDocument && (
        <LoanCartFormDialog
          key={`${loanDocument.id}-${loanMode}`}
          document={loanDocument}
          mode={loanMode}
          isSubmitting={directLoanMutation.isPending}
          onClose={() => setLoanDocument(null)}
          onSave={(entry) => {
            if (loanMode === 'direct') {
              directLoanMutation.mutate(entry);
              return;
            }
            add(entry);
            setLoanDocument(null);
            toast.success('Surat dan detail peminjaman disimpan ke keranjang.');
          }}
        />
      )}

      {/* Detail Modal */}
      <Dialog open={Boolean(selectedDoc)} onOpenChange={(open) => !open && setSelectedDoc(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Detail Dokumen Arsip</DialogTitle>
          </DialogHeader>
          {selectedDoc && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <p className="text-xs text-slate-500">Nomor Dokumen</p>
                  <p className="font-semibold text-brand-navy">{selectedDoc.document_number}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Jenis</p>
                  <p className="font-medium">{selectedDoc.category?.name}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Nomor Hak</p>
                  <p className="font-medium">{selectedDoc.hak_number || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Nomor Bidang</p>
                  <p className="font-medium">{selectedDoc.bidang_number || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Desa / Kecamatan</p>
                  <p className="font-medium">
                    {selectedDoc.desa_kelurahan}, {selectedDoc.kecamatan}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tahun & Lokasi Rak</p>
                  <p className="font-medium">
                    {selectedDoc.document_year || '-'} • {selectedDoc.storage_location}
                  </p>
                </div>
              </div>

              {selectedDoc.notes && (
                <div>
                  <p className="text-xs font-medium text-slate-500">Keterangan</p>
                  <p className="mt-1 rounded-md border border-slate-200 p-2.5 text-slate-700 whitespace-pre-line">
                    {selectedDoc.notes}
                  </p>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Riwayat Peminjaman Dokumen</p>
                {history.length === 0 ? (
                  <p className="text-xs text-slate-400">Belum pernah dipinjam.</p>
                ) : (
                  <div className="max-h-40 space-y-2 overflow-y-auto">
                    {history.map((h: Record<string, unknown>) => {
                      const trx = h.transaction as Record<string, unknown> | undefined;
                      const borrower = trx?.borrower as { full_name?: string } | undefined;
                      return (
                        <div key={String(h.id)} className="flex items-center justify-between rounded border border-slate-100 px-3 py-2 text-xs">
                          <div>
                            <span className="font-semibold">{String(trx?.transaction_number ?? '-')}</span>
                            <span className="ml-2 text-slate-500">{borrower?.full_name}</span>
                          </div>
                          <span className="text-slate-400">{formatDateTime(String(h.created_at))}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
