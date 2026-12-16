/* ============================================================
   ChimPy — a small, safe Python subset interpreter.

   It exists so Python studio lessons can show real output offline.
   It never touches the network, the DOM, or eval(). Supported:
   values, f-strings, arithmetic, comparisons, if/elif/else,
   for/range, while, functions with defaults, lists, dicts, classes,
   methods, __init__, __str__, and the builtins the lessons use.
   ============================================================ */
(function () {
  const MAX_STEPS = 20000;

  class PyError extends Error {
    constructor(message, line) {
      super(message);
      this.line = line || 0;
    }
  }

  function tokenizeLine(text, lineNo) {
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === " " || ch === "\t") { i += 1; continue; }
      if (ch === "#") break;
      // strings, including f-strings
      const two = text.slice(i, i + 2);
      if (ch === '"' || ch === "'" || two === 'f"' || two === "f'") {
        let isF = two[0] === "f";
        let quote = isF ? text[i + 1] : ch;
        let j = i + (isF ? 2 : 1);
        let raw = "";
        while (j < text.length) {
          if (text[j] === "\\" && j + 1 < text.length) {
            raw += text[j] + text[j + 1];
            j += 2;
            continue;
          }
          if (text[j] === quote) break;
          raw += text[j];
          j += 1;
        }
        if (j >= text.length) throw new PyError("unterminated string", lineNo);
        tokens.push({ t: "str", v: raw, f: isF, line: lineNo });
        i = j + 1;
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(text[i + 1] || ""))) {
        let j = i;
        while (j < text.length && /[0-9._]/.test(text[j])) j += 1;
        if (text[j] === "e" || text[j] === "E") {
          j += 1;
          if (text[j] === "+" || text[j] === "-") j += 1;
          while (j < text.length && /[0-9]/.test(text[j])) j += 1;
        }
        const raw = text.slice(i, j).replace(/_/g, "");
        tokens.push({ t: "num", v: Number(raw), line: lineNo });
        i = j;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let j = i + 1;
        while (j < text.length && /[A-Za-z0-9_]/.test(text[j])) j += 1;
        tokens.push({ t: "name", v: text.slice(i, j), line: lineNo });
        i = j;
        continue;
      }
      const ops = ["**", "//", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "->"];
      const op = ops.find((o) => text.startsWith(o, i));
      if (op) { tokens.push({ t: "op", v: op, line: lineNo }); i += op.length; continue; }
      if ("+-*/%<>=(),.[]{}:".includes(ch)) {
        tokens.push({ t: "op", v: ch, line: lineNo });
        i += 1;
        continue;
      }
      throw new PyError("unexpected character '" + ch + "'", lineNo);
    }
    return tokens;
  }

  function prepare(code) {
    const lines = String(code || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let pending = null;
    let depth = 0;
    lines.forEach((raw, idx) => {
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      let indent = 0;
      for (let i = 0; i < raw.length; i += 1) {
        if (raw[i] === " ") indent += 1;
        else if (raw[i] === "\t") indent += 4;
        else break;
      }
      const toks = tokenizeLine(trimmed, idx + 1);
      if (!pending) pending = { indent, text: trimmed, line: idx + 1, tokens: [] };
      pending.tokens = pending.tokens.concat(toks);
      toks.forEach((t) => {
        if (t.t === "op" && "([{".includes(t.v)) depth += 1;
        if (t.t === "op" && ")]}".includes(t.v)) depth -= 1;
      });
      if (depth <= 0) {
        out.push(pending);
        pending = null;
        depth = 0;
      }
    });
    if (pending) out.push(pending);
    return out;
  }

  function truthy(v) {
    if (v == null || v === false) return false;
    if (typeof v === "number") return v !== 0;
    if (typeof v === "string") return v.length > 0;
    if (Array.isArray(v)) return v.length > 0;
    if (v instanceof Map) return v.size > 0;
    return true;
  }

  function fmtNumber(v, spec) {
    if (!spec) return String(v);
    const m = /^\.(\d+)f$/.exec(spec);
    if (m) return Number(v).toFixed(Number(m[1]));
    if (/^d$/.test(spec)) return String(Math.trunc(v));
    const pad = /^([<>^])(\d+)$/.exec(spec);
    if (pad) {
      const s = String(v);
      const width = Number(pad[2]);
      if (pad[1] === ">") return s.padStart(width);
      if (pad[1] === "<") return s.padEnd(width);
      const left = Math.floor((width - s.length) / 2);
      return " ".repeat(Math.max(0, left)) + s + " ".repeat(Math.max(0, width - s.length - left));
    }
    return String(v);
  }

  function str(v) {
    if (v == null) return "None";
    if (v === true) return "True";
    if (v === false) return "False";
    if (typeof v === "number") return String(v);
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return "[" + v.map((x) => repr(x)).join(", ") + "]";
    if (v instanceof Map) {
      return "{" + Array.from(v.entries()).map(([k, val]) => repr(k) + ": " + repr(val)).join(", ") + "}";
    }
    if (v instanceof PyInstance) {
      const m = v.cls.methods.get("__str__");
      if (m && ACTIVE_INTERP) return str(m.call([v], new Map(), ACTIVE_INTERP));
      return "<" + v.cls.name + " object>";
    }
    return String(v);
  }

  function repr(v) {
    if (typeof v === "string") return "'" + v.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
    return str(v);
  }

  class PyInstance {
    constructor(cls) { this.cls = cls; this.attrs = new Map(); }
    get(name) {
      if (this.attrs.has(name)) return this.attrs.get(name);
      const method = this.cls.methods.get(name);
      if (method) return method.bind(this);
      throw new PyError("'" + this.cls.name + "' has no attribute '" + name + "'");
    }
    set(name, value) { this.attrs.set(name, value); }
  }

  class PyFunction {
    constructor(name, params, defaults, body, closure) {
      this.name = name;
      this.params = params;
      this.defaults = defaults || [];
      this.body = body;
      this.closure = closure;
    }
    bind(self) {
      const selfFn = this;
      return {
        call(args, kwargs, interp) {
          const local = new Map(selfFn.closure);
          local.set("self", self);
          const callArgs = self ? [self].concat(args) : args;
          selfFn.params.forEach((p, i) => {
            if (callArgs[i] !== undefined) local.set(p, callArgs[i]);
            else if (selfFn.defaults[i] !== undefined) local.set(p, selfFn.defaults[i]);
            else if (kwargs && kwargs.has(p)) local.set(p, kwargs.get(p));
            else throw new PyError("missing argument '" + p + "'");
          });
          if (kwargs) kwargs.forEach((v, k) => { if (k !== "self") local.set(k, v); });
          try {
            interp.execBlock(selfFn.body, 0, local);
          } catch (e) {
            if (e instanceof ReturnSignal) return e.value;
            throw e;
          }
          return null;
        },
      };
    }
    call(args, kwargs, interp) { return this.bind(null).call(args, kwargs, interp); }
  }

  class ReturnSignal { constructor(value) { this.value = value; } }
  let ACTIVE_INTERP = null;

  // ------------------------------------------------------------ expressions
  class Parser {
    constructor(tokens, interp) { this.toks = tokens; this.i = 0; this.interp = interp; }
    peek() { return this.toks[this.i]; }
    next() { return this.toks[this.i++]; }
    eat(v) {
      const t = this.peek();
      if (!t || t.v !== v) throw new PyError("expected '" + v + "'");
      this.i += 1;
      return t;
    }
    atEnd() { return this.i >= this.toks.length; }

    parse() {
      const expr = this.lambda();
      return expr;
    }
    lambda() {
      const t = this.peek();
      if (t && t.t === "name" && t.v === "lambda") {
        this.next();
        const params = [];
        while (this.peek() && this.peek().v !== ":") {
          const p = this.next();
          if (p.t === "name") params.push(p.v);
        }
        this.eat(":");
        const body = this.lambda();
        return (env) => {
          const fn = new PyFunction("lambda", params, [], [], env);
          return { call: (args, kwargs, interp) => {
            const local = new Map(env);
            params.forEach((p, i) => local.set(p, args[i]));
            if (kwargs) kwargs.forEach((v, k) => local.set(k, v));
            return body(local);
          } };
        };
      }
      return this.orExpr();
    }
    orExpr() {
      let left = this.andExpr();
      while (this.peek() && this.peek().v === "or") {
        this.next();
        const right = this.andExpr();
        const l = left;
        left = (env) => (truthy(l(env)) ? l(env) : right(env));
      }
      return left;
    }
    andExpr() {
      let left = this.notExpr();
      while (this.peek() && this.peek().v === "and") {
        this.next();
        const right = this.notExpr();
        const l = left;
        left = (env) => (truthy(l(env)) ? right(env) : l(env));
      }
      return left;
    }
    notExpr() {
      if (this.peek() && this.peek().v === "not") {
        this.next();
        const inner = this.notExpr();
        return (env) => !truthy(inner(env));
      }
      return this.comparison();
    }
    comparison() {
      let left = this.additive();
      while (this.peek() && ["==", "!=", "<", ">", "<=", ">=", "in"].includes(this.peek().v)) {
        const op = this.next().v;
        if (op === "not" && this.peek() && this.peek().v === "in") { this.next(); }
        const right = this.additive();
        const l = left;
        left = (env) => {
          const a = l(env);
          const b = right(env);
          if (op === "==") return eq(a, b);
          if (op === "!=") return !eq(a, b);
          if (op === "<") return a < b;
          if (op === ">") return a > b;
          if (op === "<=") return a <= b;
          if (op === ">=") return a >= b;
          if (op === "in") {
            if (Array.isArray(b)) return b.some((x) => eq(x, a));
            if (typeof b === "string") return b.includes(a);
            if (b instanceof Map) return b.has(a);
            return false;
          }
          return false;
        };
      }
      return left;
    }
    additive() {
      let left = this.multiplicative();
      while (this.peek() && (this.peek().v === "+" || this.peek().v === "-")) {
        const op = this.next().v;
        const right = this.multiplicative();
        const l = left;
        left = (env) => {
          const a = l(env);
          const b = right(env);
          if (op === "+") {
            if (typeof a === "string" || typeof b === "string") return str(a) + str(b);
            if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
            return Number(a) + Number(b);
          }
          return Number(a) - Number(b);
        };
      }
      return left;
    }
    multiplicative() {
      let left = this.unary();
      while (this.peek() && ["*", "/", "//", "%"].includes(this.peek().v)) {
        const op = this.next().v;
        const right = this.unary();
        const l = left;
        left = (env) => {
          const a = l(env);
          const b = right(env);
          if (op === "*") return typeof a === "string" ? a.repeat(Number(b)) : Number(a) * Number(b);
          if (op === "/") return Number(a) / Number(b);
          if (op === "//") return Math.floor(Number(a) / Number(b));
          return Number(a) % Number(b);
        };
      }
      return left;
    }
    unary() {
      if (this.peek() && (this.peek().v === "-" || this.peek().v === "+")) {
        const op = this.next().v;
        const inner = this.unary();
        return (env) => (op === "-" ? -Number(inner(env)) : Number(inner(env)));
      }
      return this.power();
    }
    power() {
      let left = this.postfix();
      if (this.peek() && this.peek().v === "**") {
        this.next();
        const right = this.unary();
        const l = left;
        left = (env) => Math.pow(Number(l(env)), Number(right(env)));
      }
      return left;
    }
    postfix() {
      let expr = this.atom();
      while (this.peek()) {
        const t = this.peek();
        if (t.v === "(") {
          this.next();
          const args = [];
          const kwargs = new Map();
          while (this.peek() && this.peek().v !== ")") {
            if (this.peek().t === "name" && this.toks[this.i + 1] && this.toks[this.i + 1].v === "=") {
              const key = this.next().v;
              this.next();
              kwargs.set(key, this.lambda());
            } else {
              args.push(this.lambda());
            }
            if (this.peek() && this.peek().v === ",") this.next();
          }
          this.eat(")");
          const fn = expr;
          expr = (env) => {
            const f = fn(env);
            const vals = args.map((a) => a(env));
            const kws = new Map();
            kwargs.forEach((v, k) => kws.set(k, v(env)));
            return this.interp.callValue(f, vals, kws);
          };
        } else if (t.v === "[") {
          this.next();
          const idx = this.lambda();
          this.eat("]");
          const base = expr;
          expr = (env) => this.interp.index(base(env), idx(env));
        } else if (t.v === ".") {
          this.next();
          const name = this.next().v;
          const base = expr;
          expr = (env) => this.interp.attr(base(env), name);
        } else break;
      }
      return expr;
    }
    atom() {
      const t = this.next();
      if (!t) throw new PyError("unexpected end of expression");
      if (t.t === "num") return () => t.v;
      if (t.t === "str") {
        if (!t.f) return () => t.v.replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\"/g, '"').replace(/\\'/g, "'");
        return (env) => this.interp.fstring(t.v, env);
      }
      if (t.t === "name") {
        if (t.v === "True") return () => true;
        if (t.v === "False") return () => false;
        if (t.v === "None") return () => null;
        if (t.v === "lambda") { this.i -= 1; return this.lambda(); }
        return (env) => this.interp.lookup(env, t.v);
      }
      if (t.v === "(") {
        if (this.peek() && this.peek().v === ")") { this.next(); return () => []; }
        const first = this.lambda();
        if (this.peek() && this.peek().v === ",") {
          const items = [first];
          while (this.peek() && this.peek().v === ",") {
            this.next();
            if (this.peek() && this.peek().v === ")") break;
            items.push(this.lambda());
          }
          this.eat(")");
          return (env) => items.map((x) => x(env));
        }
        this.eat(")");
        return first;
      }
      if (t.v === "[") {
        const items = [];
        while (this.peek() && this.peek().v !== "]") {
          items.push(this.lambda());
          if (this.peek() && this.peek().v === ",") this.next();
        }
        this.eat("]");
        return (env) => items.map((x) => x(env));
      }
      if (t.v === "{") {
        const pairs = [];
        while (this.peek() && this.peek().v !== "}") {
          const k = this.lambda();
          this.eat(":");
          const v = this.lambda();
          pairs.push([k, v]);
          if (this.peek() && this.peek().v === ",") this.next();
        }
        this.eat("}");
        return (env) => {
          const m = new Map();
          pairs.forEach(([k, v]) => m.set(k(env), v(env)));
          return m;
        };
      }
      throw new PyError("unexpected token '" + t.v + "'");
    }
  }

  function eq(a, b) {
    if (a instanceof Map && b instanceof Map) {
      if (a.size !== b.size) return false;
      for (const [k, v] of a) if (!eq(v, b.get(k))) return false;
      return true;
    }
    return a === b;
  }

  // ------------------------------------------------------------ interpreter
  class Interpreter {
    constructor() {
      this.output = [];
      this.steps = 0;
      this.builtins = this.makeBuiltins();
    }

    run(code) {
      ACTIVE_INTERP = this;
      this.output = [];
      this.steps = 0;
      const lines = prepare(code);
      const env = new Map();
      try {
        this.execBlock(lines, 0, env);
      } catch (e) {
        if (e instanceof ReturnSignal) {
          this.output.push("Traceback: 'return' outside a function");
        } else if (e instanceof PyError) {
          this.output.push("Traceback (line " + (e.line || "?") + "): " + e.message);
        } else {
          this.output.push("Traceback: " + (e && e.message ? e.message : String(e)));
        }
      }
      return this.output.join("\n");
    }

    step() {
      this.steps += 1;
      if (this.steps > MAX_STEPS) throw new PyError("stopped after " + MAX_STEPS + " steps (possible infinite loop)");
    }

    lookup(env, name) {
      if (env.has(name)) return env.get(name);
      if (this.builtins.has(name)) return this.builtins.get(name);
      throw new PyError("name '" + name + "' is not defined");
    }

    execBlock(lines, start, env) {
      let i = start;
      const baseIndent = lines[start] ? lines[start].indent : 0;
      while (i < lines.length) {
        const line = lines[i];
        if (line.indent < baseIndent) return i;
        if (line.indent > baseIndent) throw new PyError("unexpected indent", line.line);
        const tokens = line.tokens;
        const first = tokens[0];
        if (!first) { i += 1; continue; }
        this.step();

        if (first.t === "name" && first.v === "pass") { i += 1; continue; }
        if (first.t === "name" && first.v === "return") {
          const p = new Parser(tokens.slice(1), this);
          const value = p.atEnd() ? null : p.parse()(env);
          throw new ReturnSignal(value);
        }
        if (first.t === "name" && first.v === "class") {
          const name = tokens[1].v;
          const bodyStart = i + 1;
          let j = bodyStart;
          while (j < lines.length && lines[j].indent > baseIndent) j += 1;
          const cls = this.makeClass(name, lines.slice(bodyStart, j), env);
          env.set(name, cls);
          i = j;
          continue;
        }
        if (first.t === "name" && first.v === "def") {
          const fn = this.makeFunction(tokens, lines, i, baseIndent, env);
          env.set(fn.name, fn.fn);
          i = fn.next;
          continue;
        }
        if (first.t === "name" && first.v === "if") {
          i = this.execIf(lines, i, env);
          continue;
        }
        if (first.t === "name" && first.v === "for") {
          i = this.execFor(lines, i, env);
          continue;
        }
        if (first.t === "name" && first.v === "while") {
          i = this.execWhile(lines, i, env);
          continue;
        }
        // assignment or expression
        const assignAt = this.findAssign(tokens);
        if (assignAt >= 0) {
          const targets = tokens.slice(0, assignAt);
          const op = tokens[assignAt].v;
          const p = new Parser(tokens.slice(assignAt + 1), this);
          const value = p.parse()(env);
          this.assign(env, targets, op, value);
        } else {
          const p = new Parser(tokens, this);
          p.parse()(env);
        }
        i += 1;
      }
      return i;
    }

    findAssign(tokens) {
      let depth = 0;
      for (let i = 0; i < tokens.length; i += 1) {
        const v = tokens[i].v;
        if (v === "(" || v === "[" || v === "{") depth += 1;
        else if (v === ")" || v === "]" || v === "}") depth -= 1;
        else if (depth === 0 && ["=", "+=", "-=", "*=", "/="].includes(v)) {
          // skip keyword arguments inside calls: name= only at depth 0 is an assignment
          return i;
        }
      }
      return -1;
    }

    assign(env, targetTokens, op, value) {
      if (targetTokens.length === 1 && targetTokens[0].t === "name") {
        const name = targetTokens[0].v;
        if (op === "=") env.set(name, value);
        else {
          const old = this.lookup(env, name);
          env.set(name, this.binop(op[0], old, value));
        }
        return;
      }
      if (targetTokens.length >= 3 && targetTokens[0].v === "self" && targetTokens[1].v === ".") {
        const self = env.get("self");
        const name = targetTokens[2].v;
        if (!(self instanceof PyInstance)) throw new PyError("self is not an object");
        if (op === "=") self.set(name, value);
        else self.set(name, this.binop(op[0], self.get(name), value));
        return;
      }
      // index target: a[0] = value
      if (targetTokens.length >= 3 && targetTokens[1].v === "[") {
        const base = new Parser([targetTokens[0]], this).parse()(env);
        const idxTokens = targetTokens.slice(2, targetTokens.length - 1);
        const idx = new Parser(idxTokens, this).parse()(env);
        if (Array.isArray(base)) { base[idx] = value; return; }
        if (base instanceof Map) { base.set(idx, value); return; }
        throw new PyError("cannot assign into that value");
      }
      // tuple unpack: a, b = ...
      const names = targetTokens.filter((t) => t.t === "name").map((t) => t.v);
      if (names.length > 1 && Array.isArray(value)) {
        names.forEach((n, i) => env.set(n, value[i]));
        return;
      }
      throw new PyError("unsupported assignment target");
    }

    binop(op, a, b) {
      if (op === "+") return typeof a === "string" ? a + str(b) : Number(a) + Number(b);
      if (op === "-") return Number(a) - Number(b);
      if (op === "*") return Number(a) * Number(b);
      if (op === "/") return Number(a) / Number(b);
      return a;
    }

    blockRange(lines, i, indent) {
      let j = i + 1;
      while (j < lines.length && lines[j].indent > indent) j += 1;
      return j;
    }

    execIf(lines, i, env) {
      const indent = lines[i].indent;
      let j = i;
      let chainEnd = i + 1;
      let executed = false;
      while (j < lines.length) {
        const line = lines[j];
        if (line.indent !== indent) break;
        const head = line.tokens[0];
        if (!head || !["if", "elif", "else"].includes(head.v)) break;
        const end = this.blockRange(lines, j, indent);
        chainEnd = end;
        if (!executed) {
          if (head.v === "else") {
            this.execBlock(lines.slice(j + 1, end), 0, env);
            executed = true;
          } else {
            const cond = new Parser(line.tokens.slice(1, -1), this).parse()(env);
            if (truthy(cond)) {
              this.execBlock(lines.slice(j + 1, end), 0, env);
              executed = true;
            }
          }
        }
        j = end;
      }
      return chainEnd;
    }

    execFor(lines, i, env) {
      const indent = lines[i].indent;
      const toks = lines[i].tokens;
      const inAt = toks.findIndex((t) => t.v === "in");
      const targetToks = toks.slice(1, inAt).filter((t) => t.t === "name");
      const iterExpr = new Parser(toks.slice(inAt + 1, toks.length - 1), this).parse();
      const iterable = iterExpr(env);
      const end = this.blockRange(lines, i, indent);
      const items = Array.isArray(iterable) ? iterable : Array.from(iterable || []);
      for (const item of items) {
        this.step();
        if (targetToks.length === 1) env.set(targetToks[0].v, item);
        else if (Array.isArray(item)) targetToks.forEach((t, k) => env.set(t.v, item[k]));
        this.execBlock(lines.slice(i + 1, end), 0, env);
      }
      return end;
    }

    execWhile(lines, i, env) {
      const indent = lines[i].indent;
      const cond = new Parser(lines[i].tokens.slice(1, -1), this).parse();
      const end = this.blockRange(lines, i, indent);
      let guard = 0;
      while (truthy(cond(env))) {
        this.step();
        guard += 1;
        if (guard > 5000) throw new PyError("while loop did not finish");
        this.execBlock(lines.slice(i + 1, end), 0, env);
      }
      return end;
    }

    makeFunction(tokens, lines, i, baseIndent, env) {
      const name = tokens[1].v;
      let p = 2;
      const params = [];
      const defaults = [];
      if (tokens[p] && tokens[p].v === "(") {
        p += 1;
        while (p < tokens.length && tokens[p].v !== ")") {
          if (tokens[p].t === "name") {
            const pname = tokens[p].v;
            p += 1;
            if (tokens[p] && tokens[p].v === "=") {
              p += 1;
              const defToks = [];
              let depth = 0;
              while (p < tokens.length && !(depth === 0 && (tokens[p].v === "," || tokens[p].v === ")"))) {
                if ("([{".includes(tokens[p].v)) depth += 1;
                if (")]}".includes(tokens[p].v)) depth -= 1;
                defToks.push(tokens[p]);
                p += 1;
              }
              defaults[params.length] = new Parser(defToks, this).parse()(env);
            }
            params.push(pname);
          } else p += 1;
        }
      }
      const end = this.blockRange(lines, i, baseIndent);
      const body = lines.slice(i + 1, end);
      return { name, next: end, fn: new PyFunction(name, params, defaults, body, env) };
    }

    makeClass(name, bodyLines, env) {
      const cls = { name, methods: new Map() };
      let i = 0;
      while (i < bodyLines.length) {
        const line = bodyLines[i];
        if (line.tokens[0] && line.tokens[0].v === "def") {
          const fn = this.makeFunction(line.tokens, bodyLines, i, line.indent, env);
          cls.methods.set(fn.name, fn.fn);
          i = fn.next;
        } else i += 1;
      }
      cls.isClass = true;
      return cls;
    }

    callValue(f, args, kwargs) {
      if (typeof f === "function") return f(args, kwargs || new Map(), this);
      if (f && typeof f.call === "function") return f.call(args, kwargs || new Map(), this);
      if (typeof f === "object" && f.isClass) {
        const inst = new PyInstance(f);
        const init = f.methods.get("__init__");
        if (init) init.call([inst].concat(args), kwargs || new Map(), this);
        return inst;
      }
      throw new PyError("value is not callable");
    }

    attr(base, name) {
      if (base instanceof PyInstance) return base.get(name);
      if (base instanceof Map) {
        if (name === "items") return () => Array.from(base.entries());
        if (name === "keys") return () => Array.from(base.keys());
        if (name === "values") return () => Array.from(base.values());
        if (name === "get") return (args) => base.has(args[0]) ? base.get(args[0]) : args[1];
      }
      if (typeof base === "string") {
        if (name === "upper") return () => base.toUpperCase();
        if (name === "lower") return () => base.toLowerCase();
        if (name === "strip") return () => base.trim();
        if (name === "title") return () => base.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
        if (name === "replace") return (args) => base.split(args[0]).join(args[1]);
        if (name === "split") return (args) => args[0] ? base.split(args[0]) : base.split(/\s+/);
        if (name === "join") return (args) => args[0].map(str).join(base);
      }
      if (Array.isArray(base)) {
        if (name === "append") return (args) => { base.push(args[0]); return null; };
        if (name === "pop") return (args) => base.pop();
        if (name === "sort") return () => { base.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)); return null; };
      }
      throw new PyError("unsupported attribute '" + name + "'");
    }

    index(base, idx) {
      if (Array.isArray(base)) {
        if (typeof idx === "string") throw new PyError("list indices must be numbers");
        const i = idx < 0 ? base.length + idx : idx;
        if (i < 0 || i >= base.length) throw new PyError("index out of range");
        return base[i];
      }
      if (typeof base === "string") {
        const i = idx < 0 ? base.length + idx : idx;
        return base[i];
      }
      if (base instanceof Map) {
        if (!base.has(idx)) throw new PyError("key not found: " + str(idx));
        return base.get(idx);
      }
      throw new PyError("value is not indexable");
    }

    fstring(raw, env) {
      let out = "";
      let i = 0;
      while (i < raw.length) {
        if (raw[i] === "{" && raw[i + 1] === "{") { out += "{"; i += 2; continue; }
        if (raw[i] === "}" && raw[i + 1] === "}") { out += "}"; i += 2; continue; }
        if (raw[i] !== "{") { out += raw[i]; i += 1; continue; }
        let depth = 0;
        let j = i;
        let quote = null;
        for (; j < raw.length; j += 1) {
          const c = raw[j];
          if (quote) { if (c === quote && raw[j - 1] !== "\\") quote = null; continue; }
          if (c === '"' || c === "'") { quote = c; continue; }
          if (c === "{") depth += 1;
          if (c === "}") { depth -= 1; if (depth === 0) break; }
        }
        if (j >= raw.length) { out += raw.slice(i); break; }
        const inner = raw.slice(i + 1, j);
        const colon = inner.lastIndexOf(":");
        let exprText = inner;
        let spec = "";
        if (colon >= 0) {
          exprText = inner.slice(0, colon);
          spec = inner.slice(colon + 1);
        }
        const value = new Parser(tokenizeLine(exprText, 0), this).parse()(env);
        out += fmtNumber(value, spec);
        i = j + 1;
      }
      return out;
    }

    makeBuiltins() {
      const b = new Map();
      b.set("print", (args) => { this.output.push(args.map(str).join(" ")); return null; });
      b.set("len", (args) => {
        const v = args[0];
        if (typeof v === "string" || Array.isArray(v)) return v.length;
        if (v instanceof Map) return v.size;
        throw new PyError("object has no len()");
      });
      b.set("str", (args) => str(args[0]));
      b.set("int", (args) => parseInt(args[0], 10));
      b.set("float", (args) => Number(args[0]));
      b.set("abs", (args) => Math.abs(Number(args[0])));
      b.set("round", (args) => {
        const n = Number(args[0]);
        const d = args[1] || 0;
        const f = Math.pow(10, d);
        return Math.round(n * f) / f;
      });
      b.set("sum", (args) => args[0].reduce((a, x) => a + Number(x), 0));
      b.set("min", (args) => Array.isArray(args[0]) ? Math.min.apply(null, args[0]) : Math.min.apply(null, args));
      b.set("max", (args) => Array.isArray(args[0]) ? Math.max.apply(null, args[0]) : Math.max.apply(null, args));
      b.set("range", (args) => {
        const start = args.length > 1 ? Number(args[0]) : 0;
        const stop = args.length > 1 ? Number(args[1]) : Number(args[0]);
        const step = args.length > 2 ? Number(args[2]) : 1;
        const out = [];
        if (step === 0) throw new PyError("range() step cannot be zero");
        for (let i = start; step > 0 ? i < stop : i > stop; i += step) out.push(i);
        return out;
      });
      b.set("sorted", (args, kwargs) => {
        const arr = args[0].slice();
        const key = kwargs.get("key");
        const reverse = truthy(kwargs.get("reverse"));
        arr.sort((x, y) => {
          const a = key ? this.callValue(key, [x], new Map()) : x;
          const b = key ? this.callValue(key, [y], new Map()) : y;
          return a > b ? 1 : a < b ? -1 : 0;
        });
        if (reverse) arr.reverse();
        return arr;
      });
      b.set("enumerate", (args) => args[0].map((v, i) => [i, v]));
      b.set("type", (args) => {
        const v = args[0];
        if (typeof v === "number") return Number.isInteger(v) ? "<class 'int'>" : "<class 'float'>";
        if (typeof v === "string") return "<class 'str'>";
        if (Array.isArray(v)) return "<class 'list'>";
        if (v instanceof Map) return "<class 'dict'>";
        return "<class 'object'>";
      });
      return b;
    }
  }

  window.ChimPy = {
    run(code) { return new Interpreter().run(code); },
  };
})();
