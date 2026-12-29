/**
 * SimpleStory expression engine.
 * Safe (no dynamic code execution) tokenizer + recursive-descent parser + evaluator.
 * Used for :::if conditions and ?set= assignment right-hand sides.
 */
const SimpleStoryExpression = (function () {
  // ---- Tokenizer ----
  function tokenize(src) {
    const s = String(src);
    const tokens = [];
    let i = 0;
    const isIdentStart = (c) => /[A-Za-z_]/.test(c);
    const isIdent = (c) => /[A-Za-z0-9_]/.test(c);
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1]))) {
        let j = i + 1;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        const raw = s.slice(i, j);
        const num = Number(raw);
        if (Number.isNaN(num)) throw new Error('Invalid number: ' + raw);
        tokens.push({ type: 'number', value: num });
        i = j; continue;
      }
      if (c === '"' || c === "'") {
        const quote = c; let j = i + 1; let str = '';
        while (j < s.length && s[j] !== quote) { str += s[j]; j++; }
        if (j >= s.length) throw new Error('Unterminated string');
        tokens.push({ type: 'string', value: str });
        i = j + 1; continue;
      }
      if (isIdentStart(c)) {
        let j = i + 1;
        while (j < s.length && isIdent(s[j])) j++;
        const word = s.slice(i, j);
        const lower = word.toLowerCase();
        if (lower === 'true') tokens.push({ type: 'bool', value: true });
        else if (lower === 'false') tokens.push({ type: 'bool', value: false });
        else if (lower === 'and' || lower === 'or' || lower === 'not') tokens.push({ type: 'op', value: lower });
        else tokens.push({ type: 'ident', value: word });
        i = j; continue;
      }
      const two = s.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
        const map = { '&&': 'and', '||': 'or' };
        tokens.push({ type: 'op', value: map[two] || two });
        i += 2; continue;
      }
      if ('+-*/%<>()!,'.includes(c)) { tokens.push({ type: 'op', value: c }); i++; continue; }
      throw new Error('Unexpected character: ' + c);
    }
    tokens.push({ type: 'eof' });
    return tokens;
  }

  // ---- Parser ----
  function parse(src) {
    const tokens = tokenize(src);
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const expect = (val) => {
      const t = peek();
      if (t.type === 'op' && t.value === val) { pos++; return; }
      throw new Error('Expected "' + val + '"');
    };
    const isOp = (v) => peek().type === 'op' && peek().value === v;

    function parseExpression() { return parseOr(); }
    function parseOr() {
      let left = parseAnd();
      while (isOp('or')) { next(); left = { type: 'logical', op: 'or', left, right: parseAnd() }; }
      return left;
    }
    function parseAnd() {
      let left = parseNot();
      while (isOp('and')) { next(); left = { type: 'logical', op: 'and', left, right: parseNot() }; }
      return left;
    }
    function parseNot() {
      if (isOp('not')) { next(); return { type: 'not', operand: parseNot() }; }
      return parseComparison();
    }
    function parseComparison() {
      let left = parseAdditive();
      if (peek().type === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(peek().value)) {
        const op = next().value;
        return { type: 'compare', op, left, right: parseAdditive() };
      }
      return left;
    }
    function parseAdditive() {
      let left = parseMultiplicative();
      while (isOp('+') || isOp('-')) { const op = next().value; left = { type: 'binary', op, left, right: parseMultiplicative() }; }
      return left;
    }
    function parseMultiplicative() {
      let left = parseUnary();
      while (isOp('*') || isOp('/') || isOp('%')) { const op = next().value; left = { type: 'binary', op, left, right: parseUnary() }; }
      return left;
    }
    function parseUnary() {
      if (isOp('!')) { next(); return { type: 'not', operand: parseUnary() }; }
      if (isOp('-')) { next(); return { type: 'neg', operand: parseUnary() }; }
      return parsePrimary();
    }
    function parsePrimary() {
      const t = peek();
      if (t.type === 'number' || t.type === 'string' || t.type === 'bool') { next(); return { type: 'lit', value: t.value }; }
      if (isOp('(')) { next(); const e = parseExpression(); expect(')'); return e; }
      if (t.type === 'ident') {
        next();
        if (isOp('(')) {
          next();
          const args = [];
          if (!isOp(')')) {
            args.push(parseExpression());
            while (isOp(',')) { next(); args.push(parseExpression()); }
          }
          expect(')');
          return { type: 'call', name: t.value, args };
        }
        return { type: 'var', name: t.value };
      }
      throw new Error('Unexpected token: ' + (t.value !== undefined ? t.value : t.type));
    }

    const ast = parseExpression();
    if (peek().type !== 'eof') throw new Error('Unexpected trailing input');
    return ast;
  }

  // ---- Evaluator ----
  const truthy = (v) => !(v === undefined || v === null || v === false || v === 0 || v === '');
  const isNum = (v) => typeof v === 'number';
  function toNumber(v) {
    if (typeof v === 'number') return v;
    if (v === undefined || v === null || v === '') return 0;
    const n = Number(v);
    return isNaN(n) ? 0 : n;
  }
  const isUnset = (v) => v === undefined || v === null;
  function looseEquals(a, b) {
    if (isUnset(a) && isUnset(b)) return true;
    if (isUnset(a) || isUnset(b)) {
      const other = isUnset(a) ? b : a;
      if (isNum(other)) return other === 0;
      if (typeof other === 'string') return other === '';
      if (typeof other === 'boolean') return other === false;
      return false;
    }
    if (isNum(a) && isNum(b)) return a === b;
    if (typeof a === typeof b) return a === b;
    return String(a) === String(b);
  }
  function fillUnset(a, b) {
    if (isUnset(a) && isUnset(b)) return [0, 0];
    // Replace only the unset side, so the operands keep their order.
    if (isUnset(a)) return [isNum(b) ? 0 : '', b];
    if (isUnset(b)) return [a, isNum(a) ? 0 : ''];
    return [a, b];
  }
  function plus(a, b) {
    // Concatenate only when at least one operand is a string; otherwise add numerically.
    if (typeof a === 'string' || typeof b === 'string') {
      return String(isUnset(a) ? '' : a) + String(isUnset(b) ? '' : b);
    }
    return toNumber(a) + toNumber(b);
  }

  function evaluate(node, ctx) {
    ctx = ctx || {};
    const getVar = ctx.getVariable || (() => undefined);
    const hasVisited = ctx.hasVisited || (() => false);
    const random = ctx.random || (() => 0);
    switch (node.type) {
      case 'lit': return node.value;
      case 'var': return getVar(node.name);
      case 'visited': // legacy node kept for parser.js rewrites
        return !!hasVisited(node.page);
      case 'call': {
        const name = node.name.toLowerCase();
        if (name === 'visited') {
          const arg = node.args[0];
          // accept visited(home) bare-word as the page id, or visited("home")
          const page = arg && arg.type === 'var' ? arg.name : evaluate(arg, ctx);
          return !!hasVisited(page);
        }
        const a = node.args.map((n) => evaluate(n, ctx));
        if (name === 'random') return random();
        if (name === 'dice') {
          const sides = Math.max(1, Math.floor(toNumber(a[0])));
          return Math.floor(random() * sides) + 1;
        }
        if (name === 'randint') {
          let lo = Math.floor(toNumber(a[0])), hi = Math.floor(toNumber(a[1]));
          if (hi < lo) { const t2 = lo; lo = hi; hi = t2; }
          return lo + Math.floor(random() * (hi - lo + 1));
        }
        throw new Error('Unknown function: ' + node.name);
      }
      case 'not': return !truthy(evaluate(node.operand, ctx));
      case 'neg': return -toNumber(evaluate(node.operand, ctx));
      case 'logical': {
        const l = truthy(evaluate(node.left, ctx));
        if (node.op === 'and') return l ? truthy(evaluate(node.right, ctx)) : false;
        return l ? true : truthy(evaluate(node.right, ctx));
      }
      case 'compare': {
        const a = evaluate(node.left, ctx), b = evaluate(node.right, ctx);
        const [x, y] = fillUnset(a, b);
        switch (node.op) {
          case '==': return looseEquals(a, b);
          case '!=': return !looseEquals(a, b);
          case '<': return isNum(x) && isNum(y) ? x < y : String(x) < String(y);
          case '<=': return isNum(x) && isNum(y) ? x <= y : String(x) <= String(y);
          case '>': return isNum(x) && isNum(y) ? x > y : String(x) > String(y);
          case '>=': return isNum(x) && isNum(y) ? x >= y : String(x) >= String(y);
        }
        return false;
      }
      case 'binary': {
        const a = evaluate(node.left, ctx), b = evaluate(node.right, ctx);
        switch (node.op) {
          case '+': return plus(a, b);
          case '-': return toNumber(a) - toNumber(b);
          case '*': return toNumber(a) * toNumber(b);
          case '/': { const d = toNumber(b); return d === 0 ? 0 : toNumber(a) / d; }
          case '%': { const d = toNumber(b); return d === 0 ? 0 : toNumber(a) % d; }
        }
        return undefined;
      }
      default: throw new Error('Unknown node: ' + node.type);
    }
  }

  const run = (src, ctx) => evaluate(parse(src), ctx);

  // ---- Builder round-trip (studio Conditional "When" builder) ----
  // Convert an expression string into a flat list of {variable, operator, value}
  // rows joined by a single AND/OR — or report it's too complex for the builder.
  const COMPARE_OPS = ['==', '!=', '>=', '<=', '>', '<'];

  function litToStr(v) {
    if (v === true) return 'true';
    if (v === false) return 'false';
    return String(v);
  }
  function callArgPage(call) {
    const a = call.args && call.args[0];
    if (!a) return '';
    if (a.type === 'var') return a.name;
    if (a.type === 'lit') return String(a.value);
    return '';
  }
  function leafToRow(n) {
    if (n.type === 'compare' && n.left.type === 'var' && n.right.type === 'lit') {
      return { variable: n.left.name, operator: n.op, value: litToStr(n.right.value) };
    }
    // Negative numeric literal: `count >= -3` parses as compare(var, neg(lit)).
    if (n.type === 'compare' && n.left.type === 'var' &&
        n.right.type === 'neg' && n.right.operand.type === 'lit') {
      return { variable: n.left.name, operator: n.op, value: '-' + litToStr(n.right.operand.value) };
    }
    if (n.type === 'var') return { variable: n.name, operator: 'is-true', value: '' };
    if (n.type === 'not' && n.operand.type === 'var') {
      return { variable: n.operand.name, operator: 'is-false', value: '' };
    }
    if (n.type === 'call' && String(n.name).toLowerCase() === 'visited') {
      return { variable: callArgPage(n), operator: 'visited', value: '' };
    }
    if (n.type === 'not' && n.operand.type === 'call' && String(n.operand.name).toLowerCase() === 'visited') {
      return { variable: callArgPage(n.operand), operator: 'not-visited', value: '' };
    }
    return null;
  }
  function flattenLogical(node) {
    if (node.type !== 'logical') return { join: 'and', operands: [node] };
    const join = node.op;
    const operands = [];
    let ok = true;
    (function walk(n) {
      if (n.type === 'logical') {
        if (n.op !== join) { ok = false; return; }
        walk(n.left); walk(n.right);
      } else { operands.push(n); }
    })(node);
    return ok ? { join, operands } : null;
  }
  // Returns { ok:true, join, rows } when representable, else { ok:false }.
  function toConditions(src) {
    const text = String(src == null ? '' : src);
    if (!text.trim()) return { ok: true, join: 'and', rows: [] };
    let ast;
    try { ast = parse(text); } catch (e) { return { ok: false }; }
    const flat = flattenLogical(ast);
    if (!flat) return { ok: false };
    const rows = [];
    for (let i = 0; i < flat.operands.length; i++) {
      const row = leafToRow(flat.operands[i]);
      if (!row) return { ok: false };
      rows.push(row);
    }
    return { ok: true, join: flat.join, rows };
  }

  function valLit(val) {
    const s = String(val == null ? '' : val).trim();
    if (s === '') return '""';
    if (/^-?\d+(\.\d+)?$/.test(s)) return s;
    if (s === 'true' || s === 'false') return s;
    // The tokenizer has no string escapes, so strip embedded quotes.
    return '"' + s.replace(/"/g, '') + '"';
  }
  function rowToStr(r) {
    const v = r && r.variable ? String(r.variable).trim() : '';
    if (!v) return '';
    switch (r.operator) {
      case 'is-true': return v;
      case 'is-false': return '!' + v;
      case 'visited': return 'visited("' + v.replace(/"/g, '') + '")';
      case 'not-visited': return '!visited("' + v.replace(/"/g, '') + '")';
      case '==': case '!=': case '>=': case '<=': case '>': case '<':
        return v + ' ' + r.operator + ' ' + valLit(r.value);
      default: return '';
    }
  }
  // Build an expression string from a join ('and'|'or') + rows.
  function fromConditions(join, rows) {
    const sep = join === 'or' ? ' || ' : ' && ';
    return (rows || []).map(rowToStr).filter(Boolean).join(sep);
  }

  return { tokenize, parse, evaluate, run, truthy, toNumber, toConditions, fromConditions, COMPARE_OPS };
})();

if (typeof window !== 'undefined') window.SimpleStoryExpression = SimpleStoryExpression;
if (typeof module !== 'undefined' && module.exports) module.exports = SimpleStoryExpression;
