import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Dexie from 'dexie';
import { configDb, layoutKey } from '@/persistence/config-db';

/**
 * Migration tests for `ExcelToChatsConfigDB` (R-9).
 *
 * The audit flagged the 11-version Dexie chain as the highest-risk
 * data-protection path with zero behavior-level coverage. These tests
 * lock the migration contract in place before any of the worker /
 * engine refactors land, so a regression would surface here first.
 *
 * Each test owns a fresh IndexedDB instance: `resetDb()` closes the
 * shared `configDb` singleton and deletes the underlying database
 * before / after every case.
 */

const DB_NAME = 'ExcelToChatsConfigDB';

async function resetDb(): Promise<void> {
  if (configDb.isOpen()) configDb.close();
  await Dexie.delete(DB_NAME);
}

describe('config-db migrations', () => {
  beforeEach(resetDb);
  afterEach(resetDb);

  it('fresh install opens at v11 with the expected stores and primary keys', async () => {
    await configDb.open();

    expect(configDb.verno).toBe(11);

    const tableNames = configDb.tables.map((t) => t.name).sort();
    expect(tableNames).toEqual([
      'chartLayouts',
      'columnOverrides',
      'compareConfigs',
      'kpiLayouts',
      'pinnedFilters',
      'preferences',
      'valueGroupings',
      'widgets',
    ]);

    expect(configDb.kpiLayouts.schema.primKey.name).toBe('key');
    expect(configDb.chartLayouts.schema.primKey.name).toBe('key');
    expect(configDb.pinnedFilters.schema.primKey.name).toBe('key');
    expect(configDb.widgets.schema.primKey.name).toBe('id');
    expect(configDb.columnOverrides.schema.primKey.name).toBe('datasetId');
    expect(configDb.valueGroupings.schema.primKey.name).toBe('datasetId');
    expect(configDb.compareConfigs.schema.primKey.name).toBe('datasetId');
    expect(configDb.preferences.schema.primKey.name).toBe('key');
  });

  it('v6 → v11 upgrade rewrites layout / pinned PKs to ${datasetId}|normal and preserves payloads', async () => {
    const v6 = openV6Db();
    await v6.open();
    await v6.table('kpiLayouts').add({
      datasetId: 'ds1',
      layouts: '{"lg":[]}',
      updatedAt: 1000,
    });
    await v6.table('chartLayouts').add({
      datasetId: 'ds1',
      layouts: '{"lg":[{"i":"w1","x":0,"y":0,"w":2,"h":2}]}',
      updatedAt: 2000,
    });
    await v6.table('pinnedFilters').add({
      datasetId: 'ds1',
      columns: ['city', 'product'],
      updatedAt: 3000,
    });
    await v6.table('widgets').bulkAdd([
      { id: 'w1', datasetId: 'ds1', kind: 'kpi-card' },
      { id: 'w2', datasetId: 'ds1', kind: 'bar-chart' },
    ]);
    await v6.table('columnOverrides').add({
      datasetId: 'ds1',
      overrides: { age: { type: 'numeric' } },
      updatedAt: 4000,
    });
    await v6.table('valueGroupings').add({
      datasetId: 'ds1',
      groupings: {},
      updatedAt: 5000,
    });
    v6.close();

    await configDb.open();
    expect(configDb.verno).toBe(11);

    const kpi = await configDb.kpiLayouts.toArray();
    expect(kpi).toHaveLength(1);
    expect(kpi[0]).toMatchObject({
      key: layoutKey('ds1', 'normal'),
      datasetId: 'ds1',
      mode: 'normal',
      layouts: '{"lg":[]}',
    });

    const charts = await configDb.chartLayouts.toArray();
    expect(charts).toHaveLength(1);
    expect(charts[0]?.key).toBe(layoutKey('ds1', 'normal'));
    expect(charts[0]?.mode).toBe('normal');
    expect(charts[0]?.layouts).toBe(
      '{"lg":[{"i":"w1","x":0,"y":0,"w":2,"h":2}]}',
    );

    const pinned = await configDb.pinnedFilters.toArray();
    expect(pinned).toHaveLength(1);
    expect(pinned[0]).toMatchObject({
      key: layoutKey('ds1', 'normal'),
      datasetId: 'ds1',
      mode: 'normal',
      columns: ['city', 'product'],
    });

    const widgets = await configDb.widgets.toArray();
    expect(widgets).toHaveLength(2);
    for (const w of widgets) {
      expect((w as { mode?: string }).mode).toBe('normal');
    }

    const overrides = await configDb.columnOverrides.toArray();
    expect(overrides).toHaveLength(1);
    expect(overrides[0]?.overrides).toEqual({ age: { type: 'numeric' } });

    const tableNames = configDb.tables.map((t) => t.name);
    expect(tableNames).not.toContain('_v8_kpiBackup');
    expect(tableNames).not.toContain('_v8_chartBackup');
    expect(tableNames).not.toContain('_v8_pinnedBackup');
  });

  it('v1 → v11 upgrade discards the legacy `layouts` table and preserves preferences', async () => {
    const v1 = new Dexie(DB_NAME);
    v1.version(1).stores({ layouts: 'datasetId', preferences: 'key' });
    await v1.open();
    await v1.table('layouts').add({ datasetId: 'ds1', payload: 'legacy' });
    await v1.table('preferences').add({ key: 'theme', value: 'dark' });
    v1.close();

    await configDb.open();
    expect(configDb.verno).toBe(11);

    const tableNames = configDb.tables.map((t) => t.name);
    expect(tableNames).not.toContain('layouts');

    const pref = await configDb.preferences.get('theme');
    expect(pref?.value).toBe('dark');

    expect(await configDb.kpiLayouts.count()).toBe(0);
    expect(await configDb.chartLayouts.count()).toBe(0);
    expect(await configDb.pinnedFilters.count()).toBe(0);
  });

  it('widgets without a `mode` field at v6 are stamped `mode = "normal"` by the v7 upgrade', async () => {
    const v6 = openV6Db();
    await v6.open();
    await v6.table('widgets').bulkAdd([
      { id: 'w1', datasetId: 'ds1', kind: 'kpi-card' },
      { id: 'w2', datasetId: 'ds1', kind: 'bar-chart' },
      { id: 'w3', datasetId: 'ds2', kind: 'pie-chart' },
    ]);
    v6.close();

    await configDb.open();
    const widgets = await configDb.widgets.toArray();
    expect(widgets).toHaveLength(3);
    for (const w of widgets) {
      expect((w as { mode?: string }).mode).toBe('normal');
    }

    const ds1Normal = await configDb.widgets
      .where('[datasetId+mode]')
      .equals(['ds1', 'normal'])
      .toArray();
    expect(ds1Normal).toHaveLength(2);
  });

  it('v6 → v11 upgrade with no rows still drops the temp backup stores at v11', async () => {
    const v6 = openV6Db();
    await v6.open();
    v6.close();

    await configDb.open();
    expect(configDb.verno).toBe(11);

    const tableNames = configDb.tables.map((t) => t.name);
    expect(tableNames).not.toContain('_v8_kpiBackup');
    expect(tableNames).not.toContain('_v8_chartBackup');
    expect(tableNames).not.toContain('_v8_pinnedBackup');

    expect(await configDb.kpiLayouts.count()).toBe(0);
    expect(await configDb.chartLayouts.count()).toBe(0);
    expect(await configDb.pinnedFilters.count()).toBe(0);
    expect(await configDb.widgets.count()).toBe(0);
  });

  it('v6 → v11 preserves rows for multiple datasets and assigns the right synthetic key per row', async () => {
    const v6 = openV6Db();
    await v6.open();
    await v6.table('kpiLayouts').bulkAdd([
      { datasetId: 'ds1', layouts: '{"lg":["a"]}', updatedAt: 1 },
      { datasetId: 'ds2', layouts: '{"lg":["b"]}', updatedAt: 2 },
      { datasetId: 'ds3', layouts: '{"lg":["c"]}', updatedAt: 3 },
    ]);
    v6.close();

    await configDb.open();
    const rows = await configDb.kpiLayouts.toArray();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    expect(byKey.size).toBe(3);
    expect(byKey.get(layoutKey('ds1', 'normal'))?.layouts).toBe('{"lg":["a"]}');
    expect(byKey.get(layoutKey('ds2', 'normal'))?.layouts).toBe('{"lg":["b"]}');
    expect(byKey.get(layoutKey('ds3', 'normal'))?.layouts).toBe('{"lg":["c"]}');
    for (const r of rows) expect(r.mode).toBe('normal');
  });
});

