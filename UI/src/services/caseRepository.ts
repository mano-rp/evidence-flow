import type { EFCase, RecentCaseHeader } from '../types/case';
import { migrateCase, deriveRecentCaseHeader } from '../utils/caseSerialization';

const DB_NAME = 'EvidenceFlowCasesDB';
const DB_VERSION = 1;
const STORE_NAME = 'cases';

export function openCasesDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'metadata.id' });
        store.createIndex('updatedAt', 'metadata.updatedAt', { unique: false });
        store.createIndex('name', 'metadata.name', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

/**
 * Save or update an EFCase instance in IndexedDB.
 */
export async function saveCaseToDB(efCase: EFCase): Promise<void> {
  // Do not persist temporary investigations directly to IndexedDB unless converted
  if (efCase.isTemporary) {
    return;
  }

  const db = await openCasesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    // Prepare serializable copy
    const caseToSave: EFCase = {
      ...efCase,
      isTemporary: false,
      metadata: {
        ...efCase.metadata,
        updatedAt: Date.now(),
      },
    };

    const request = store.put(caseToSave);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error(`Failed to save case ${efCase.metadata.id}`));
  });
}

/**
 * Retrieve a specific EFCase by ID from IndexedDB.
 */
export async function getCaseFromDB(id: string): Promise<EFCase | null> {
  if (!id) return null;
  const db = await openCasesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);

    request.onsuccess = () => {
      if (!request.result) {
        resolve(null);
        return;
      }
      try {
        const migrated = migrateCase(request.result);
        resolve(migrated);
      } catch (err) {
        reject(err);
      }
    };

    request.onerror = () => reject(request.error || new Error(`Failed to load case ${id}`));
  });
}

/**
 * Retrieve all cases stored in IndexedDB.
 */
export async function getAllCasesFromDB(): Promise<EFCase[]> {
  const db = await openCasesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const results: EFCase[] = [];
      const rawList = request.result || [];
      for (const item of rawList) {
        try {
          results.push(migrateCase(item));
        } catch (err) {
          console.warn('Skipping invalid case record during getAllCasesFromDB', item, err);
        }
      }
      // Sort by updatedAt descending
      results.sort((a, b) => b.metadata.updatedAt - a.metadata.updatedAt);
      resolve(results);
    };

    request.onerror = () => reject(request.error || new Error('Failed to retrieve cases list'));
  });
}

/**
 * Retrieve a list of recent case headers for display on the Home screen.
 */
export async function getRecentCaseHeadersFromDB(): Promise<RecentCaseHeader[]> {
  const cases = await getAllCasesFromDB();
  return cases.map(c => deriveRecentCaseHeader(c));
}

/**
 * Delete a case record from IndexedDB by ID.
 */
export async function deleteCaseFromDB(id: string): Promise<void> {
  if (!id) return;
  const db = await openCasesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error(`Failed to delete case ${id}`));
  });
}
