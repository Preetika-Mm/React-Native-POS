
import type { BillItem, PaymentType, Sale } from './types';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  setDoc,
  writeBatch,
} from 'firebase/firestore';

import { db as firestoreDb } from '../services/firebase';
import { ensureFirebaseLogin } from '../services/auth';
import { lateFeeFor } from '../utils/format';

type CartLine = {
  id: number;
  name: string;
  price: number;
  qty: number;
};

export type BillInfo = {
  name: string;
  phone: string;
  payment: PaymentType;
  dueDays: number;
};

type SaleItemRecord = BillItem & {
  id: number;
  sale_id: number;
  product_id: number;
};

const TABLES = {
  sales: 'sales',
  saleItems: 'sale_items',
  customers: 'customers',
} as const;

// Get the current user's Firebase collection.
async function getFirebaseCollection(table: string) {
  const user = await ensureFirebaseLogin();

  return collection(
    firestoreDb,
    'users',
    user.uid,
    'posBackup',
    'current',
    table
  );
}

// Generate a unique numeric ID.
async function generateId(table: string): Promise<number> {
  const collectionRef = await getFirebaseCollection(table);

  let id = Date.now();

  while ((await getDoc(doc(collectionRef, String(id))).then((r) => r.exists()))) {
    id += 1;
  }

  return id;
}

const pad = (n: number) => String(n).padStart(2, '0');

