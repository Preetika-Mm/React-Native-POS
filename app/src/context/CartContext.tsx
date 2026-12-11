import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import type { PaymentType, Product } from '../db/types';

export type CartItem = Product & { qty: number };

// Customer and payment details of the bill being made
export type CustomerForm = { name: string; phone: string; payment: PaymentType; dueDays: number };
const EMPTY_CUSTOMER: CustomerForm = { name: '', phone: '', payment: 'cash', dueDays: 10 };

type CartValue = {
  items: CartItem[];
  count: number;
  total: number;
  customer: CustomerForm;
  setCustomer: (patch: Partial<CustomerForm>) => void;
  qtyOf: (id: number) => number;
  add: (p: Product) => void;
  changeQty: (id: number, delta: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [customer, setCustomerState] = useState<CustomerForm>(EMPTY_CUSTOMER);

  const add = useCallback((p: Product) => {
    setItems((prev) =>
      prev.some((i) => i.id === p.id)
        ? prev.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i))
        : [...prev, { ...p, qty: 1 }]
    );
  }, []);

  const changeQty = useCallback((id: number, delta: number) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i)).filter((i) => i.qty > 0)
    );
  }, []);

  const setCustomer = useCallback((patch: Partial<CustomerForm>) => {
    setCustomerState((prev) => ({ ...prev, ...patch }));
  }, []);

  // After saving a bill: empty cart and a fresh customer form
  const clear = useCallback(() => {
    setItems([]);
    setCustomerState(EMPTY_CUSTOMER);
  }, []);

  const value = useMemo<CartValue>(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      total: items.reduce((s, i) => s + i.price * i.qty, 0),
      customer,
      setCustomer,
      qtyOf: (id) => items.find((i) => i.id === id)?.qty ?? 0,
      add,
      changeQty,
      clear,
    }),
    [items, customer, setCustomer, add, changeQty, clear]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>; 
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
