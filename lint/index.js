// The Coffee Shop 10 as lint rules. Each rule id is listed in ../rules.json under
// the rule it checks, and each has a planted violation in ../fixtures/violations
// that test/canary.test.mjs proves it catches.
import path from "node:path";
import tseslint from "typescript-eslint";

const rule = (description, create, schema = []) => ({
  meta: { type: "problem", docs: { description }, schema, messages: { m: "{{msg}}" } },
  create,
});
const report = (ctx, node, msg) => ctx.report({ node, messageId: "m", data: { msg } });
const base = (ctx) => path.basename(ctx.filename);

// The whole a.b().c().d() chain a node sits in, from its outermost call.
function outerChain(node) {
  let n = node;
  while (
    (n.parent?.type === "MemberExpression" && n.parent.object === n) ||
    (n.parent?.type === "CallExpression" && n.parent.callee === n)
  ) n = n.parent;
  return n;
}
function chainNames(node) {
  const names = [];
  for (let n = node; n; ) {
    if (n.type === "CallExpression") n = n.callee;
    else if (n.type === "MemberExpression") { if (n.property.name) names.push(n.property.name); n = n.object; }
    else { if (n.type === "Identifier") names.push(n.name); n = null; }
  }
  return names;
}
// The innermost call of a column chain: uuid("x").notNull().references(...) → uuid("x").
function rootCall(node) {
  let n = node, call = null;
  while (n) {
    if (n.type === "CallExpression") { call = n; n = n.callee; }
    else if (n.type === "MemberExpression") n = n.object;
    else n = null;
  }
  return call;
}

// Each column of a pgTable("name", { ... }, extras?) call, with its name and chain.
function forEachColumn(node, fn) {
  if (node.callee.type !== "Identifier" || node.callee.name !== "pgTable") return;
  const cols = node.arguments[1];
  if (cols?.type !== "ObjectExpression") return;
  for (const p of cols.properties) {
    if (p.type !== "Property" || !p.value) continue;
    const root = rootCall(p.value);
    if (!root || root.callee.type !== "Identifier") continue;
    const arg = root.arguments[0];
    const name = arg?.type === "Literal" && typeof arg.value === "string" ? arg.value : (p.key.name ?? p.key.value);
    fn({ prop: p, key: p.key.name ?? p.key.value, name, type: root.callee.name, names: chainNames(p.value) });
  }
}

