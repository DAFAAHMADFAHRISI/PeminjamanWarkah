import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { parseLoanCart, type LoanCartEntry } from '@/utils/loanCart';

interface LoanCartContextValue {
  items: LoanCartEntry[];
  add: (item: LoanCartEntry) => void;
  remove: (ids: string[]) => void;
}

const LoanCartContext = createContext<LoanCartContextValue | null>(null);

export function LoanCartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  const storageKey = `siwarkah.loan-cart.v1.${user.id}`;
  return <AccountLoanCart key={storageKey} storageKey={storageKey}>{children}</AccountLoanCart>;
}

function AccountLoanCart({ children, storageKey }: { children: ReactNode; storageKey: string }) {
  const [items, setItems] = useState(() => {
    try {
      return parseLoanCart(window.localStorage.getItem(storageKey));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey) setItems(parseLoanCart(event.newValue));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [storageKey]);

  const update = (transform: (current: LoanCartEntry[]) => LoanCartEntry[]) => {
    let next = transform(items);
    try {
      const raw = window.localStorage.getItem(storageKey);
      next = transform(raw === null ? items : parseLoanCart(raw));
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      toast.warning('Keranjang tidak dapat disimpan di browser. Pilihan hanya berlaku di halaman ini.');
    }
    setItems(next);
  };

  return (
    <LoanCartContext.Provider
      value={{
        items,
        add: (item) => update((current) => current.some((entry) => entry.documentId === item.documentId) ? current : [...current, item]),
        remove: (ids) => update((current) => current.filter((item) => !ids.includes(item.documentId))),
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
