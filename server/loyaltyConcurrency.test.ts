import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';

const exec = promisify(execFile);
const DB = 'loyalty_b1_test';

async function psql(sql: string, db = DB) {
  const { stdout } = await exec('psql', ['-d', db, '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', sql], { maxBuffer: 8_000_000 });
  return stdout.trim();
}
async function psqlFile(file: string, db = DB) {
  await exec('psql', ['-d', db, '-v', 'ON_ERROR_STOP=1', '-f', file], { maxBuffer: 8_000_000 });
}

const cid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const cust = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const prod = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const describePg = process.env.SKIP_PG_TESTS === '1' ? describe.skip : describe;

describePg('fidelización B1 contra Postgres local', () => {
  beforeAll(async () => {
    await exec('dropdb', ['--if-exists', DB]).catch(() => {});
    await exec('createdb', [DB]);
    await psql(`
      DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;
      CREATE TABLE public.companies (id uuid PRIMARY KEY, name text NOT NULL, slug text UNIQUE NOT NULL);
      CREATE TABLE public.products (
        id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES public.companies(id),
        name text NOT NULL, price numeric NOT NULL, sale_price numeric
      );
      CREATE TABLE public.orders (
        id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES public.companies(id),
        customer_name text NOT NULL, customer_phone text, items jsonb NOT NULL DEFAULT '[]'::jsonb,
        subtotal numeric NOT NULL, discount numeric NOT NULL DEFAULT 0, tax numeric NOT NULL DEFAULT 0,
        total numeric NOT NULL, status text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.wallet_passes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id uuid NOT NULL REFERENCES public.companies(id),
        customer_id uuid NOT NULL,
        object_id text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (customer_id)
      );
    `);
    await psqlFile('supabase/migrations/20261206000000_loyalty_b1_integrity.sql');
    await psqlFile('supabase/migrations/20261206000100_loyalty_b1_unique_indexes.sql');
    await psql(`
      INSERT INTO companies (id, name, slug) VALUES ('${cid}', 'Pilot', 'pilot');
      INSERT INTO products (id, company_id, name, price, sale_price) VALUES ('${prod}', '${cid}', 'Cafe', 40, 50);
      INSERT INTO loyalty_settings (company_id, enabled, points_per_sol, tiers)
      VALUES ('${cid}', true, 1, '[{"name":"Bronce","min":0,"benefitPct":0}]'::jsonb);
      INSERT INTO loyalty_customers (id, company_id, phone, points, lifetime_points)
      VALUES ('${cust}', '${cid}', '987654321', 0, 0);
    `);
  }, 60_000);

  afterAll(async () => {
    await exec('dropdb', ['--if-exists', DB]).catch(() => {});
  });

  it('la migración aplica y anon no lee loyalty_customers', async () => {
    const tables = await psql(`SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('loyalty_redemptions','loyalty_coupon_holds','loyalty_outbox')`);
    expect(tables).toBe('3');
    const phoneKey = await psql(`SELECT count(*) FROM pg_constraint WHERE conrelid = 'public.loyalty_customers'::regclass AND contype = 'u'`);
    expect(Number(phoneKey)).toBeGreaterThan(0);
    const later = await psql(`SELECT count(*) FROM pg_indexes WHERE indexname IN ('loyalty_tx_order_reason_uidx','loyalty_coupons_company_code_uidx','orders_order_code_uidx','loyalty_challenge_once_uidx','wallet_passes_object_id_uidx')`);
    expect(later).toBe('5');
    await expect(psql(`SET ROLE anon; SELECT count(*) FROM loyalty_customers`)).rejects.toThrow(/permission denied/i);
  });

  it('dos confirmaciones simultáneas del mismo pedido otorgan los puntos una vez', async () => {
    const oid = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    await psql(`INSERT INTO orders (id, company_id, customer_name, items, subtotal, discount, total, status, loyalty_phone)
      VALUES ('${oid}', '${cid}', 'Ana', '[{"productId":"${prod}","qty":2,"price":999}]'::jsonb, 999, 0, 999, 'Pagado', '987654321')`);
    const [a, b] = await Promise.all([
      psql(`SELECT loyalty_confirm_order('${oid}'::uuid)->>'kind'`),
      psql(`SELECT loyalty_confirm_order('${oid}'::uuid)->>'kind'`),
    ]);
    expect([a, b].sort()).toEqual(['confirmed', 'duplicate']);
    expect(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`)).toBe('100');
    expect(await psql(`SELECT count(*) FROM loyalty_transactions WHERE order_id = '${oid}' AND reason = 'compra'`)).toBe('1');
    expect(await psql(`SELECT loyalty_status FROM orders WHERE id = '${oid}'`)).toBe('otorgado');
    expect(await psql(`SELECT total FROM orders WHERE id = '${oid}'`)).toBe('999');
  });

  it('dos compras distintas simultáneas no se pisan el saldo', async () => {
    const o1 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const o2 = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    await psql(`
      INSERT INTO orders (id, company_id, customer_name, items, subtotal, discount, total, status, loyalty_phone) VALUES
      ('${o1}', '${cid}', 'Ana', '[{"qty":1,"price":30}]'::jsonb, 30, 0, 30, 'Pagado', '987654321'),
      ('${o2}', '${cid}', 'Ana', '[{"qty":1,"price":20}]'::jsonb, 20, 0, 20, 'Entregado', '987654321');
    `);
    await Promise.all([
      psql(`SELECT loyalty_confirm_order('${o1}'::uuid)->>'kind'`),
      psql(`SELECT loyalty_confirm_order('${o2}'::uuid)->>'kind'`),
    ]);
    expect(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`)).toBe('150');
    expect(await psql(`SELECT count(*) FROM loyalty_transactions WHERE customer_id = '${cust}' AND reason = 'compra'`)).toBe('3');
  });

  it('dos canjes simultáneos no gastan el mismo saldo; cancelar libera', async () => {
    await psql(`SELECT loyalty_apply_points('${cid}'::uuid, '${cust}'::uuid, 80, 'ajuste:seed', NULL, 'seed-80', 'strict', false)->>'points'`);
    const before = Number(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`));
    const r1 = '12121212-1212-4121-8121-121212121212';
    const r2 = '13131313-1313-4131-8131-131313131313';
    const [a, b] = await Promise.all([
      psql(`SELECT loyalty_reserve_redemption('${cid}'::uuid, '${cust}'::uuid, '${r1}'::uuid, NULL, ${before})->>'kind'`),
      psql(`SELECT loyalty_reserve_redemption('${cid}'::uuid, '${cust}'::uuid, '${r2}'::uuid, NULL, ${before})->>'kind'`),
    ]);
    expect([a, b].sort()).toEqual(['applied', 'insufficient']);
    expect(Number(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`))).toBe(0);
    expect(await psql(`SELECT loyalty_release_order('${r1}'::uuid)->>'kind'`)).toBe('released');
    expect(Number(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`))).toBe(before);
    expect(await psql(`SELECT status FROM loyalty_redemptions WHERE order_id = '${r1}'`)).toBe('liberado');
  });

  it('el cupón se reserva sin consumir y se devuelve al cancelar', async () => {
    const coupon = '14141414-1414-4141-8141-141414141414';
    const h1 = '15151515-1515-4151-8151-151515151515';
    const h2 = '16161616-1616-4161-8161-161616161616';
    await psql(`INSERT INTO loyalty_coupons (id, company_id, code, discount_type, value, usage_limit, used_count, reserved_count, active)
      VALUES ('${coupon}', '${cid}', 'SOLO1', 'percentage', 10, 1, 0, 0, true)`);
    expect(await psql(`SELECT loyalty_reserve_coupon('${cid}'::uuid, '${coupon}'::uuid, '${h1}'::uuid, '${cust}'::uuid)->>'kind'`)).toBe('applied');
    expect(await psql(`SELECT used_count || ',' || reserved_count FROM loyalty_coupons WHERE id = '${coupon}'`)).toBe('0,1');
    expect(await psql(`SELECT loyalty_reserve_coupon('${cid}'::uuid, '${coupon}'::uuid, '${h2}'::uuid, '${cust}'::uuid)->>'kind'`)).toBe('exhausted');
    expect(await psql(`SELECT loyalty_release_order('${h1}'::uuid)->>'kind'`)).toBe('released');
    expect(await psql(`SELECT used_count || ',' || reserved_count FROM loyalty_coupons WHERE id = '${coupon}'`)).toBe('0,0');
    expect(await psql(`SELECT loyalty_reserve_coupon('${cid}'::uuid, '${coupon}'::uuid, '${h2}'::uuid, '${cust}'::uuid)->>'kind'`)).toBe('applied');
  });

  it('confirmar el pedido consume el cupón reservado y no cambia el importe', async () => {
    const oid = '16161616-1616-4161-8161-161616161616';
    const coupon = '14141414-1414-4141-8141-141414141414';
    await psql(`INSERT INTO orders (id, company_id, customer_name, items, subtotal, discount, total, status, loyalty_phone)
      VALUES ('${oid}', '${cid}', 'Ana', '[{"qty":1,"price":10}]'::jsonb, 10, 0, 10, 'Pagado', '987654321')`);
    const pointsBefore = await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`);
    expect(await psql(`SELECT loyalty_confirm_order('${oid}'::uuid)->>'couponConfirmed'`)).toBe('true');
    expect(await psql(`SELECT total FROM orders WHERE id = '${oid}'`)).toBe('10');
    expect(await psql(`SELECT used_count::text FROM loyalty_coupons WHERE id = '${coupon}'`)).toBe('1');
    expect(Number(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`))).toBe(Number(pointsBefore) + 10);
  });

  it('un rollback deja el pedido sin otorgar y el reintento suma una vez', async () => {
    const oid = '18181818-1818-4181-8181-181818181818';
    await psql(`INSERT INTO orders (id, company_id, customer_name, items, subtotal, discount, total, status, loyalty_phone)
      VALUES ('${oid}', '${cid}', 'Ana', '[{"qty":1,"price":7}]'::jsonb, 7, 0, 7, 'Pagado', '987654321')`);
    const before = await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`);
    await psql(`BEGIN; SELECT loyalty_confirm_order('${oid}'::uuid); ROLLBACK;`);
    expect(await psql(`SELECT loyalty_status IS NULL FROM orders WHERE id = '${oid}'`)).toBe('t');
    expect(await psql(`SELECT points FROM loyalty_customers WHERE id = '${cust}'`)).toBe(before);
    expect(await psql(`SELECT loyalty_confirm_order('${oid}'::uuid)->>'pointsGranted'`)).toBe('7');
    expect(await psql(`SELECT loyalty_confirm_order('${oid}'::uuid)->>'kind'`)).toBe('duplicate');
    expect(await psql(`SELECT count(*) FROM loyalty_transactions WHERE order_id = '${oid}' AND reason = 'compra'`)).toBe('1');
  });

  it('dos cumpleaños simultáneos emiten un solo cupón', async () => {
    const other = '19191919-1919-4191-8191-191919191919';
    await psql(`INSERT INTO loyalty_customers (id, company_id, phone, points, lifetime_points, birthday)
      VALUES ('${other}', '${cid}', '912345678', 0, 0, CURRENT_DATE)`);
    const [a, b] = await Promise.all([
      psql(`SELECT loyalty_claim_birthday('${cid}'::uuid, '${other}'::uuid, '2030', 'CUMPLEA', 'percentage', 10, 15)->>'kind'`),
      psql(`SELECT loyalty_claim_birthday('${cid}'::uuid, '${other}'::uuid, '2030', 'CUMPLEB', 'percentage', 10, 15)->>'kind'`),
    ]);
    expect([a, b].sort()).toEqual(['applied', 'duplicate']);
    expect(await psql(`SELECT count(*) FROM loyalty_coupons WHERE customer_id = '${other}' AND auto = 'cumpleanos'`)).toBe('1');
    expect(await psql(`SELECT birthday_coupon_year FROM loyalty_customers WHERE id = '${other}'`)).toBe('2030');
  });

  it('la cola queda en pending', async () => {
    expect(Number(await psql(`SELECT count(*) FROM loyalty_outbox`))).toBeGreaterThan(0);
    expect(await psql(`SELECT count(*) FROM loyalty_outbox WHERE status <> 'pending'`)).toBe('0');
  });

  it('el delta que cruza cero se recorta', async () => {
    const id = '1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a';
    await psql(`INSERT INTO loyalty_customers (id, company_id, phone, points, lifetime_points) VALUES ('${id}', '${cid}', '900000001', 4, 4)`);
    expect(await psql(`SELECT loyalty_apply_points('${cid}'::uuid, '${id}'::uuid, -10, 'ajuste:manual', NULL, NULL, 'clamp', false)->>'applied'`)).toBe('-4');
    expect(await psql(`SELECT points FROM loyalty_customers WHERE id = '${id}'`)).toBe('0');
    expect(await psql(`SELECT delta FROM loyalty_transactions WHERE customer_id = '${id}'`)).toBe('-4');
  });
});
