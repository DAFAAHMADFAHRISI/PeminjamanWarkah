import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import type { LandDocument } from '@/types/database';
import { createLoanCartEntry, type LoanCartEntry } from '@/utils/loanCart';

interface LoanCartContextValue {
  items: LoanCartEntry[];
  add: (item: LoanCartEntry) => void;
  remove: (ids: string[]) => void;
}

interface LoanCartRow {
  document_id: string;
  purpose: string;
  planned_return_date: string;
  additional_notes: string | null;
  document: LandDocument | null;
}

const LoanCartContext = createContext<LoanCartContextValue | null>(null);

export function LoanCartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  return <AccountLoanCart key={user.id} userId={user.id}>{children}</AccountLoanCart>;
}

function AccountLoanCart({ children, userId }: { children: ReactNode; userId: string }) {
  const queryClient = useQueryClient();
  const cartKey = ['loan-cart', userId] as const;

  useEffect(() => {
    try {
      window.localStorage.removeItem(`sipap.loan-cart.v1.${userId}`);
      window.localStorage.removeItem(`siwarkah.loan-cart.v1.${userId}`);
    } catch {
      // ignore storage access errors
    }
  }, [userId]);

  const { data: items = [] } = useQuery({
    queryKey: cartKey,
    queryFn: async (): Promise<LoanCartEntry[]> => {
      const { data, error } = await supabase
        .from('loan_cart_items')
        .select('document_id, purpose, planned_return_date, additional_notes, document:documents(*, category:document_categories(*), desa:desa(*, kecamatan:kecamatan(*)))')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const entries: LoanCartEntry[] = [];
      for (const row of (data ?? []) as unknown as LoanCartRow[]) {
        if (!row.document) continue;
        entries.push(
          createLoanCartEntry(row.document, {
            purpose: row.purpose,
            plannedReturnDate: row.planned_return_date,
            additionalNotes: row.additional_notes ?? '',
          })
        );
      }
      return entries;
    },
    enabled: Boolean(userId),
  });

  const addMutation = useMutation({
    mutationFn: async (item: LoanCartEntry) => {
      const { error } = await supabase.from('loan_cart_items').upsert(
        {
          user_id: userId,
          document_id: item.documentId,
          purpose: item.purpose,
          planned_return_date: item.plannedReturnDate,
          additional_notes: item.additionalNotes || null,
        },
        { onConflict: 'user_id,document_id' }
      );
      if (error) throw error;
    },
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: cartKey });
      const previous = queryClient.getQueryData<LoanCartEntry[]>(cartKey) ?? [];
      if (!previous.some((entry) => entry.documentId === item.documentId)) {
        queryClient.setQueryData<LoanCartEntry[]>(cartKey, [...previous, item]);
      }
      return { previous };
    },
    onError: (err: Error, _item, context) => {
      if (context?.previous) {
        queryClient.setQueryData(cartKey, context.previous);
      }
      toast.error('Gagal menyimpan surat ke keranjang', { description: err.message });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: cartKey });
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return;
      const { error } = await supabase
        .from('loan_cart_items')
        .delete()
        .eq('user_id', userId)
        .in('document_id', ids);
      if (error) throw error;
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: cartKey });
      const previous = queryClient.getQueryData<LoanCartEntry[]>(cartKey) ?? [];
      queryClient.setQueryData<LoanCartEntry[]>(
        cartKey,
        previous.filter((entry) => !ids.includes(entry.documentId))
      );
      return { previous };
    },
    onError: (err: Error, _ids, context) => {
      if (context?.previous) {
        queryClient.setQueryData(cartKey, context.previous);
      }
      toast.error('Gagal menghapus surat dari keranjang', { description: err.message });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: cartKey });
    },
  });

  return (
    <LoanCartContext.Provider
      value={{
        items,
        add: (item) => addMutation.mutate(item),
        remove: (ids) => removeMutation.mutate(ids),
      }}
    >
      {children}
    </LoanCartContext.Provider>
  );
}

export function useLoanCart() {
  const cart = useContext(LoanCartContext);
  if (!cart) throw new Error('useLoanCart must be used within LoanCartProvider');
  return cart;
}
