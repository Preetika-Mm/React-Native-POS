export type Product = {
  id: number;
  name: string;
  price: number;
  category: string;
  image_uri: string | null;
  updated_at: string | null; 
  is_favorite: number; 
};
export type PaymentType = 'cash' | 'credit';

export type Sale = {
  id: number;
  total: number;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  payment_type: PaymentType;
  due_date: string | null; 
  paid_at: string | null; 
    late_fee: number; 
};export type BillItem = { name: string; qty: number; price: number };
export type Suggestion = { name: string; price: number; category: string };
export type Customer = { id: number; name: string; phone: string | null };