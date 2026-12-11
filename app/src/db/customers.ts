
import type { Customer } from './types';

import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

import { db as firestoreDb } from '../services/firebase';
import { ensureFirebaseLogin } from '../services/auth';

// Get Firebase customers collection.
async function getCustomersCollection() {
  const user = await ensureFirebaseLogin();

  return collection(
    firestoreDb,
    'users',
    user.uid,
    'posBackup',
    'current',
    'customers'
  );
}

// Search customers by name or phone.
export async function findCustomers(
  _sqliteDb: unknown,
  text: string,
  limit = 6
): Promise<Customer[]> {
  const customersRef = await getCustomersCollection();
  const snapshot = await getDocs(customersRef);

  const searchText = text.trim().toLowerCase();

  return snapshot.docs
    .map((item) => item.data() as Customer)
    .filter((customer) => {
      const nameMatch = customer.name
        ?.toLowerCase()
        .includes(searchText);

      const phoneMatch = customer.phone
        ?.includes(text.trim());

      return nameMatch || phoneMatch;
    })
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}

// Save a new customer or update an existing customer.
export async function saveCustomer(
  _sqliteDb: unknown,
  name: string | null,
  phone: string | null
): Promise<void> {
  const customerName = (name ?? '').trim();

  if (!customerName && !phone) {
    return;
  }

  const customersRef = await getCustomersCollection();
  const snapshot = await getDocs(customersRef);

  // Find existing customer using phone or name.
  const existing = snapshot.docs.find((item) => {
    const customer = item.data();

    if (phone) {
      return customer.phone === phone;
    }

    return (
      !customer.phone &&
      String(customer.name ?? '').toLowerCase() ===
        customerName.toLowerCase()
    );
  });

  const now = new Date().toISOString();

  // Update existing customer.
  if (existing) {
    const oldData = existing.data();

    await updateDoc(existing.ref, {
      name: customerName || oldData.name || '',
      phone: phone ?? oldData.phone ?? null,
      updated_at: now,
    });

    return;
  }

  // Generate a new numeric customer ID.
  let newId = Date.now();

  while (
    snapshot.docs.some(
      (item) => Number(item.data().id) === newId
    )
  ) {
    newId += 1;
  }

  await setDoc(doc(customersRef, String(newId)), {
    id: newId,
    name: customerName,
    phone,
    created_at: now,
    updated_at: now,
  });
}
