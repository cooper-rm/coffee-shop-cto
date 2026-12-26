// An in-memory stand-in for Drizzle: the same chain (select → from → where → orderBy → limit), awaited for rows.
export type Row = Record<string, unknown>;
export type Col = {
  name: string; type: string; key: string; tableName: string; isNotNull: boolean; isPrimary: boolean; ref?: () => Col;
  notNull(): Col; primaryKey(): Col; references(ref: () => Col): Col;
};
const column = (type: string) => (name: string): Col => {
  const c: Col = {
    name, type, key: "", tableName: "", isNotNull: false, isPrimary: false,
    notNull() { c.isNotNull = true; return c; },
    primaryKey() { c.isPrimary = true; return c; },
    references(ref) { c.ref = ref; return c; },
  };
  return c;
};
export const uuid = column("uuid");
export const text = column("text");
export const integer = column("integer");
export const bigint = column("bigint");
export const numeric = column("numeric");
export const boolean = column("boolean");
export const timestamp = column("timestamp");
export const jsonb = column("jsonb");

export type AnyTable = { $name: string; $rows: Row[]; $rls: boolean };
export type Table<C extends Record<string, Col>> = C & AnyTable & { enableRLS(): Table<C> };
export function pgTable<C extends Record<string, Col>>(name: string, cols: C): Table<C> {
  for (const [key, c] of Object.entries(cols)) { c.key = key; c.tableName = name; }
  const t = { ...cols, $name: name, $rows: [] as Row[], $rls: false, enableRLS() { t.$rls = true; return t; } } as Table<C>;
  return t;
}

export type Pred = (row: Row) => boolean;
type Order = { col: Col; dir: 1 | -1 };
export const eq = (col: Col, value: unknown): Pred => (row) => row[col.key] === value;
export const isNull = (col: Col): Pred => (row) => row[col.key] == null;
export const and = (...preds: Pred[]): Pred => (row) => preds.every((p) => p(row));
export const asc = (col: Col): Order => ({ col, dir: 1 });
export const desc = (col: Col): Order => ({ col, dir: -1 });

class Select implements PromiseLike<Row[]> {
  private table: AnyTable | null = null;
  private pred: Pred = () => true;
  private order: Order[] = [];
  private max = Number.POSITIVE_INFINITY;
  from(table: AnyTable): this { this.table = table; return this; }
  where(pred: Pred): this { this.pred = pred; return this; }
  orderBy(...order: Order[]): this { this.order = order; return this; }
  limit(n: number): this { this.max = n; return this; }
  private rows(): Row[] {
    const cmp = (a: Row, b: Row): number => {
      for (const { col, dir } of this.order) {
        const x = a[col.key] as number | string, y = b[col.key] as number | string;
        if (x !== y) return (x < y ? -1 : 1) * dir;
      }
      return 0;
    };
    return (this.table?.$rows ?? []).filter(this.pred).sort(cmp).slice(0, this.max).map((r) => ({ ...r }));
  }
  then<A = Row[], B = never>(ok?: ((rows: Row[]) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return Promise.resolve(this.rows()).then(ok, fail);
  }
}

export const db = {
  select: (): Select => new Select(),
  $count: async (table: AnyTable, pred: Pred = () => true): Promise<number> => table.$rows.filter(pred).length,
  insert: (table: AnyTable) => ({ values: async (values: Row | Row[]): Promise<Row[]> => { const rows = [values].flat().map((r) => ({ ...r })); table.$rows.push(...rows); return rows; } }),
  update: (table: AnyTable) => ({
    set: (values: Row) => ({ where: async (pred: Pred): Promise<Row[]> => { const hit = table.$rows.filter(pred); for (const r of hit) Object.assign(r, values); return hit; } }),
  }),
  delete: (table: AnyTable) => ({
    where: async (pred: Pred): Promise<number> => { const keep = table.$rows.filter((r) => !pred(r)); const n = table.$rows.length - keep.length; table.$rows.splice(0, table.$rows.length, ...keep); return n; },
  }),
};