function dateAfter(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getLocalDate(value: string) {
  const date = new Date(
    value.includes('T') ? value : value.replace(' ', 'T')
  );

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Save or update customer details in Firebase.
async function saveCustomerToFirebase(
  name: string | null,
  phone: string | null
) {
  if (!name && !phone) return;

  const customersRef = await getFirebaseCollection(TABLES.customers);
  const snapshot = await getDocs(customersRef);

  const existing = snapshot.docs.find((item) => {
    const data = item.data();

    if (phone) {
      return data.phone === phone;
    }

    return (
      !data.phone &&
      String(data.name ?? '').toLowerCase() ===
        String(name ?? '').toLowerCase()
    );
  });

  const now = new Date().toISOString();

  if (existing) {
    await updateDoc(existing.ref, {
      name: name ?? existing.data().name ?? '',
      phone: phone ?? existing.data().phone ?? null,
      updated_at: now,
    });

    return;
  }

  const id = await generateId(TABLES.customers);

  await setDoc(doc(customersRef, String(id)), {
    id,
    name: name ?? '',
    phone,
    created_at: now,
    updated_at: now,
  });
}

// Get all active bills.
export async function getSales(_sqliteDb?: unknown): Promise<Sale[]> {
  const salesRef = await getFirebaseCollection(TABLES.sales);
  const snapshot = await getDocs(salesRef);

  return snapshot.docs
    .map((item) => item.data() as Sale & { deleted_at?: string | null })
    .filter((sale) => !sale.deleted_at)
    .sort((a, b) => b.id - a.id);
}

// Get today's sales total.
export async function getTodayTotal(_sqliteDb?: unknown): Promise<number> {
  const sales = await getSales();
  const today = getLocalDate(new Date().toISOString());

  return sales
    .filter((sale) => getLocalDate(sale.created_at) === today)
    .reduce((sum, sale) => sum + Number(sale.total || 0), 0);
}

// Save a new bill and its items.
export async function saveBill(
  _sqliteDb: unknown,
  lines: CartLine[],
  info: BillInfo
): Promise<{ id: number; total: number }> {
  const total = lines.reduce(
    (sum, line) => sum + line.price * line.qty,
    0
  );

  const credit = info.payment === 'credit';
  const name = info.name.trim() || null;
  const phone = info.phone.replace(/\D/g, '') || null;
  const due = credit ? dateAfter(info.dueDays) : null;

  const now = new Date().toISOString();

  const billId = await generateId(TABLES.sales);
  const salesRef = await getFirebaseCollection(TABLES.sales);
  const itemsRef = await getFirebaseCollection(TABLES.saleItems);

  const batch = writeBatch(firestoreDb);

  batch.set(doc(salesRef, String(billId)), {
    id: billId,
    total,
    created_at: now,
    customer_name: name,
    customer_phone: phone,
    payment_type: info.payment,
    due_date: due,
    paid_at: credit ? null : now,
    late_fee: 0,
    deleted_at: null,
  });

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const itemId = await generateId(TABLES.saleItems);

    const item: SaleItemRecord = {
      id: itemId,
      sale_id: billId,
      product_id: line.id,
      name: line.name,
      qty: line.qty,
      price: line.price,
    };

    batch.set(doc(itemsRef, String(itemId)), item);
  }

  await batch.commit();

  await saveCustomerToFirebase(name, phone);

  return { id: billId, total };
}

// Get a bill and its items.
export async function getBill(
  _sqliteDb: unknown,
  id: number
): Promise<{ sale: Sale | null; items: BillItem[] }> {
  const salesRef = await getFirebaseCollection(TABLES.sales);
  const itemsRef = await getFirebaseCollection(TABLES.saleItems);

  const saleSnapshot = await getDoc(doc(salesRef, String(id)));

  const sale = saleSnapshot.exists()
    ? (saleSnapshot.data() as Sale)
    : null;

  const itemsSnapshot = await getDocs(itemsRef);

  const items = itemsSnapshot.docs
    .map((item) => item.data() as SaleItemRecord)
    .filter((item) => Number(item.sale_id) === id)
    .sort((a, b) => a.id - b.id)
    .map((item) => ({
      name: item.name || 'Deleted item',
      qty: item.qty,
      price: item.price,
    }));

  return { sale, items };
}

// Soft delete a bill.
export async function deleteBill(
  _sqliteDb: unknown,
  id: number
): Promise<void> {
  const salesRef = await getFirebaseCollection(TABLES.sales);

  await updateDoc(doc(salesRef, String(id)), {
    deleted_at: new Date().toISOString(),
  });
}

// Restore a bill.
export async function restoreBill(
  _sqliteDb: unknown,
  id: number
): Promise<void> {
  const salesRef = await getFirebaseCollection(TABLES.sales);

  await updateDoc(doc(salesRef, String(id)), {
    deleted_at: null,
  });
}

// Get unpaid credit bills.
export async function getPendingCredits(
  _sqliteDb?: unknown
): Promise<Sale[]> {
  const sales = await getSales();

  return sales
    .filter(
      (sale) =>
        sale.payment_type === 'credit' &&
        sale.paid_at === null
    )
    .sort((a, b) => {
      const dateCompare = (a.due_date ?? '').localeCompare(
        b.due_date ?? ''
      );

      return dateCompare || a.id - b.id;
    });
}

// Mark selected credit bills as paid.
export async function markPaid(
  _sqliteDb: unknown,
  ids: number[]
): Promise<void> {
  if (ids.length === 0) return;

  const salesRef = await getFirebaseCollection(TABLES.sales);
  const batch = writeBatch(firestoreDb);

  for (const id of ids) {
    const ref = doc(salesRef, String(id));
    const snapshot = await getDoc(ref);

    if (!snapshot.exists()) continue;

    const sale = snapshot.data() as Sale;

    batch.update(ref, {
      paid_at: new Date().toISOString(),
      late_fee: lateFeeFor(sale.due_date),
    });
  }

  await batch.commit();
}

// Change paid bills back to pending.
export async function markPending(
  _sqliteDb: unknown,
  ids: number[]
): Promise<void> {
  if (ids.length === 0) return;

  const salesRef = await getFirebaseCollection(TABLES.sales);
  const batch = writeBatch(firestoreDb);

  for (const id of ids) {
    batch.update(doc(salesRef, String(id)), {
      paid_at: null,
      late_fee: 0,
    });
  }

  await batch.commit();
}

// Get total sales for a month (YYYY-MM).
export async function getMonthTotal(
  _sqliteDb: unknown,
  ym: string
): Promise<number> {
  const sales = await getSales();

  return sales
    .filter((sale) => getLocalDate(sale.created_at).startsWith(`${ym}-`))
    .reduce((sum, sale) => sum + Number(sale.total || 0), 0);
}

// Get daily sales totals for a month.
export async function getDailySales(
  _sqliteDb: unknown,
  ym: string,
  daysInMonth: number
): Promise<number[]> {
  const sales = await getSales();
  const output = new Array<number>(daysInMonth).fill(0);

  sales.forEach((sale) => {
    const date = getLocalDate(sale.created_at);

    if (!date.startsWith(`${ym}-`)) return;

    const day = Number(date.slice(8, 10));

    if (day >= 1 && day <= daysInMonth) {
      output[day - 1] += Number(sale.total || 0);
    }
  });

  return output;
}
