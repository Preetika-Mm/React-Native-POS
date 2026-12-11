
import type { Product } from './types';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

import { db as firestoreDb } from '../services/firebase';
import { ensureFirebaseLogin } from '../services/auth';

type SaveInput = {
  id?: number | null;
  name: string;
  price: number;
  category: string;
  imageUri?: string | null;
  favorite?: boolean;
};

type ProductStatus = 'active' | 'archived' | 'deleted';

// Get the logged-in anonymous Firebase user's products collection.
// This uses the same collection where we uploaded the SQLite backup.
async function getProductsCollection() {
  const user = await ensureFirebaseLogin();

  return collection(
    firestoreDb,
    'users',
    user.uid,
    'posBackup',
    'current',
    'products'
  );
}

// Convert Firestore document data into the existing Product type.
function convertProduct(data: any): Product {
  return {
    id: Number(data.id),
    name: data.name ?? '',
    price: Number(data.price ?? 0),
    category: data.category ?? 'Other',
    image_uri: data.image_uri ?? null,
    updated_at: data.updated_at ?? null,
    is_favorite: Number(data.is_favorite ?? 0),
  };
}

// Get all active products.
export async function getProducts(_sqliteDb?: unknown): Promise<Product[]> {
  const productsRef = await getProductsCollection();
  const snapshot = await getDocs(productsRef);

  return snapshot.docs
    .map((item) => ({
      ...convertProduct(item.data()),
      status: item.data().status ?? 'active',
    }))
    .filter((item) => item.status === 'active')
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Get one product by ID.
export async function getProduct(
  _sqliteDb: unknown,
  id: number
): Promise<Product | null> {
  const productsRef = await getProductsCollection();
  const productRef = doc(productsRef, String(id));
  const snapshot = await getDoc(productRef);

  if (!snapshot.exists()) {
    return null;
  }

  return convertProduct(snapshot.data());
}

// Get favorite products.
export async function getFavoriteProducts(
  _sqliteDb?: unknown
): Promise<Product[]> {
  const products = await getProducts(_sqliteDb);

  return products
    .filter((product) => product.is_favorite === 1);
}

// Get archived products.
export async function getArchivedProducts(
  _sqliteDb?: unknown
): Promise<Product[]> {
  const productsRef = await getProductsCollection();
  const snapshot = await getDocs(productsRef);

  return snapshot.docs
    .filter((item) => item.data().status === 'archived')
    .map((item) => convertProduct(item.data()))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Count archived products.
export async function countArchivedProducts(
  _sqliteDb?: unknown
): Promise<number> {
  const products = await getArchivedProducts(_sqliteDb);
  return products.length;
}

// Add or edit a product.
export async function saveProduct(
  _sqliteDb: unknown,
  p: SaveInput
): Promise<{ id: number; created: boolean }> {
  const productsRef = await getProductsCollection();

  const image = p.imageUri ?? null;
  const favorite = p.favorite ? 1 : 0;
  const updatedAt = new Date().toISOString();

  // Edit existing product.
  if (p.id) {
    const productRef = doc(productsRef, String(p.id));

    await updateDoc(productRef, {
      name: p.name,
      price: p.price,
      category: p.category,
      image_uri: image,
      is_favorite: favorite,
      updated_at: updatedAt,
    });

    return {
      id: p.id,
      created: false,
    };
  }

  // Check whether an active product with the same name exists.
  const snapshot = await getDocs(productsRef);

  const existing = snapshot.docs.find((item) => {
    const data = item.data();

    return (
      (data.status ?? 'active') === 'active' &&
      String(data.name).toLowerCase() === p.name.toLowerCase()
    );
  });

  // Update existing product instead of creating a duplicate.
  if (existing) {
    const data = existing.data();
    const existingId = Number(data.id);

    await updateDoc(existing.ref, {
      price: p.price,
      category: p.category,
      image_uri: image ?? data.image_uri ?? null,
      is_favorite: Math.max(
        Number(data.is_favorite ?? 0),
        favorite
      ),
      updated_at: updatedAt,
    });

    return {
      id: existingId,
      created: false,
    };
  }

  // Generate a numeric ID for the new product.
  // This keeps compatibility with the existing SaleItem product_id.
  let newId = Date.now();

  while (
    (await getDoc(doc(productsRef, String(newId)))).exists()
  ) {
    newId += 1;
  }

  await setDoc(doc(productsRef, String(newId)), {
    id: newId,
    name: p.name,
    price: p.price,
    category: p.category,
    image_uri: image,
    is_favorite: favorite,
    updated_at: updatedAt,
    status: 'active',
  });

  return {
    id: newId,
    created: true,
  };
}

// Star or unstar a product.
export async function setFavorite(
  _sqliteDb: unknown,
  id: number,
  favorite: boolean
): Promise<void> {
  const productsRef = await getProductsCollection();

  await updateDoc(doc(productsRef, String(id)), {
    is_favorite: favorite ? 1 : 0,
    updated_at: new Date().toISOString(),
  });
}

// Change product status.
async function setStatus(
  _sqliteDb: unknown,
  id: number,
  status: ProductStatus
): Promise<void> {
  const productsRef = await getProductsCollection();

  await updateDoc(doc(productsRef, String(id)), {
    status,
    updated_at: new Date().toISOString(),
  });
}

// Archive a product.
export const archiveProduct = (
  sqliteDb: unknown,
  id: number
) => setStatus(sqliteDb, id, 'archived');

// Soft delete a product.
export const deleteProduct = (
  sqliteDb: unknown,
  id: number
) => setStatus(sqliteDb, id, 'deleted');

// Restore an archived product.
export const restoreProduct = (
  sqliteDb: unknown,
  id: number
) => setStatus(sqliteDb, id, 'active');
