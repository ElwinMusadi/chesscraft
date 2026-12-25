import { buildTables } from './table';

const tables = buildTables();
self.postMessage(tables, { transfer: [tables.q.buffer, tables.r.buffer, tables.p.buffer] });
