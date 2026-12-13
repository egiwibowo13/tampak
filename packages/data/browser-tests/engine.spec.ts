import { createServer, type Server } from 'node:http';
import { expect, type Page, test } from '@playwright/test';
import type { Column, ColumnType, DetectionResult, TableRequest } from '@tampak/core';
import assets from '../duckdb-assets.json' with { type: 'json' };
import type {} from './page/main';
import { OTHER_ORIGIN } from './vite.config';

const LOAD_ERROR = {
  code: 'engine_load_failed',
  message: 'Penghitung data gagal dimuat. Periksa koneksi internet, lalu coba lagi.',
};
const WASM = '**/duckdb-eh.wasm.gz';
const PARQUET = '**/parquet.duckdb_extension.wasm';

// Server on another origin. It records CSP reports from the browser (including from the DuckDB
// worker) and requests that got past the CSP.
let receiver: Server;
let reports: string[] = [];
let passed: string[] = [];
test.beforeAll(async () => {
  receiver = createServer((req, res) => {
    if (req.method === 'GET') {
      passed.push(req.url ?? '');
      res.writeHead(404, { 'Access-Control-Allow-Origin': '*' }).end();
      return;
    }
    let body = '';
    req.on('data', (d) => {
      body += d;
    });
    req.on('end', () => {
      const report = JSON.parse(body || '{}')['csp-report'];
      if (report) reports.push(`${report['violated-directive']} | ${report['blocked-uri']}`);
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((ready) => receiver.listen(Number(new URL(OTHER_ORIGIN).port), ready));
});
test.afterAll(() => {
  receiver.closeAllConnections();
  receiver.close();
});

let outgoing: string[];
test.beforeEach(({ context, baseURL }) => {
  reports = [];
  passed = [];
  outgoing = [];
  context.on('request', (r) => {
    const { protocol, origin } = new URL(r.url());
    if (protocol.startsWith('http') && origin !== baseURL) outgoing.push(r.url());
  });
});

const load = (page: Page) => page.evaluate(() => window.harness.load());
const roundTrip = (page: Page, content: string, sql: string, parameters: unknown[] = []) =>
  page.evaluate(([c, s, p]) => window.harness.roundTrip(c, s, p), [
    content,
    sql,
    parameters,
  ] as const);

/** The browser sends CSP reports in the background, so wait a little. */
async function violations(page: Page): Promise<string[]> {
  await page.waitForTimeout(1000);
  const event = await page.evaluate(async () => [
    ...window.violations,
    ...(await window.harness.violations()),
  ]);
  return [...event, ...reports];
}

test('a sheet goes to Parquet and comes back typed, without violating CSP', async ({ page }) => {
  const column = (id: string, type: ColumnType, position: number): Column => ({
    id,
    source_column: 'A',
    original_name: id,
    display_name: id,
    type,
    role: 'category',
    text_format: { decimal: ',', date_order: 'day_first' },
    position,
    confidence: 100,
  });
  const result: DetectionResult = {
    sheet_name: 'S',
    sheet_index: 0,
    area: 'A1:C4',
    header_row: 1,
    header_row_count: 1,
    columns: [column('c_1', 'text', 0), column('c_2', 'rupiah', 1), column('c_3', 'date', 2)],
    rows: [
      ['a "b", c\r\nd', 'Rp 1.500', '22/11/2026'],
      ['', 20, null],
      [null, 'abc', '2026-01-02'],
    ],
    row_numbers: [2, 3, 4],
    discarded: [],
    issues: [],
    warnings: [],
    confidence: 100,
  };
  await page.goto('/');
  const run = (request: TableRequest) =>
    page.evaluate(([r, q]) => window.harness.sheet(r, q), [result, request] as const);

  const { page: all, size } = await run({ offset: 0, limit: 10 });
  expect(size).toBeGreaterThan(0);
  expect(all).toEqual({
    total_rows: 3,
    rows: [
      {
        row_id: 'r2',
        source: 'excel',
        values: { c_1: 'a "b", c\r\nd', c_2: 1500, c_3: '2026-11-22' },
      },
      { row_id: 'r3', source: 'excel', values: { c_1: null, c_2: 20, c_3: null } },
      { row_id: 'r4', source: 'excel', values: { c_1: null, c_2: null, c_3: '2026-01-02' } },
    ],
  });
  const sorted = await run({ offset: 1, limit: 1, sort: { column: 'c_3', direction: 'asc' } });
  expect(sorted.page.rows.map((r) => r.row_id)).toEqual(['r2']);
  expect(await violations(page)).toEqual([]);
});

test('write, read, and compute Parquet without violating CSP or leaving the origin', async ({
  page,
}) => {
  const response = await page.goto('/');
  const csp = response?.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com;");
  expect(csp).toContain("connect-src 'self' blob: http://127.0.0.1:54321;");
  expect(csp).not.toContain("'unsafe-eval'");

  await mainFlow(page);
  expect(outgoing).toEqual([]);
  expect(await violations(page)).toEqual([]);
});

// In WebKit, violations inside a worker are not visible. The page without CSP closes that gap:
// requests that should have been blocked will show up here.
test('even without CSP, no request leaves the origin', async ({ page }) => {
  expect((await page.goto('/no-csp/'))?.headers()).not.toHaveProperty('content-security-policy');
  await mainFlow(page);
  expect(outgoing).toEqual([]);
});

async function mainFlow(page: Page): Promise<void> {
  expect(await load(page)).toEqual({ ms: expect.any(Number) });
  expect(await page.evaluate(() => window.harness.versions())).toEqual([
    { engine: assets.engineVersion, parquet: assets.engineVersion, mode: 'REPOSITORY' },
  ]);

  const content = `SELECT * FROM (VALUES
    (DATE '2026-11-01', 1500000, 2, 'Depok'),
    (DATE '2026-11-30', 2500000, 3, NULL),
    (DATE '2026-12-01', NULL,    0, 'Depok'),
    (DATE '2026-12-12', 750000,  0, 'Bogor')
  ) t(sale_date, "Total (Rp)", qty, "a""b")`;
  const sql = `
    SELECT strftime(date_trunc('month', sale_date), '%Y-%m') AS month,
           sum("Total (Rp)")::DOUBLE AS total,
           sum("Total (Rp)")::DOUBLE / nullif(sum(qty), 0)::DOUBLE AS ratio,
           count("a""b")::INTEGER AS filled
    FROM 'read.parquet' WHERE "Total (Rp)" IS NULL OR "Total (Rp)" > ?
    GROUP BY 1 ORDER BY 1`;
  expect(await roundTrip(page, content, sql, [1_000_000])).toEqual({
    marker: 'PAR1PAR1',
    size: expect.any(Number),
    writeMs: expect.any(Number),
    queryMs: expect.any(Number),
    rows: [
      { month: '2026-11', total: 4_000_000, ratio: 800_000, filled: 1 },
      { month: '2026-12', total: null, ratio: null, filled: 1 },
    ],
  });

  const summary = `SELECT count(*)::INTEGER AS n, sum(x)::DOUBLE AS total FROM 'read.parquet'`;
  const empty = await roundTrip(page, 'SELECT 1 AS x WHERE false', summary);
  expect(empty.rows).toEqual([{ n: 0, total: null }]);
  const one = await roundTrip(page, 'SELECT 7 AS x', summary);
  expect(one.rows).toEqual([{ n: 1, total: 7 }]);
}

test('a new file with the same name does not mix with old content', async ({ page }) => {
  await page.goto('/');
  await load(page);
  const totalSql = `SELECT sum(x)::DOUBLE AS n FROM 'read.parquet'`;
  const count = async (content: string) => (await roundTrip(page, content, totalSql)).rows;
  // The first two are exactly the same size, so file size cannot tell them apart.
  expect(await count('SELECT 7 AS x')).toEqual([{ n: 7 }]);
  expect(await count('SELECT 9 AS x')).toEqual([{ n: 9 }]);
  expect(await count('SELECT i AS x FROM range(1000) t(i)')).toEqual([{ n: 499_500 }]);
  expect(await count('SELECT i * 2 AS x FROM range(3000) t(i)')).toEqual([{ n: 8_997_000 }]);
});

test('first and second load timing', async ({ page }, info) => {
  await page.goto('/');
  const first = await load(page);
  await page.reload();
  const second = await load(page);
  expect(second).toEqual({ ms: expect.any(Number) });
  const data = await page.evaluate(() =>
    window.harness.roundTrip(
      `SELECT i, i % 12 AS month_no, i * 1000 AS total, 'Branch ' || i % 40 AS branch
       FROM range(100000) t(i)`,
      `SELECT branch, month_no, sum(total)::DOUBLE AS n FROM 'read.parquet' GROUP BY 1, 2`,
    ),
  );
  process.stdout.write(
    `${info.project.name}: first load ${first.ms} ms, second ${second.ms} ms; ` +
      `100k rows ${data.size} bytes, write ${data.writeMs} ms, query ${data.queryMs} ms\n`,
  );
});

test('the engine is downloaded only once even when requested many times', async ({
  page,
  context,
}) => {
  const downloads: string[] = [];
  context.on('request', (r) => {
    if (/^https?:\/\/[^/]+\/duckdb/.test(r.url())) downloads.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  expect(await page.evaluate(() => window.harness.isSameInstance())).toBe(true);
  await load(page);
  expect(downloads.sort()).toEqual([
    `/duckdb-ext/${assets.engineVersion}/wasm_eh/parquet.duckdb_extension.wasm`,
    `/duckdb/${assets.packageVersion}/duckdb-eh.wasm.gz`,
  ]);
});

test.describe('download failures', () => {
  const cases = {
    'engine connection dropped': [WASM, 'drop'],
    'engine 404': [WASM, { status: 404 }],
    'engine replaced by an HTML page': [
      WASM,
      { contentType: 'text/html', body: '<!doctype html>' },
    ],
    'engine truncated': [WASM, { body: Buffer.from('1f8b0800000000000203', 'hex') }],
    'parquet connection dropped': [PARQUET, 'drop'],
    'parquet 404': [PARQUET, { status: 404 }],
    'parquet replaced by an HTML page': [
      PARQUET,
      { contentType: 'text/html', body: '<!doctype html>' },
    ],
  } as const;

  for (const [name, [address, reply]] of Object.entries(cases)) {
    test(`${name}: clear error, then can retry`, async ({ context, page }) => {
      await context.route(address, (r) => (reply === 'drop' ? r.abort() : r.fulfill({ ...reply })));
      await page.goto('/');
      expect(await load(page)).toMatchObject({ error: LOAD_ERROR });
      await context.unroute(address);
      expect(await load(page)).toEqual({ ms: expect.any(Number) });
    });
  }
});

test.describe('controls: these tests can fail', () => {
  test("without 'wasm-unsafe-eval' the engine cannot be loaded", async ({ page, browserName }) => {
    await page.goto('/no-wasm/');
    expect(await load(page)).toMatchObject({ error: LOAD_ERROR });
    if (browserName !== 'webkit') {
      expect((await violations(page)).join('\n')).toContain('script-src');
    }
  });

  test('the DuckDB worker does not exist on the server', async ({ page }) => {
    await page.goto('/no-worker/');
    expect(await load(page)).toMatchObject({ error: LOAD_ERROR });
  });

  const jsonPath = `/${assets.engineVersion}/wasm_eh/json.duckdb_extension.wasm`;
  const loadFromOutside = (page: Page) =>
    page.evaluate((address) => window.harness.loadFromOutside(address), OTHER_ORIGIN);

  test('a DuckDB worker request to another origin is blocked by CSP', async ({
    page,
    browserName,
  }) => {
    await page.goto('/');
    await load(page);
    expect(await loadFromOutside(page)).not.toBe('success');
    if (browserName !== 'webkit') {
      expect((await violations(page)).join('\n')).toContain(OTHER_ORIGIN);
    }
    expect(passed).toEqual([]);
  });

  test('without CSP, the same request gets through and is detected', async ({ page }) => {
    await page.goto('/no-csp/');
    await load(page);
    await loadFromOutside(page);
    expect(passed).toEqual([jsonPath]);
    expect(outgoing).toEqual([`${OTHER_ORIGIN}${jsonPath}`]);
  });
});