/**
 * Build a throw-away Dexie handle that mirrors the canonical schema up
 * to v6. Used to seed an "old DB" and then close — the next `configDb.open()`
 * will run the v7→v11 upgrade chain against the data we just wrote.
 */
function openV6Db(): Dexie {
  const db = new Dexie(DB_NAME);
  db.version(1).stores({ layouts: 'datasetId', preferences: 'key' });
  db.version(2).stores({
    layouts: null,
    kpiLayouts: 'datasetId',
    chartLayouts: 'datasetId',
    preferences: 'key',
  });
  db.version(3).stores({
    kpiLayouts: 'datasetId',
    chartLayouts: 'datasetId',
    preferences: 'key',
    widgets: 'id, datasetId',
  });
  db.version(4).stores({
    kpiLayouts: 'datasetId',
    chartLayouts: 'datasetId',
    preferences: 'key',
    widgets: 'id, datasetId',
    pinnedFilters: 'datasetId',
  });
  db.version(5).stores({
    kpiLayouts: 'datasetId',
    chartLayouts: 'datasetId',
    preferences: 'key',
    widgets: 'id, datasetId',
    pinnedFilters: 'datasetId',
    columnOverrides: 'datasetId',
  });
  db.version(6).stores({
    kpiLayouts: 'datasetId',
    chartLayouts: 'datasetId',
    preferences: 'key',
    widgets: 'id, datasetId',
    pinnedFilters: 'datasetId',
    columnOverrides: 'datasetId',
    valueGroupings: 'datasetId',
  });
  return db;
}
