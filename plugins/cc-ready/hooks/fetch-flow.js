// 어떤 내용(인터넷에서 받은 것, 문서로 쓰는 heredoc 본문)이 명령이나 코드로 실행되는 곳까지 흘러가는지 따라간다.
// 막을지 정하는 검사가 아니라, 다른 검사가 막은 명령을 풀어 줘도 되는지 보는 검사다. 그래서 모르는 것은 모두 "흘러갈 수 있다"로 답한다.
//   흐름: 파이프, 변수(V=$(...)), 저장한 파일(> f, tee f, 코드의 open("f","w")), 함수, 반복문, <( ) 와 >( )
//   실행: 셸의 표준 입력과 -c, eval, source, 값을 모르는 명령 이름, 저장한 파일 실행, 인터프리터의 코드
const { split, base, head } = require("./shell");
const { parse, eachStage, cutDocs } = require("./bash-tree");
const { SAFE_ENV, RISKY_ENV, SCRIPT_EXT, langOf, readArgs, harmlessCode, codeWrites } = require("./inline-code");

const FETCH = new Set(["curl", "wget", "iwr", "irm", "invoke-webrequest", "invoke-restmethod"]);
const FETCH_WORD = /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b|net\.webclient/i;
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish"]);
// 받은 것을 넘기면 실행할 수 있는 명령
const EXECS = new Set(["busybox", "su", "ssh", "pwsh", "powershell", "cmd", "parallel", "iex", "invoke-expression", "php", "lua", "deno", "bun",
  "osascript", "crontab", "at", "batch", "expect", "tclsh", "script", "tmux", "screen"]);
// 읽어서 보여 주기만 하는 명령
const READERS = new Set(["diff", "cmp", "comm", "grep", "egrep", "fgrep", "rg", "jq", "cat", "head", "tail", "wc", "sort", "uniq", "cut", "tr", "nl", "tac", "rev",
  "column", "fold", "paste", "join", "md5sum", "sha1sum", "sha256sum", "cksum", "file", "xxd", "od", "hexdump", "base64", "iconv", "strings", "echo", "printf",
  "test", "[", "[[", ":", "ls", "stat", "du", "true", "false", "basename", "dirname"]);
// 파일 내용을 내보내는 명령. 저장한 파일이 있으면 그 내용일 수 있다고 본다 (cat "$F", grep -rh . 폴더)
const FILE_READERS = new Set(["cat", "head", "tail", "sort", "uniq", "cut", "tr", "nl", "tac", "rev", "grep", "egrep", "fgrep", "rg", "jq", "paste", "join", "column",
  "fold", "strings", "base64", "xxd", "sed", "awk", "gawk", "find", "git", "iconv", "diff"]);
const COPIES = new Set(["cp", "mv", "ln", "install", "dd", "tar", "unzip", "rsync", "split", "csplit", "gunzip", "gzip", "7z", "patch"]);
const CODE_FILE = /^\.(bash|zsh|ksh|profile|inputrc)|\.(sh|bash|zsh|ps1|psm1|bat|cmd|py|pyw|pth|js|cjs|mjs|ts|cts|mts|jsx|tsx|pl|pm|rb|php|lua|vbs|exe)$/i;
const DOC_FILE = /\.(md|markdown|txt|rst|adoc|json|jsonl|csv|tsv|log|html?)$/i;
const RUN_BY_NAME = /^(package|composer|deno|tasks|launch|settings|settings\.local|cc-ready|team-ai|\.mcp)\.json$/i; // 문서처럼 생겼지만 실행할 명령을 담는 파일
const RUNS_TEXT = /\b(exec|eval|compile|system|popen|subprocess|spawn|runpy|import_module|__import__|child_process|Function|vm)\b/;
const NO_FILE = /^(\/dev\/(null|stdout|stderr|tty|fd\/\d+)|nul|\$null)$/i;
const MAX_STEPS = 20000;

class Runs extends Error {}
const runs = () => { throw new Runs("실행될 수 있음"); };

