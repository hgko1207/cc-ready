// 셸 명령이 쓰거나 지우는 파일을 뽑아 보호 목록과 견준다 (목록과 판단은 lib.js의 protectedHit).
// 경로에 값을 모르는 변수나 명령 치환이 있으면 막지 않는다. 스크립트 파일이나 python -c 안에서 쓰는 것은 보지 못한다
const fs = require("fs");
const os = require("os");
const path = require("path");
const { projectDir, globToRegExp, protectedHit } = require("./lib");
const { split, base, head } = require("./shell");
const { dropDocs } = require("./bash-tree");

const MAX_DEPTH = 4;
const MAX_TARGETS = 300; // 경로마다 실제 파일을 확인하므로, 이보다 많으면 이름이 보호 목록과 비슷한 것부터 본다
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const PATHY = /\.env|\.pem|\.key|\.pfx|\.p12|id_rsa|id_ed25519|\.npmrc|secrets|\.git|\.claude|settings/i;

// ---------- 값 채우기 ----------

function homeVars() {
  const h = os.homedir();
  return { HOME: [h], USERPROFILE: [h], "env:HOME": [h], "env:USERPROFILE": [h] };
}

// 아는 변수를 채운 값들. 모르는 것이 남으면 빈 배열
function expand(tok, ctx) {
  let vals = [tok];
  for (let guard = 0; guard < 8; guard++) {
    const m = /\$\{?((?:env:)?[A-Za-z_]\w*)\}?|%(\w+)%/i.exec(vals[0] || "");
    if (!m) break;
    const name = m[1] || "env:" + m[2];
    const key = Object.keys(ctx.vars).find((k) => (ctx.ps || m[2] ? k.toLowerCase() === name.toLowerCase() : k === name));
    const got = name === "PWD" ? [ctx.cwd] : key ? ctx.vars[key] : null;
    if (!got) return [];
    vals = vals.flatMap((v) => got.map((g) => v.split(m[0]).join(g))).slice(0, 20);
  }
  return vals.filter((v) => v && !/[$`]/.test(v));
}

function toAbs(p, ctx) {
  let t = p.replace(/^['"]|['"]$/g, "").replace(/^(Microsoft\.PowerShell\.Core\\)?FileSystem::/i, "");
  if (/^~(?=$|[\\/])/.test(t)) t = os.homedir() + t.slice(1);
  if (process.platform === "win32") t = t.replace(/^\/([A-Za-z])(?=\/|$)/, (_, d) => d + ":/").replace(/^\/dev\/.*/, "NUL");
  if (process.platform !== "win32" && ctx.ps) t = t.split("\\").join("/");
  return path.resolve(ctx.cwd, t);
}

// rm .env* 처럼 마지막 칸에 * ? 가 있으면 실제 있는 파일 이름으로 푼다
function globbed(abs) {
  const name = path.basename(abs);
  if (!/[*?]/.test(name)) return [abs];
  let names = [];
  try { names = fs.readdirSync(path.dirname(abs)).slice(0, 5000); } catch { return []; }
  const re = globToRegExp(name);
  return names.filter((n) => re.test(n) && (name[0] === "." || n[0] !== ".")).map((n) => path.join(path.dirname(abs), n));
}

// ---------- 명령마다 쓰는 대상 ----------

const operands = (args) => args.filter((a) => a && !a.startsWith("-"));

// 마지막 인자가 도착지인 명령 (cp, mv, install, ln). -t 폴더 형태도 본다
function gnuCopy(args, ctx) {
  const t = args.findIndex((a) => a === "-t" || a === "--target-directory");
  const inline = args.map((a) => /^--target-directory=(.+)$/.exec(a)).find(Boolean);
  const ops = operands(args.filter((a, i) => !/^(-[mogS]|--(mode|owner|group|suffix))$/.test(args[i - 1] || "")));
  if (inline) return { from: ops, to: dests(ops, inline[1], ctx, true) };
  if (t >= 0) { const dir = args[t + 1] || ""; const from = ops.filter((a) => a !== dir); return { from, to: dests(from, dir, ctx, true) }; }
  if (ops.length < 2) return { from: ops, to: [] };
  const from = ops.slice(0, -1);
  return { from, to: dests(from, ops[ops.length - 1], ctx, from.length > 1) };
}

// 도착지가 폴더면 그 안의 같은 이름이 실제로 쓰이는 파일이다
function dests(from, to, ctx, dir) {
  if (!to) return [];
  let isDir = dir || /[\\/]$/.test(to);
  if (!isDir) for (const v of expand(to, ctx)) { try { isDir = isDir || fs.statSync(toAbs(v, ctx)).isDirectory(); } catch { /* 없는 파일 */ } }
  return isDir ? [to, ...from.map((f) => to.replace(/[\\/]+$/, "") + "/" + f.replace(/[\\/]+$/, "").split(/[\\/]/).pop())] : [to];
}

function bashTargets(name, args, ctx) {
  const ops = operands(args);
  switch (name) {
    case "tee": case "truncate": return { write: ops };
    case "sed": case "perl": {
      const inPlace = args.some((a) => (name === "sed" ? /^(-[a-zA-Z]*i|--in-place)/ : /^-[a-zA-Z0-9]*i/).test(a) && !/^-[ef]/.test(a));
      if (!inPlace) return {};
      // 첫 인자는 스크립트다. -e, -f 로 따로 주면 그 값이 스크립트다
      const files = [];
      let script = false;
      for (let i = 0; i < args.length; i++) {
        if (/^(-[a-zA-Z0-9]*[ef]|--expression|--file)$/.test(args[i])) { script = true; i++; continue; }
        if (args[i] && !args[i].startsWith("-")) files.push(args[i]);
        else if (/^--(expression|file)=/.test(args[i])) script = true;
      }
      return { write: script ? files : files.slice(1) };
    }
    case "cp": case "install": case "ln": return { write: gnuCopy(args, ctx).to };
    case "mv": { const m = gnuCopy(args, ctx); return { write: m.to, remove: m.from }; }
    case "rm": case "unlink": case "shred": case "rmdir": return { remove: ops };
    case "dd": return { write: args.filter((a) => a.startsWith("of=")).map((a) => a.slice(3)) };
    case "curl": case "wget": return { write: outputOption(name, args) };
    default: return {};
  }
}

function outputOption(name, args) {
  const out = [];
  const re = name === "curl" ? /^(-[a-zA-Z]*o|--output)$/ : /^(-[a-zA-Z]*O|--output-document)$/;
  args.forEach((a, i) => { if (re.test(a) && args[i + 1]) out.push(args[i + 1]); const m = /^--output(?:-document)?=(.+)$/.exec(a) || (name === "curl" ? /^-o(.+)$/ : /^-O(.+)$/).exec(a); if (m) out.push(m[1]); });
  return out;
}

// PowerShell: 이름 붙은 인자와 자리로 넘긴 인자를 나눈다. 값이 없는 스위치는 따로 센다
const PS_SWITCH = /^-(force|recurse|append|nonewline|noclobber|passthru|confirm|whatif|verbose|debug|container|asbytestream|r|re|rec|recu|fo|for|forc)$/i;
function psArgs(args) {
  const named = {}, pos = [];
  // a, b 처럼 쉼표로 이은 목록은 한 인자다
  const joined = [];
  for (const a of args) {
    const last = joined.length - 1;
    if (last >= 0 && (a.startsWith(",") || joined[last].endsWith(","))) joined[last] += a; else joined.push(a);
  }
  for (let i = 0; i < joined.length; i++) {
    const a = joined[i];
    const m = /^-([A-Za-z]\w*)(?::(.*))?$/.exec(a);
    if (!m) { if (!/^\/[a-z]$/i.test(a)) pos.push(a); continue; }
    if (PS_SWITCH.test(a.split(":")[0])) continue;
    named[m[1].toLowerCase()] = m[2] !== undefined && m[2] !== "" ? m[2] : joined[++i] || "";
  }
  const get = (...names) => { const k = Object.keys(named).find((x) => names.some((n) => n.startsWith(x) || x === n)); return k && named[k]; };
  return { pos, get, list: (v) => (v || "").split(",").map((x) => x.trim()).filter(Boolean) };
}

const PS_ALIAS = {
  sc: "set-content", ac: "add-content", clc: "clear-content", tee: "tee-object", ni: "new-item",
  cp: "copy-item", copy: "copy-item", cpi: "copy-item", mv: "move-item", move: "move-item", mi: "move-item", ren: "rename-item", rni: "rename-item",
  rm: "remove-item", del: "remove-item", erase: "remove-item", rd: "remove-item", rmdir: "remove-item", ri: "remove-item"
};
function psTargets(name, args, ctx) {
  const a = psArgs(args);
  const at = (...names) => a.list(a.get(...names, "literalpath", "lp", "pspath"));
  const first = (...names) => { const v = at("path", ...names); return v.length ? v : a.list(a.pos[0]); };
  switch (PS_ALIAS[name] || name) {
    case "set-content": case "add-content": case "clear-content": case "out-file": case "tee-object": return { write: first("filepath") };
    case "new-item": {
      if (/^(dir|junction)/i.test(a.get("itemtype", "type") || "")) return {};
      const dir = first(), n = a.get("name");
      return { write: n ? dir.concat(dir.length ? [] : ["."]).map((d) => d + "/" + n) : dir };
    }
    case "copy-item": case "move-item": {
      const from = first();
      const named = a.get("destination");
      const to = named || (a.get("path", "literalpath", "lp", "pspath") ? a.pos[0] : a.pos[1]);
      return { write: dests(from, to, ctx, false), remove: (PS_ALIAS[name] || name) === "move-item" ? from : [] };
    }
    case "rename-item": {
      const from = first(), to = a.get("newname") || a.pos[a.get("path", "literalpath", "lp", "pspath") ? 0 : 1];
      return { remove: from, write: to ? from.map((f) => f.replace(/[^\\/]*$/, "") + to) : [] };
    }
    case "remove-item": return { remove: first() };
    default: return bashTargets(name === "curl" ? "" : name, args, ctx);
  }
}

// ---------- 명령 훑기 ----------

function walk(cmd, ps, ctx, depth) {
  if (depth > MAX_DEPTH) return;
  const shellDocs = [];
  const text = ps ? cmd.replace(/@(['"])[ \t]*\r?\n[\s\S]*?\r?\n\1@/g, " _ ") : dropDocs(cmd, shellDocs);
  const segs = split(text, ps).segs;
  const cwds = [ctx.cwd];
  let level = 0;
  ctx.ps = ps;
  segs.forEach((seg, i) => {
    // ( cd sub; ... ) 가 끝나면 작업 폴더가 되돌아온다
    if (!ps && seg.depth !== level) {
      if (seg.depth > level) for (let d = level + 1; d <= seg.depth; d++) cwds[d] = ctx.cwd;
      else ctx.cwd = cwds[seg.depth + 1] || ctx.cwd;
      level = seg.depth;
    }
    for (const o of seg.outs) ctx.add(o, false);
    // 따옴표 안의 $( ... ) 와 PowerShell 식 안의 명령
    if (/\$\(/.test(text)) for (const t of seg.toks) {
      const k = t.indexOf("$(");
      if (k >= 0) { walk(t.slice(k + 2, t.lastIndexOf(")") > k ? t.lastIndexOf(")") : t.length), ps, ctx, depth + 1); ctx.ps = ps; }
    }
    recordVars(seg, ps, ctx);
    const starts = new Set([0, ...seg.argBlocks]);
    for (const b of starts) command(head(seg.args.slice(b)), ps, ctx, depth);
    // [IO.File]::WriteAllText('.env', ...)
    if (ps && seg.sep === "(" && segs[i + 1] && seg.toks.some((t) => /io\.file\]::(write|append|create|delete)\w*$/i.test(t))) {
      ctx.add(segs[i + 1].toks[0].replace(/,.*$/, ""), /::delete$/i.test(seg.toks[seg.toks.length - 1]));
    }
  });
  if (!ps && level) ctx.cwd = cwds[1];
  for (const d of shellDocs) { walk(d, false, ctx, depth + 1); ctx.ps = ps; }
}

function command({ name, args }, ps, ctx, depth) {
  const again = (text, p) => { walk(text, p, ctx, depth + 1); ctx.ps = ps; };
  if (SHELLS.has(name)) {
    const k = args.findIndex((a) => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a));
    if (k >= 0 && args[k + 1]) again(args[k + 1], false);
    return;
  }
  if (name === "powershell" || name === "pwsh") {
    const k = args.findIndex((a) => /^-c(o(m(m(a(n(d)?)?)?)?)?)?$/i.test(a));
    if (k >= 0) again(args.slice(k + 1).join(" "), true);
    return;
  }
  if (name === "cmd") {
    const k = args.findIndex((a) => /^\/{1,2}[ck]$/i.test(a));
    if (k >= 0) again(args.slice(k + 1).join(" "), true);
    return;
  }
  if (name === "eval") return again(args.join(" "), false);
  if (name === "iex" || name === "invoke-expression") return again(args.join(" "), true);
  if (["cd", "pushd", "chdir", "set-location", "sl", "push-location"].includes(name)) {
    const to = expand(operands(args)[0] || "", ctx)[0];
    if (to) ctx.cwd = toAbs(to, ctx);
    return;
  }
  const t = ps ? psTargets(name, args, ctx) : bashTargets(name, args, ctx);
  for (const w of t.write || []) ctx.add(w, false);
  for (const r of t.remove || []) ctx.add(r, true);
}

function recordVars(seg, ps, ctx) {
  const t = seg.toks;
  if (ps) {
    if (t.length === 3 && /^\$[A-Za-z_]\w*$/.test(t[0]) && t[1] === "=") ctx.vars[t[0].slice(1)] = expand(t[2], ctx);
    else if (/^\$[A-Za-z_]\w*$/.test(t[0]) && t[1] === "=") delete ctx.vars[t[0].slice(1)];
    return;
  }
  const words = ["export", "local", "declare", "readonly"].includes(t[0]) ? t.slice(1) : t;
  if (words.length && words.every((x) => /^[A-Za-z_]\w*=/.test(x))) {
    for (const x of words) { const k = x.indexOf("="); ctx.vars[x.slice(0, k)] = expand(x.slice(k + 1), ctx); }
  }
  if (t[0] === "for" && t[2] === "in") ctx.vars[t[1]] = t.slice(3, 23).flatMap((x) => expand(x, ctx)).slice(0, 20);
}

// 보호 파일에 쓰거나 지우면 이유와 대상을, 아니면 null
function protectedWrite(command, ps, input, config) {
  const found = [];
  const seen = new Set();
  const ctx = {
    cwd: typeof input.cwd === "string" && input.cwd ? input.cwd : projectDir(input),
    ps, vars: homeVars(),
    add(tok, remove) {
      const id = `${remove}|${ctx.cwd}|${tok}`;
      if (seen.has(id)) return;
      seen.add(id);
      for (const v of expand(tok.replace(/::\$DATA$/i, ""), ctx)) found.push({ abs: toAbs(v, ctx), tok: v, remove });
    }
  };
  walk(command, ps, ctx, 0);
  found.sort((a, b) => PATHY.test(b.abs) - PATHY.test(a.abs));
  for (const f of found.slice(0, MAX_TARGETS)) {
    for (const abs of globbed(f.abs)) {
      const hit = protectedHit(input, config, abs, f.remove);
      if (!hit) continue;
      const what = f.remove ? "지우거나 옮기는" : "쓰는";
      return hit.kind === "path"
        ? { why: `보호 경로에 ${what} 명령 (${hit.path}, 규칙: ${hit.rule})`, part: f.tok }
        : { why: `${hit.which}에 ${what} 명령. 안전장치를 끌 수 있어서 사람이 직접 고칩니다 (${hit.path})`, part: f.tok };
    }
  }
  return null;
}

module.exports = { protectedWrite };
