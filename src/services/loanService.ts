import { supabase } from '@/lib/supabase';
import type { LoanCartEntry } from '@/utils/loanCart';
import type {
  DocumentCondition,
  DocumentReturn,
  LoanRequest,
  LoanTransaction,
  VerifiedReceipt,
} from '@/types/database';

const transactionSelect = `
  *,
  borrower:profiles!loan_transactions_borrower_id_fkey(id, full_name, nip, unit_kerja, email),
  approver:profiles!loan_transactions_approved_by_fkey(id, full_name, nip),
  handover_officer:profiles!loan_transactions_handed_over_by_fkey(id, full_name, nip),
  loan_request:loan_requests(id, request_number, purpose, necessity),
  items:loan_transaction_items(*, document:documents(*, category:document_categories(*)))
`;

function normalizeTransaction(row: Omit<LoanTransaction, 'receipt'> & { receipt?: LoanTransaction['receipt'] | LoanTransaction['receipt'][] }): LoanTransaction {
  return { ...row, receipt: Array.isArray(row.receipt) ? (row.receipt[0] ?? null) : row.receipt };
}

export const loanService = {
  async getLoanRequests(onlyMineUserId?: string): Promise<LoanRequest[]> {
    let query = supabase
      .from('loan_requests')
      .select(`
        *,
        requester:profiles!loan_requests_requester_id_fkey(id, full_name, nip, unit_kerja, email),
        reviewer:profiles!loan_requests_reviewed_by_fkey(id, full_name),
        items:loan_request_items(
          *,
          document:documents(*, category:document_categories(*))
        )
      `)
      .order('created_at', { ascending: false });

    if (onlyMineUserId) {
      query = query.eq('requester_id', onlyMineUserId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as LoanRequest[];
  },

  async submitLoanCart(items: LoanCartEntry[]): Promise<string> {
    const { data, error } = await supabase.rpc('submit_loan_cart', {
      p_items: items.map((item) => ({
        document_id: item.documentId,
        purpose: item.purpose,
        planned_return_date: item.plannedReturnDate,
        notes: item.additionalNotes || null,
      })),
    });
    if (error) throw error;
    return data as string;
  },

  async cancelLoanRequest(requestId: string): Promise<void> {
    const { error } = await supabase.rpc('cancel_loan_request', {
      p_request_id: requestId,
    });
    if (error) throw error;
  },

  async approveLoanRequest(requestId: string): Promise<string> {
    const { data, error } = await supabase.rpc('approve_loan_request', {
      p_request_id: requestId,
    });
    if (error) throw error;
    return data as string;
  },

  async rejectLoanRequest(requestId: string, reason: string): Promise<void> {
    const { error } = await supabase.rpc('reject_loan_request', {
      p_request_id: requestId,
      p_reason: reason,
    });
    if (error) throw error;
  },

  async getLoanTransactions(onlyMineUserId?: string): Promise<LoanTransaction[]> {
    let query = supabase
      .from('loan_transactions')
      .select(`${transactionSelect}, receipt:receipts(*)`)
      .order('created_at', { ascending: false });

    if (onlyMineUserId) {
      query = query.eq('borrower_id', onlyMineUserId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(normalizeTransaction);
  },

  async handoverTransaction(transactionId: string, notes?: string): Promise<string> {
    const { data, error } = await supabase.rpc('handover_loan_transaction', {
      p_transaction_id: transactionId,
      p_notes: notes || null,
    });
    if (error) throw error;
    return data as string;
  },

  async uploadReturnEvidence(transactionId: string, documentId: string, file: File): Promise<string> {
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${transactionId}/${documentId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('return-evidence')
      .upload(path, file, { upsert: false });
    if (error) throw error;
    return path;
  },

  async processReturn(
    transactionId: string,
    returns: Array<{
      document_id: string;
      condition: DocumentCondition;
      condition_notes?: string;
      evidence_path?: string;
    }>
  ): Promise<void> {
    const { error } = await supabase.rpc('process_document_return', {
      p_transaction_id: transactionId,
      p_returns: returns,
    });
    if (error) throw error;
  },

  async getDocumentReturns(): Promise<DocumentReturn[]> {
    const { data, error } = await supabase
      .from('document_returns')
      .select(`
        *,
        document:documents(*, category:document_categories(*)),
        receiver:profiles!document_returns_received_by_fkey(id, full_name),
        transaction:loan_transactions(id, transaction_number, borrower:profiles!loan_transactions_borrower_id_fkey(full_name))
      `)
      .order('returned_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as DocumentReturn[];
  },

  async verifyReceiptToken(token: string): Promise<VerifiedReceipt | null> {
    const { data, error } = await supabase.rpc('verify_receipt', { p_token: token });
    if (error) throw error;
    return (data as VerifiedReceipt[] | null)?.[0] ?? null;
  },

  async getReceiptTransaction(token: string): Promise<LoanTransaction | null> {
    const { data, error } = await supabase
      .from('loan_transactions')
      .select(`${transactionSelect}, receipt:receipts!inner(*)`)
      .eq('receipt.verification_token', token)
      .maybeSingle();
    if (error) throw error;
    return data ? normalizeTransaction(data) : null;
  },
};