class Flow {
  // mode "fetch": 내려받은 것을 따라간다. mode "doc": heredoc 하나(doc)의 본문을 따라간다
  constructor(mode, doc) {
    Object.assign(this, { mode, doc, vars: new Set(), allVars: false, files: new Set(), anyFile: false, funcs: new Map(), lits: new Map(), steps: 0, calls: 0 });
  }

  // 두 번 도는 것은 반복문이나 함수처럼 뒤에서 앞으로 흐르는 경우를 보기 위해서다
  check(body) {
    try { this.program(body, false); this.program(body, false); return true; } catch (e) { if (e instanceof Runs || e instanceof RangeError) return false; throw e; }
  }

  program(body, input) {
    let out = false;
    for (const line of body) {
      let t = input;
      line.forEach((st) => { t = this.stage(st, t); });
      out = out || t;
    }
    return out;
  }

  stage(st, input) {
    if (++this.steps > MAX_STEPS) runs();
    if (st.type === "func") { this.funcs.set(st.name, st.body); return false; }
    if (st.type === "cmd") return this.command(st, input);
    if (st.loop) {
      const ws = st.loop.words.map((w) => ({ w, ...this.word(w) }));
      if (st.loop.name && ws.some((x) => x.t)) this.vars.add(st.loop.name);
      else if (st.loop.name) this.literal(st.loop.name, ws);
    }
    const r = this.redirects(st.redirs, input);
    const out = this.program(st.body, r.input);
    this.save(r.outs, out);
    for (const s of r.sinks) this.program(s, out || r.input);
    return out;
  }

  // ---------- 값과 파일 ----------

  // t: 단어의 글에 섞여 들어옴, f: <( ) 로 그 내용을 담은 파일 이름이 됨
  word(w) {
    let t = w.vars.some((v) => this.vars.has(v)) || (this.allVars && w.live);
    let f = false;
    const sinks = [];
    for (const s of w.subs) {
      if (s.kind === ">") { sinks.push(s.body); continue; }
      const out = this.program(s.body, false);
      if (s.kind === "<") f = f || out; else t = t || out;
    }
    return { t, f, sinks };
  }

  // 변수에 글자로 넣은 값을 기억해 두었다가 "$CH" 같은 명령 이름을 풀 때 쓴다
  literal(name, ws) {
    const all = ws.every((x) => !x.w.live) ? ws.map((x) => x.w.text) : null;
    const old = this.lits.get(name);
    this.lits.set(name, all && old !== null ? (old || []).concat(all).slice(0, 50) : null);
  }