const rules = {
  // 2 · Simple, small and scoped
  "no-recursion": rule("A function never calls itself; use a loop.", (ctx) => {
    const stack = [];
    const enter = (node) => {
      const name = node.id?.name ?? (node.parent?.type === "VariableDeclarator" ? node.parent.id.name : null);
      stack.push(name);
    };
    return {
      FunctionDeclaration: enter, FunctionExpression: enter, ArrowFunctionExpression: enter,
      "FunctionDeclaration:exit": () => stack.pop(), "FunctionExpression:exit": () => stack.pop(), "ArrowFunctionExpression:exit": () => stack.pop(),
      CallExpression(node) {
        const name = stack.at(-1);
        if (name && node.callee.type === "Identifier" && node.callee.name === name) report(ctx, node, `${name} calls itself (rule 2): use a loop.`);
      },
    };
  }),
  "no-module-let": rule("No mutable state at module level.", (ctx) => ({
    "Program > VariableDeclaration, Program > ExportNamedDeclaration > VariableDeclaration"(node) {
      if (node.kind !== "const") report(ctx, node, `Module-level \`${node.kind}\` (rule 2): keep state in the smallest scope.`);
    },
  })),
  "no-barrel": rule("No index files that only re-export.", (ctx) => ({
    Program(node) {
      if (!/^index\.[cm]?[jt]sx?$/.test(base(ctx)) || node.body.length === 0) return;
      const reexport = (s) => s.type === "ExportAllDeclaration" || (s.type === "ExportNamedDeclaration" && s.source);
      if (node.body.every(reexport)) report(ctx, node, "Barrel file (rule 2): import from the module itself.");
    },
  })),

  // 3 · Everything is bounded
  "no-polling": rule("Nothing polls or loops forever.", (ctx) => ({
    CallExpression(node) {
      const c = node.callee;
      if ((c.type === "Identifier" && c.name === "setInterval") || (c.type === "MemberExpression" && c.property.name === "setInterval"))
        report(ctx, node, "setInterval (rule 3): push changes instead of polling.");
    },
    WhileStatement(node) { if (node.test.type === "Literal" && node.test.value === true) report(ctx, node, "while (true) (rule 3): give the loop a bound."); },
    ForStatement(node) { if (!node.test) report(ctx, node, "for (;;) (rule 3): give the loop a bound."); },
  })),
  "query-needs-limit": rule("Every list query has a limit.", (ctx) => ({
    CallExpression(node) {
      if (node.callee.type !== "MemberExpression") return;
      const p = node.callee.property.name;
      if (p === "from") {
        const top = outerChain(node);
        const names = chainNames(top);
        if (names.some((n) => /^select/.test(n)) && !names.includes("limit")) report(ctx, top, "Query with no .limit() (rule 3): every list has a bound.");
      }
      if (p === "findMany") {
        const opts = node.arguments[0];
        const has = opts?.type === "ObjectExpression" && opts.properties.some((q) => q.key?.name === "limit");
        if (!has) report(ctx, node, "findMany with no limit (rule 3): every list has a bound.");
      }
    },
  })),
  "fetch-needs-timeout": rule("Every outside call has a timeout.", (ctx) => ({
    CallExpression(node) {
      if (node.callee.type !== "Identifier" || node.callee.name !== "fetch") return;
      const opts = node.arguments[1];
      if (!opts) return report(ctx, node, "fetch with no signal (rule 3): pass AbortSignal.timeout(ms).");
      if (opts.type === "ObjectExpression" && !opts.properties.some((q) => q.type === "SpreadElement" || q.key?.name === "signal"))
        report(ctx, node, "fetch with no signal (rule 3): pass AbortSignal.timeout(ms).");
    },
  })),

  // 5 · The data model is entities and relationships
  "fk-for-id-columns": rule("Every *_id column is a foreign key.", (ctx) => {
    const allow = new Set(ctx.options[0]?.allow ?? []);
    return {
      CallExpression(node) {
        const extras = node.arguments[2] ? ctx.sourceCode.getText(node.arguments[2]) : "";
        forEachColumn(node, (c) => {
          if (!/(_id|Id)$/.test(c.name) || c.name === "id" || allow.has(c.name)) return;
          if (c.names.includes("references")) return;
          if (/foreignKey/.test(extras) && new RegExp(`\\.${c.key}\\b`).test(extras)) return;
          report(ctx, c.prop, `${c.name} has no foreign key (rule 5): add .references().`);
        });
      },
    };
  }, [{ type: "object", properties: { allow: { type: "array", items: { type: "string" } } }, additionalProperties: false }]),
  "money-in-cents": rule("Money columns are integer cents.", (ctx) => ({
    CallExpression(node) {
      forEachColumn(node, (c) => {
        const money = /(amount|price|cost|total|fee|balance|cents)/i.test(c.name);
        if (!money) return;
        const ok = /cents/i.test(c.name) && /^(integer|bigint)$/.test(c.type);
        if (!ok) report(ctx, c.prop, `${c.name} looks like money (rule 5): store integer cents in a *_cents integer column.`);
      });
    },
  })),
  "no-json-columns": rule("No JSON columns standing in for entities.", (ctx) => {
    const allow = new Set(ctx.options[0]?.allow ?? []);
    return {
      CallExpression(node) {
        forEachColumn(node, (c) => {
          if (/^jsonb?$/.test(c.type) && !allow.has(c.name)) report(ctx, c.prop, `${c.name} is JSON (rule 5): make it a table or columns.`);
        });
      },
    };
  }, [{ type: "object", properties: { allow: { type: "array", items: { type: "string" } } }, additionalProperties: false }]),
  "table-enables-rls": rule("Every table enables row-level security.", (ctx) => ({
    CallExpression(node) {
      if (node.callee.type !== "Identifier" || node.callee.name !== "pgTable") return;
      const p = node.parent;
      if (!(p.type === "MemberExpression" && p.object === node && p.property.name === "enableRLS"))
        report(ctx, node, "Table without .enableRLS() (rule 5).");
    },
  })),
  "no-hard-delete": rule("Archive, never hard-delete.", (ctx) => {
    const dbs = new Set(ctx.options[0]?.db ?? ["db", "tx"]);
    return {
      CallExpression(node) {
        const c = node.callee;
        if (c.type === "MemberExpression" && c.property.name === "delete" && c.object.type === "Identifier" && dbs.has(c.object.name))
          report(ctx, node, "Hard delete (rule 5): archive instead.");
      },
    };
  }, [{ type: "object", properties: { db: { type: "array", items: { type: "string" } } }, additionalProperties: false }]),

  // 6 · Access and writes go one way, on the server
  "server-action-wrapped": rule("Server actions are built with the wrapper, never bare functions.", (ctx) => {
    let server = false;
    const bare = (n) => n && (n.type === "FunctionDeclaration" || n.type === "ArrowFunctionExpression" || n.type === "FunctionExpression");
    return {
      Program(node) { server = node.body.some((s) => s.type === "ExpressionStatement" && s.directive === "use server"); },
      ExportNamedDeclaration(node) {
        if (!server || !node.declaration) return;
        const d = node.declaration;
        if (bare(d)) return report(ctx, d, "Bare server action (rule 6): build it with the action wrapper.");
        if (d.type === "VariableDeclaration") for (const v of d.declarations) if (bare(v.init)) report(ctx, v, "Bare server action (rule 6): build it with the action wrapper.");
      },
      ExportDefaultDeclaration(node) { if (server && bare(node.declaration)) report(ctx, node, "Bare server action (rule 6): build it with the action wrapper."); },
    };
  }),
  "no-inline-role-check": rule("Role checks come from the one roles module.", (ctx) => ({
    BinaryExpression(node) {
      if (!["===", "!==", "==", "!="].includes(node.operator)) return;
      const role = (n) => n.type === "MemberExpression" && n.property.name === "role";
      const str = (n) => n.type === "Literal" && typeof n.value === "string";
      if ((role(node.left) && str(node.right)) || (role(node.right) && str(node.left)))
        report(ctx, node, "Inline role check (rule 6): use the roles module.");
    },
  })),

  // 7 · A click shows the next screen in ≤ 100 ms
  "no-async-page": rule("Pages and layouts wait only on the address and who is looking.", (ctx) => {
    if (!/^(page|layout)\.[jt]sx?$/.test(base(ctx))) return {};
    const allow = new Set(["params", "searchParams", ...(ctx.options[0]?.allow ?? [])]);
    const awaited = (n) => (n.type === "Identifier" ? n.name : n.type === "MemberExpression" ? n.property.name : n.type === "CallExpression" ? awaited(n.callee) : null);
    // Promise.all([a, b]) waits on a and b.
    const waits = (n) => (n.type === "CallExpression" && awaited(n) === "all" && n.arguments[0]?.type === "ArrayExpression" ? n.arguments[0].elements : [n]);
    // The function an await sits in is the page itself, not one of its streamed sections.
    const inPage = (n) => {
      let fn = n.parent;
      while (fn && !/Function/.test(fn.type)) fn = fn.parent;
      if (!fn) return true;
      if (fn.parent.type === "ExportDefaultDeclaration") return true;
      const name = fn.type === "FunctionDeclaration" ? fn.id.name : fn.parent.type === "VariableDeclarator" ? fn.parent.id.name : null;
      return ctx.sourceCode.ast.body.some((s) => s.type === "ExportDefaultDeclaration" && s.declaration.type === "Identifier" && s.declaration.name === name);
    };
    return {
      AwaitExpression(node) {
        if (!inPage(node)) return;
        for (const w of waits(node.argument)) if (w && !allow.has(awaited(w)))
          report(ctx, w, `${base(ctx)} waits on ${ctx.sourceCode.getText(w).slice(0, 40)} (rule 7): await data inside a <Suspense> section.`);
      },
    };
  }, [{ type: "object", properties: { allow: { type: "array", items: { type: "string" } } }, additionalProperties: false }]),
  "no-loading-file": rule("A loading file draws the page's own frame, never a separate skeleton.", (ctx) => {
    if (!/^loading\.[jt]sx?$/.test(base(ctx))) return {};
    const own = new Set(); // what it imports or passes on
    let drawn = false;
    const skeleton = (name) => /skeleton|spinner/i.test(name);
    const bad = (node) => report(ctx, node, "loading file (rule 7): draw the page's own frame with no data, not a separate skeleton.");
    return {
      ImportDeclaration(node) { for (const s of node.specifiers) own.add(s.local.name); },
      ExportNamedDeclaration(node) { if (node.source && node.specifiers.some((s) => s.exported.name === "default" && !skeleton(s.local.name))) drawn = true; },
      ExportDefaultDeclaration(node) { if (node.declaration.type === "Identifier" && own.has(node.declaration.name) && !skeleton(node.declaration.name)) drawn = true; },
      JSXOpeningElement(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
        if (skeleton(name)) bad(node);
        else if (own.has(name)) drawn = true;
      },
      "Program:exit"(node) { if (!drawn) bad(node); },
    };
  }),

  // 8 · A save shows in ≤ 50 ms and redraws only what it touched
  // { paths: true }: a project whose reads aren't tagged yet may still name the page's path. Take it off once they are.
  "no-route-refresh": rule("Saves expire their tags, never refresh the page.", (ctx) => ({
    CallExpression(node) {
      const c = node.callee;
      if (c.type === "Identifier" && c.name === "revalidatePath" && !ctx.options[0]?.paths) return report(ctx, node, "revalidatePath (rule 8): expire the save's tags with updateTag.");
      if (c.type === "MemberExpression" && c.property.name === "refresh") {
        const o = c.object;
        if ((o.type === "Identifier" && o.name === "router") || (o.type === "CallExpression" && o.callee.name === "useRouter"))
          report(ctx, node, "router.refresh() (rule 8): redraw only what the save touched.");
      }
    },
  }), [{ type: "object", properties: { paths: { type: "boolean" } }, additionalProperties: false }]),
};

