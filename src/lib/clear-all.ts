import { configDb } from '@/persistence/config-db';
import { useDatasetStore } from '@/store/dataset-store';
import { useWidgetsStore } from '@/store/widgets-store';

/**
 * Wipe every persisted artifact this app owns:
 *   - in-memory dataset registry (Zustand)
 *   - in-memory widgets registry (Zustand)
 *   - Dexie tables (layouts, widgets, pinned filters, overrides, value
 *     groupings, preferences)
 *   - DuckDB tables held by the worker — by terminating the worker.
 *     The next `getQueryWorker()` call respawns a fresh instance with
 *     no tables.
 *
 * Used by the StorageQuotaPanel "Tüm verileri temizle" button when
 * the user wants to recover space on a near-full quota (D-027).
 */
export async function clearAllStorage(): Promise<void> {
  // 1. In-memory state.
  useDatasetStore.getState().clearAll();
  useWidgetsStore.getState().clear();

  // 2. Dexie tables. `delete()` drops the whole IndexedDB; the next
  //    Dexie call automatically re-creates the schema.
  try {
    await configDb.delete();
    await configDb.open();
  } catch (err) {
    console.warn('[clearAllStorage] Dexie wipe failed', err);
  }

  // 3. DuckDB tables — terminate the worker. The next query respawns it.
  //    Lazy import avoids pulling worker-client into modules that don't
  //    need it (the dataset store doesn't).
  const { _terminateWorkerForCleanup } = await import('@/engine/worker-client');
  _terminateWorkerForCleanup();
}