  // 단어가 가리킬 수 있는 파일 이름들. 알 수 없으면 null
  names(w) {
    const only = /^\$\{?([A-Za-z_]\w*)\}?$/.exec(w.text);
    const texts = only && this.lits.get(only[1]) ? this.lits.get(only[1]) : [w.text];
    const out = texts.map((t) => t.split(/[\\/]/).pop().toLowerCase());
    return out.some((n) => !n || /[$`*?[\]{}]/.test(n)) ? null : out;
  }

  // 실행하려는 파일이 저장한 파일일 수 있는가
  isSaved(w) {
    if (this.anyFile) return true;
    if (!this.files.size) return false;
    const n = this.names(w);
    return !n || n.some((x) => this.files.has(x));
  }
  // 인자에 저장한 파일 이름이 적혀 있는가
  mentions(text) {
    const low = text.toLowerCase();
    for (const f of this.files) if (low.includes(f)) return true;
    return /[*?]/.test(text) && !/\s/.test(text) && this.files.size > 0;
  }
  hasFiles() { return this.anyFile || this.files.size > 0; }
  dirty() { return this.hasFiles() || this.vars.size > 0 || this.allVars; }

  saveName(n) {
    if (this.mode === "doc" && !DOC_FILE.test(n)) runs();
    if (CODE_FILE.test(n)) this.anyFile = true;
    this.files.add(n);
  }
  save(outs, dirty) {
    for (const o of outs) {
      if (!dirty && !o.t) continue;
      if (NO_FILE.test(o.w.text)) continue;
      const n = o.t ? null : this.names(o.w);
      if (n) n.forEach((x) => this.saveName(x));
      else if (this.mode === "doc") runs();
      else this.anyFile = true;
    }
  }

  // 실행되는 글(-c 'cmd', eval 'cmd')에 따라가는 것이 섞여 있거나, 그 안에서 또 내려받으면 여기서는 판단하지 않는다
  text(t) {
    if (this.mode === "fetch" && FETCH_WORD.test(t)) runs();
    if (this.anyFile || this.mentions(t)) runs();
    for (const v of this.vars) if (new RegExp("\\b" + v.replace(/\W/g, "\\$&") + "\\b").test(t)) runs();
    if (this.allVars) runs();
  }

  redirects(redirs, input) {
    const r = { input, outs: [], doc: null, here: null, has: false, sinks: [] };
    for (const d of redirs) {
      if (d.doc) {
        r.input = d.doc === this.doc || d.doc.vars.some((v) => this.vars.has(v)) || (this.allVars && d.doc.vars.length > 0);
        r.doc = d.doc.body; r.here = null; r.has = true;
        continue;
      }
      const e = { w: d.word, ...this.word(d.word) };
      r.sinks.push(...e.sinks);
      if (d.op === "<<<") { r.input = e.t; r.here = e; r.doc = null; r.has = true; }
      else if (d.op === "<" || d.op === "<>") { r.input = e.t || e.f || this.isSaved(d.word); r.doc = r.here = null; r.has = true; }
      if (/>/.test(d.op) && !(/&$/.test(d.op) && /^(\d+|-)$/.test(d.word.text)) && !d.word.subs.some((s) => s.kind === ">")) r.outs.push(e);
    }
    return r;
  }

  // ---------- 명령 하나 ----------

  command(st, input) {
    const ws = st.words.map((w) => ({ w, ...this.word(w) }));
    const r = this.redirects(st.redirs, input);
    const texts = ws.map((x) => x.w.text);
    const h = head(texts);
    const out = this.run(ws, h, r, st);
    this.save(r.outs, out);
    for (const s of ws.flatMap((x) => x.sinks).concat(r.sinks)) this.program(s, out || r.input);
    return out;
  }

  run(ws, h, r, st) {
    const pre = ws.slice(0, h.at), name = ws[h.at], args = ws.slice(h.at + 1);
    const wraps = pre.filter((x) => !/^[A-Za-z_]\w*(\[[^\]]*\])?\+?=/.test(x.w.text)).map((x) => base(x.w.text));
    const argT = args.some((x) => x.t), argF = args.some((x) => x.f);
    const got = r.input || argT || argF || pre.some((x) => x.t);
    this.assign(ws);
    if (!name) {
      // 대입만 있거나, exec > 파일 처럼 셸 자체의 입출력을 바꾸는 것
      if (wraps.length && (st.redirs.length || r.input || pre.some((x) => x.t || this.mentions(x.w.text)))) runs();
      return r.input; // $(< 파일) 은 그 내용을 내보낸다
    }
    if (name.t || name.f || pre.some((x) => x.f) || /\s/.test(name.w.text)) runs();
    const cmd = h.name;
    const odd = name.w.live || /[*?[\]{}]/.test(cmd) && cmd !== "[" && cmd !== "[[";
    if (odd) {
      if (got) runs();
      const known = this.names(name.w);
      if (this.anyFile || (known ? known.some((n) => this.files.has(n)) : this.files.size)) runs();
      return false;
    }
    if (this.funcs.has(cmd)) return this.call(cmd, args, r.input);
    if (this.files.has(cmd) || this.files.has(name.w.text.toLowerCase())) runs();
    if (/[\\/]/.test(name.w.text) && this.anyFile && !READERS.has(cmd)) runs();

    // xargs, find -exec: 받은 글이 인자나 파일이 되어 명령으로 넘어간다
    if (wraps.includes("xargs") && (r.input || this.dirty()) && !READERS.has(cmd)) runs();
    if (wraps.includes("env") && pre.some((x) => /^(-S|--split)/.test(x.w.text))) runs();
    if (cmd === "find" && this.dirty() && args.some((x) => /^-(exec|execdir|ok|okdir)$/.test(x.w.text))) runs();

    const lang = langOf(cmd);
    // BASH_ENV=파일 bash 처럼 환경 변수로 넘기는 것
    if ((SHELLS.has(cmd) || EXECS.has(cmd) || lang) && pre.some((x) => this.mentions(x.w.text))) runs();
    if (SHELLS.has(cmd)) return this.shell(args, r, argT);
    if (lang) return this.interpreter(lang, pre, wraps, args, r);
    if (cmd === "source" || cmd === ".") {
      const f = args[0];
      if (!f || f.t || f.f || this.isSaved(f.w) || (/^\/(dev|proc)\//.test(f.w.text) && r.input)) runs();
      return false;
    }
    if (cmd === "eval" || cmd === "trap") {
      if (got) runs();
      this.text(args.map((x) => x.w.text).join(" "));
      return false;
    }
    if (EXECS.has(cmd)) {
      if (got || (this.dirty() && args.some((x) => this.isSaved(x.w)))) runs();
      this.text(args.map((x) => x.w.text).join(" "));
      return false;
    }
    return this.plain(cmd, args, r, got, argT, argF);
  }

  call(name, args, input) {
    if (++this.calls > 200) runs();
    if (args.some((x) => x.t || x.f)) for (const v of ["@", "*", "1", "2", "3", "4", "5", "6", "7", "8", "9"]) this.vars.add(v);
    return this.stage(this.funcs.get(name), input);
  }

  assign(ws) {
    for (const x of ws) {
      const m = /^([A-Za-z_]\w*)(?:\[[^\]]*\])?\+?=/.exec(x.w.text);
      if (!m) { if (/^(export|declare|typeset|local|readonly|env)$/.test(x.w.text) || x.w.text.startsWith("-")) continue; break; }
      if (x.t || x.f) this.vars.add(m[1]);
      else this.literal(m[1], [{ w: { live: x.w.live, text: x.w.text.slice(m[0].length) } }]);
    }
  }

  shell(args, r, argT) {
    const c = args.findIndex((x) => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(x.w.text));
    if (c >= 0) {
      const code = args[c + 1];
      if (!code || code.t || code.f || r.input) runs();
      this.text(code.w.text);
      return argT;
    }
    const k = args.findIndex((x) => !/^[-+]/.test(x.w.text));
    const f = args[k];
    if (!f || args.slice(0, k).some((x) => /^-[a-zA-Z]*s/.test(x.w.text)) || /^\/(dev|proc)\//.test(f.w.text)) {
      if (r.input || this.anyFile || args.some((x) => x.t || x.f)) runs();
      if (r.doc !== null) this.text(r.doc);
      if (r.here) this.text(r.here.w.text);
      return false;
    }
    // 셸 스크립트는 표준 입력으로 받은 줄을 실행하는 일이 흔해서, 받은 것을 흘려 넣으면 풀어 주지 않는다
    if (f.t || f.f || r.input || args.slice(0, k).some((x) => x.t) || this.isSaved(f.w)) runs();
    return argT;
  }

  interpreter(lang, pre, wraps, args, r) {
    const texts = args.map((x) => x.w.text);
    const p = readArgs(lang, texts);
    const got = r.input || args.some((x) => x.t || x.f);
    const until = p.at.length ? p.at[p.at.length - 1] : args.length - 1;
    // 받은 것을 넘길 때는 래퍼, 모르는 환경 변수, 값을 모르는 옵션이 없어야 한다
    const clean = !wraps.length && pre.every((x) => SAFE_ENV.test(x.w.text)) && !RISKY_ENV.test(this.src) && args.slice(0, lang === "perl" || lang === "ruby" ? args.length : until).every((x) => !x.w.live);
    if (p.kind === "info") return false;
    if (p.kind === "unknown") { if (got || this.dirty()) runs(); return false; }
    if (p.kind === "code") {
      const codes = p.at.map((i) => args[i]);
      if (codes.some((x) => x.t || x.f)) runs();
      const harmless = codes.every((x) => !x.w.live && harmlessCode(lang, x.w.text));
      const seen = got || texts.some((t) => this.mentions(t));
      if (got && !(clean && harmless)) runs();
      if (!harmless) codes.forEach((x) => this.text(x.w.text));
      if (seen) for (const x of codes) this.codeSaves(lang, x.w.text);
      return seen || this.hasFiles(); // 이름을 만들어 저장한 파일을 읽을 수도 있다
    }
    if (p.kind === "script") {
      const f = args[p.at[0]];
      if (f.t || f.f || this.isSaved(f.w)) runs();
      if (got && !(clean && SCRIPT_EXT[lang].test(f.w.text) && !/[*?[\]{}]/.test(f.w.text) && !/:\/\//.test(f.w.text) && this.names(f.w))) runs();
      return got || this.hasFiles();
    }
    if (p.kind === "module") {
      const rest = args.slice(p.at[0] + 1);
      const json = lang === "python" && texts[p.at[0]] === "json.tool";
      if (this.anyFile || ((got || rest.some((x) => this.mentions(x.w.text))) && !(clean && json))) runs();
      // python -m json.tool 입력 출력: 두 번째 이름은 쓰는 파일이다
      const ops = rest.filter((x) => x.w.text === "-" || !x.w.text.startsWith("-"));
      if (json && ops.length > 1) this.save(ops.slice(1), true);
      return json;
    }
    // 표준 입력을 코드로 실행한다. heredoc으로 적어 준 코드면 그 코드를 본다
    if (r.input) runs();
    const code = r.doc !== null ? r.doc : r.here ? r.here.w.text : null;
    if (code !== null && (RUNS_TEXT.test(code) || (this.mode === "fetch" && FETCH_WORD.test(code)))) this.text(code);
    if (args.some((x) => x.t || x.f) && (code === null || RUNS_TEXT.test(code))) runs();
    return got || this.hasFiles();
  }

  codeSaves(lang, code) {
    const w = codeWrites(lang, code);
    if (w.unknown) { if (this.mode === "doc") runs(); this.anyFile = true; }
    for (const f of w.files) this.saveName(f.split(/[\\/]/).pop().toLowerCase());
  }

  plain(cmd, args, r, got, argT, argF) {
    const texts = args.map((x) => x.w.text);
    const named = texts.some((t) => this.mentions(t));
    if (argF && !READERS.has(cmd)) runs();
    // winpty bash, setsid sh 처럼 모르는 래퍼로 셸을 부르는 것
    if ((got || this.dirty()) && !READERS.has(cmd) && !["git", "gh"].includes(cmd) && texts.some((t) => SHELLS.has(base(t)) || EXECS.has(base(t)) || langOf(base(t)))) runs();
    if (this.mode === "doc" && (got || named) && !READERS.has(cmd) && !(cmd === "git" && /^(add|commit|diff|status|log|show|rm|stash)$/.test(texts[0])) &&
        !(cmd === "gh" && /^(pr|issue|release|gist)$/.test(texts[0])) && !["tee", "rm", "cd"].includes(cmd)) runs();
    // 다른 명령에 글로 넘긴 셸 명령 (docker run img sh -c 'bash <(curl ...)')
    if (this.mode === "fetch" && !READERS.has(cmd) && !["git", "gh", "sed", "awk"].includes(cmd) &&
        texts.some((t) => FETCH_WORD.test(t) && /\|\s*(sudo\s+)?\w*sh\b|<\(|\$\(|\beval\b/.test(t))) runs();
    // 스크립트 파일로 쓰는 본문 안의 내려받기는 원래 검사에 맡긴다
    if (r.doc !== null && this.mode === "fetch" && FETCH_WORD.test(r.doc)) runs();
    if (got && /^g?awk$|^mawk$/.test(cmd) && texts.some((t) => /system\s*\(|\||getline/.test(t))) runs();
    if (got && /^g?awk$|^mawk$/.test(cmd) && texts.some((t) => />/.test(t))) this.anyFile = true;
    if (got && cmd === "sed" && texts.some((t) => /s([^\w\s]).*\1.*\1\w*[ew]|(^|[;\d/])\s*[ewW](\s|$)/.test(t))) runs();
    if (cmd === "tee") { this.save(args.filter((x) => !x.w.text.startsWith("-")), r.input); return r.input; }
    if (["read", "mapfile", "readarray"].includes(cmd) && r.input) {
      for (const t of ["REPLY", "MAPFILE", ...texts]) if (/^[A-Za-z_]\w*$/.test(t)) this.vars.add(t);
      return false;
    }
    if (cmd === "printf" && argT && texts[0] === "-v" && texts[1]) this.vars.add(texts[1]);
    if (cmd === "set" && argT) this.allVars = true;
    if (["export", "declare", "typeset", "local", "readonly"].includes(cmd)) return false;
    if (COPIES.has(cmd) && (got || named)) { if (this.mode === "doc") runs(); this.anyFile = true; }
    if (this.mode === "fetch" && FETCH.has(cmd)) { this.download(cmd, args); return true; }
    return got || named || (this.hasFiles() && FILE_READERS.has(cmd));
  }

  // curl -o f, curl -O, wget: 내려받아 저장하는 파일
  download(cmd, args) {
    const outs = [];
    let named = false;
    args.forEach((x, i) => {
      const t = x.w.text;
      if (cmd === "curl" ? /^(-[a-zA-Z]*o|--output)$/.test(t) : /^(-[a-zA-Z]*O|--output-document)$/.test(t)) { named = true; if (args[i + 1] && args[i + 1].w.text !== "-") outs.push(args[i + 1]); }
      else if (/^--output(-document)?=/.test(t) || (cmd === "curl" && /^-o./.test(t))) { named = true; outs.push({ w: { ...x.w, text: t.replace(/^--output(-document)?=|^-o/, "") } }); }
      else if (cmd === "curl" && /^(-[a-zA-Z]*[OJ][a-zA-Z]*|--remote-name(-all)?)$/.test(t)) this.anyFile = true;
    });
    if (cmd === "wget" && !named) this.anyFile = true;
    this.save(outs, true);
  }
}

// Bash: 명령 전체에서 내려받은 것이 실행되지 않는다고 볼 수 있는가
function bashOnlyReads(cmd) {
  const tree = parse(cmd);
  if (!tree) return false;
  const flow = new Flow("fetch");
  flow.src = cmd;
  return flow.check(tree.body);
}

// 문서 파일로만 가는 heredoc 본문을 뺀 명령. 뺄 것이 없으면 그대로 돌려준다.
// cat > a.md <<'EOF', tee a.txt <<'EOF' 처럼 맨 바깥에서 문서에 쓰고, 그 문서가 같은 명령 안에서 실행되지 않을 때만 뺀다
function dropDocFiles(cmd) {
  if (!cmd.includes("<<")) return cmd;
  const tree = parse(cmd);
  if (!tree || !tree.docs.length) return cmd;
  const drop = [];
  eachStage(tree.body, (st, later, top) => {
    if (!top || st.type !== "cmd" || drop.length >= 20) return;
    const words = st.words.map((w) => w.text);
    const doc = st.redirs.filter((r) => r.doc || r.op === "<" || r.op === "<<<");
    if (doc.length !== 1 || !doc[0].doc) return;
    const outs = st.redirs.filter((r) => r.word && />/.test(r.op) && !/^(\d+|-)$/.test(r.word.text)).map((r) => r.word);
    if (words[0] === "tee") outs.push(...st.words.slice(1).filter((w) => w.text !== "-a"));
    else if (words.length !== 1 || words[0] !== "cat") return;
    const files = outs.filter((w) => !NO_FILE.test(w.text));
    const isDoc = (w) => { const n = w.text.split(/[\\/]/).pop(); return !w.subs.length && !/[$`*?[\]{}]/.test(n) && DOC_FILE.test(n) && !RUN_BY_NAME.test(n); };
    if (!files.length || !files.every(isDoc)) return;
    const flow = new Flow("doc", doc[0].doc);
    flow.src = cmd;
    if (flow.check(tree.body)) drop.push(doc[0].doc);
  });
  return drop.length ? cutDocs(cmd, drop) : cmd;
}