const plugin = { meta: { name: "coffee-shop-cto" }, rules };

// Everything on, as errors. A project turns a rule down only with a dated,
// shrinking allowlist (rule 10).
plugin.configs = {
  recommended: [
    {
      files: ["**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}"],
      languageOptions: { parser: tseslint.parser, parserOptions: { projectService: true, ecmaFeatures: { jsx: true } } },
      plugins: { coffee: plugin, "@typescript-eslint": tseslint.plugin },
      linterOptions: { reportUnusedDisableDirectives: "error" },
      rules: {
        // 2
        "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
        complexity: ["error", 10],
        "max-depth": ["error", 3],
        "coffee/no-recursion": "error",
        "coffee/no-module-let": "error",
        "coffee/no-barrel": "error",
        // 3
        "coffee/no-polling": "error",
        "coffee/query-needs-limit": "error",
        "coffee/fetch-needs-timeout": "error",
        // 4
        "@typescript-eslint/no-floating-promises": "error",
        "@typescript-eslint/no-misused-promises": "error",
        "@typescript-eslint/switch-exhaustiveness-check": "error",
        // 5
        "coffee/fk-for-id-columns": "error",
        "coffee/money-in-cents": "error",
        "coffee/no-json-columns": "error",
        "coffee/table-enables-rls": "error",
        "coffee/no-hard-delete": "error",
        // 6
        "coffee/server-action-wrapped": "error",
        "coffee/no-inline-role-check": "error",
        // 7
        "coffee/no-async-page": "error",
        "coffee/no-loading-file": "error",
        // 8
        "coffee/no-route-refresh": "error",
      },
    },
  ],
};

export default plugin;