// ---------- PowerShell ----------
// 구조를 읽는 파서가 없어서 더 좁게 본다. 받은 것을 넘겨받는 인터프리터가 모두 읽기만 하는 코드여야 하고,
// 결과가 화면으로만 가면 옆의 명령은 보지 않는다. 변수나 파일에 담거나 블록 안이면 실행하는 명령이 하나도 없어야 한다
const PS_SHOW = new Set(["select-object", "select", "select-string", "sls", "where-object", "sort-object", "sort", "measure-object", "measure", "format-table", "ft",
  "format-list", "fl", "out-string", "out-host", "out-null", "convertfrom-json", "convertto-json", "findstr", "group-object", "write-output"]);
const PS_TEXT = new Set(["git", "gh", "echo", "write-host", "write-output", "select-string", "sls"]);
const PS_RUNS = /\b(iex|invoke\w*|icm|start-process|saps|start|start-job|powershell|pwsh|cmd|wsl|sh|bash|python\d*|node|perl|ruby|scriptblock|add-type|import-module|ipmo|new-object|set-alias|schtasks)\b|\.(ps1|psm1|bat|cmd|exe|sh|py|js|vbs)\b/i;

function psOnlyReads(cmd) {
  if (cmd.includes("--%") || RISKY_ENV.test(cmd) || /[‘-„]/.test(cmd) || /@['"][ \t]*\r?\n/.test(cmd)) return false;
  const { segs, unclosed, amps } = split(cmd, true);
  if (unclosed) return false;
  // 따옴표 안의 $(irm ...) 나 다른 명령에 글로 넘긴 내려받기는 구간으로 나뉘지 않는다
  for (const s of segs) for (let n = 0; n < s.toks.length; n++) {
    if (FETCH_WORD.test(s.toks[n]) && (s.live[n] ? /\$\(/.test(s.toks[n]) : /\s/.test(s.toks[n]) && !PS_TEXT.has(base(s.toks[0])))) return false;
  }
  const safe = new Set();
  let strict = false;
  for (let i = 0; i < segs.length; i++) {
    const line = [segs[i]];
    while (segs[i].sep === "|" && i + 1 < segs.length) line.push(segs[++i]);
    const names = line.map((s, k) => {
      const t = s.args;
      const at = k === 0 && /^\$\w+$/.test(t[0] || "") && t[1] === "=" ? 2 : 0;
      if (at) strict = true;
      return { name: base(t[at] || ""), args: t.slice(at + 1), live: s.argLive.slice(at + 1) };
    });
    const from = names.findIndex((n) => FETCH.has(n.name));
    if (from < 0) continue;
    for (let k = from; k < line.length; k++) {
      const s = line[k], n = names[k];
      if (s.outs.some((o) => !NO_FILE.test(o)) || s.blocks.length || s.depth) strict = true;
      if (k === from) { safe.add(s); continue; }
      const lang = langOf(n.name);
      if (!lang) { if (!PS_SHOW.has(n.name)) strict = true; continue; }
      if (n.live.some(Boolean) || !psReads(lang, n.args)) return false;
      if (readArgs(lang, n.args).kind === "code") { const w = codeWrites(lang, n.args.join("\n")); if (w.unknown || w.files.length) strict = true; }
      safe.add(s);
    }
  }
  if (!strict) return true;
  if (amps) return false;
  return segs.every((s) => safe.has(s) || !(PS_RUNS.test(s.toks.join(" ")) || s.toks[0] === "." || /^\.{0,2}[\\/]/.test(s.toks[0])));
}

function psReads(lang, args) {
  const p = readArgs(lang, args);
  if (p.kind === "module") return lang === "python" && args[p.at[0]] === "json.tool" && args.slice(p.at[0] + 1).filter((a) => !a.startsWith("-")).length < 2;
  if (p.kind === "script") return SCRIPT_EXT[lang].test(args[p.at[0]]) && !/:\/\/|[*?]/.test(args[p.at[0]]);
  if (p.kind !== "code") return false;
  // Windows PowerShell은 따옴표가 든 인자를 넘길 때 " 를 잃어버린다. ev"al 이 eval이 되고, 뒤의 -r 이 옵션이 될 수 있다
  return p.at.every((i) => harmlessCode(lang, args[i]) && harmlessCode(lang, args[i].replace(/\\?"/g, "")) && !(lang !== "python" && /"\s+-/.test(args[i])));
}

module.exports = { FETCH, bashOnlyReads, psOnlyReads, dropDocFiles };
