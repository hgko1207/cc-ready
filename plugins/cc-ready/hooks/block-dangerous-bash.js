// PreToolUse(Bash|PowerShell): 되돌리기 어려운 명령 차단
// 명령을 셸 문법(따옴표·이스케이프·구간·명령 치환)에 맞춰 나눠 해석한다.
// 해석할 수 없는 형태에 위험한 명령어가 섞여 있으면 막는다(fail-closed).
// 모든 검사는 입력 길이에 비례하는 시간 안에 끝나야 한다 (훅이 시간 초과되면 차단 없이 통과되기 때문).
const path = require("path");
const { spawnSync } = require("child_process");
const { readInput, loadConfig, projectDir, globToRegExp } = require("./lib");
const { split, base, head } = require("./shell");
const { FETCH, bashOnlyReads, psOnlyReads, dropDocFiles } = require("./fetch-flow");
const { protectedWrite } = require("./shell-writes");

const input = readInput();
const command = input.tool_input && typeof input.tool_input.command === "string" ? input.tool_input.command : "";
if (!command) process.exit(0);
const IS_PS = input.tool_name === "PowerShell";
const MAX_LEN = 60000;
const LONG = 20000; // 이보다 긴 명령은 0.7.4까지 모두 막았다. 지금은 heredoc 본문까지 검사하고 통과시킨다
const MAX_DEPTH = 6;
const UNCLOSED = "따옴표가 닫히지 않아 해석할 수 없는 명령";

function block(why, part) {
  const shown = part ? masked(part) : "";
  process.stderr.write(
    `팀 안전 규칙으로 차단된 명령입니다: ${why}${shown ? ` (막힌 부분: ${shown})` : ""}. ` +
      `필요하면 사용자에게 명령을 보여 주고 직접 실행해 달라고 요청하세요.\n`
  );
  process.exit(2);
}

// 막힌 부분을 앞 60자만 보여 준다. 비밀값이 대화에 남지 않게 KEY=값, 따옴표 안의 긴 값, 토큰 모양의 글자는 가린다
const SHOW = 60;
function masked(part) {
  let t = part.slice(0, 2000).replace(/__CCREADY_DOC__/g, "…").replace(/\s+/g, " ").trim();
  t = t.replace(/\b(bearer|basic|token)\s+[^\s'"]+/gi, "$1 ***")
    .replace(/:\/\/[^\s/@'"]+@/g, "://***@")
    .replace(/((?:^|\s)-{1,2}[\w-]*(?:pass|passwd|password|token|secret|key|user|otp)[\w-]*[= ])("[^"]*"?|'[^']*'?|\S+)/gi, "$1***")
    .replace(/([\w$][\w.:-]*)=("[^"]*"?|'[^']*'?|[^\s'";|&)]+)/g, "$1=***")
    .replace(/"[^"]*"?|'[^']*'?/g, (m) => (m.length > 21 ? `${m[0]}***${m[0]}` : m))
    .replace(/\b(sk|pk|rk|ghp|gho|ghs|github_pat|npm|xox[abp]|AKIA|AIza|eyJ)[\w.-]{8,}/g, "$1***")
    .replace(/[A-Za-z0-9+/_-]{24,}={0,2}/g, (m) => (/\d/.test(m) && /[A-Za-z]/.test(m) && !/[/].*[/]/.test(m) ? "***" : m));
  return t.length > SHOW ? t.slice(0, SHOW) + "…" : t;
}

const config = loadConfig(input);
if (config.error) block(`팀 설정을 읽을 수 없어 모든 명령을 막았습니다 (${config.error}). 사람이 .claude/cc-ready.json을 직접 고쳐야 합니다`);
if (command.length > MAX_LEN) block("명령이 너무 길어 검사할 수 없습니다");

// ---------- 대상 판단 ----------

// 루트·홈·드라이브·현재/상위 디렉터리처럼 통째로 지우면 안 되는 대상인가 (정규식 반복 없이 선형 처리)
function isRootish(tok) {
  let t = tok.replace(/^-(literal)?path:/i, "").trim();
  if (!t) return false;
  t = t.replace(/^%(\w+)%/, (_, v) => "$env:" + v);
  t = t.replace(/^\$\{(env:)?(\w+)\}/i, (_, e, v) => "$" + (e || "") + v);
  t = t.replace(/^\$(userprofile|homedrive|homepath|systemdrive|systemroot)\b/i, (_, v) => "$env:" + v);
  t = t.split("\\").join("/");
  if (t.startsWith("//")) {
    const parts = t.slice(2).split("/").filter((p) => p && p !== "*" && p !== "*.*");
    return parts.length <= 2; // \\server 또는 \\server\share 전체
  }
  let prefix = "";
  let rest = t;
  if (/^[a-z]:/i.test(t)) { prefix = t.slice(0, 2); rest = t.slice(2) || "/"; }
  let n = path.posix.normalize(rest);
  let e = n.length;
  while (e > 0 && (n[e - 1] === "/" || n[e - 1] === "*" || n[e - 1] === ".")) e--;
  n = n.slice(0, e);
  // 사용자 폴더 전체 또는 한 사람의 홈 폴더 (C:\Users\me, /c/Users/me, /home/me, /Users/me, /root)
  if (prefix) return n === "" || /^\/users(\/[^/]+)?$/i.test(n);
  if (n === "" || n === "~") return true;
  if (/^\/[a-z]$/i.test(n)) return true; // Git Bash 드라이브 /c
  if (/^(\/[a-z])?\/users(\/[^/]+)?$/i.test(n) || /^\/home(\/[^/]+)?$/.test(n) || n === "/root") return true;
  return /^\$(home|env:userprofile|env:homepath|env:homedrive|env:systemdrive|env:systemroot)$/i.test(n);
}

// ---------- 규칙 ----------

const RM = new Set(["rm", "remove-item", "ri", "del", "erase", "rd", "rmdir"]);
const CMD_STYLE = new Set(["del", "erase", "rd", "rmdir"]);
const RUNNERS = new Set(["sh", "bash", "zsh", "dash", "python", "python3", "node", "perl", "ruby", "iex", "invoke-expression", "powershell", "pwsh"]);
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const SQL = new Set(["psql", "mysql", "mariadb", "sqlite3", "sqlcmd", "mongosh", "mongo", "clickhouse-client", "cockroach", "snowsql", "bq"]);
const SQL_DROP = /\b(drop\s+(table|database|schema)|truncate\s+(table\s+)?\w|dropdatabase\s*\()/i;
const DANGER_WORDS = /\b(rm|remove-item|ri|del|erase|rd|rmdir|git|drop|truncate|format-volume|mkfs\w*|dd|chmod|terraform|kubectl)\b/i;
const FIND_FILTERS = new Set(["-name", "-iname", "-path", "-ipath", "-wholename", "-regex", "-iregex", "-newer", "-mtime", "-mmin", "-size", "-user", "-empty", "-perm"]);

function isRecursive(name, args) {
  return args.some((a) =>
    (/^-[a-zA-Z]+$/.test(a) && /[rR]/.test(a) && !/^-f(o(r(c(e)?)?)?)?$/i.test(a) && !/^-verbose$/i.test(a)) ||
    /^--recursive$/i.test(a) ||
    /^-r(e(c(u(r(s(e)?)?)?)?)?)?(:\$true)?$/i.test(a) ||
    (CMD_STYLE.has(name) && /^\/s$/i.test(a))
  );
}

function targetsOf(name, args) {
  return args.filter((a) => {
    if (/^-(literal)?path:/i.test(a)) return true;
    if (a.startsWith("-") || a === "<<<" || a === ">" || a === ">>") return false;
    if (CMD_STYLE.has(name) && /^\/[a-z]$/i.test(a)) return false; // cmd 스타일 옵션 /s /q
    return true;
  });
}

function findDeletesRoot(args) {
  const deleting = args.some((a, i) => a === "-delete" || (["-exec", "-execdir", "-ok", "-okdir"].includes(a) && RM.has(base(args[i + 1] || ""))));
  if (!deleting) return false;
  const starts = [];
  for (const a of args) { if (a.startsWith("-") || a === "!" || a === "(") break; starts.push(a); }
  if (!starts.some(isRootish)) return false;
  return !args.some((a) => FIND_FILTERS.has(a));
}

// 파이프 앞 구간이 루트·홈 같은 대상을 내보내는가 (echo /, gci C:\, find /)
function producesRoot(seg) {
  const { name, args } = head(seg.toks);
  if (name === "find") {
    const starts = [];
    for (const a of args) { if (a.startsWith("-")) break; starts.push(a); }
    return starts.some(isRootish) && !args.some((a) => FIND_FILTERS.has(a));
  }
  // Get-ChildItem . -Recurse -Filter *.tmp 처럼 이름으로 걸러 내보내면 전체 목록이 아니다 (-Filter *, -Include * 는 제외)
  if (["get-childitem", "gci", "ls", "dir"].includes(name)) {
    const k = args.findIndex((a) => /^-(filt|incl)\w*$/i.test(a));
    if (k >= 0 && args[k + 1] && !/^[*.]+$/.test(args[k + 1])) return false;
  }
  return targetsOf(name, args).some(isRootish);
}

function protectedBranch(b) {
  const name = b.replace(/^refs\/heads\//, "");
  return (config.protectedBranches || []).some((g) => globToRegExp(g, false).test(name));
}

function currentBranch(dir) {
  const cwd = dir ? path.resolve(projectDir(input), dir) : projectDir(input);
  for (const args of [["symbolic-ref", "--short", "HEAD"], ["rev-parse", "--abbrev-ref", "HEAD"]]) {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" });
    const b = r.status === 0 && r.stdout.trim();
    if (b && b !== "HEAD") return b;
  }
  return null;
}

function checkGit(args) {
  const VAL = ["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--super-prefix", "--config-env"];
  let i = 0, gitCwd = null;
  while (i < args.length && args[i].startsWith("-")) {
    const o = args[i];
    if (VAL.includes(o)) { if (o === "-C") gitCwd = args[i + 1]; i += 2; } else i++;
  }
  const sub = args[i];
  const rest = args.slice(i + 1);
  const flags = rest.filter((a) => a.startsWith("-"));
  const pos = rest.filter((a) => !a.startsWith("-"));
  const shortLetters = flags.filter((f) => /^-[a-zA-Z]+$/.test(f)).join("");
  const dry = flags.includes("--dry-run") || /n/.test(shortLetters);

  if (sub === "push" && !dry) {
    if (flags.includes("--mirror")) return "저장소 전체 미러 푸시";
    const force = flags.some((f) => /^--force(-with-lease)?(=|$)/.test(f)) || /f/.test(shortLetters);
    const del = flags.includes("--delete") || /d/.test(shortLetters);
    if ((force || del) && (flags.includes("--all") || flags.includes("--branches"))) return "모든 브랜치 강제 푸시·삭제";
    const specs = pos.slice(1); // 첫 위치 인자는 원격 이름
    const risky = [];
    for (const s of specs) {
      const plus = s.startsWith("+");
      const body = plus ? s.slice(1) : s;
      const colon = body.lastIndexOf(":");
      const src = colon >= 0 ? body.slice(0, colon) : body;
      let dst = colon >= 0 ? body.slice(colon + 1) : body;
      if (dst === "HEAD" || dst === "@") dst = currentBranch(gitCwd) || "(현재 브랜치 확인 불가)";
      const deleting = colon >= 0 && src === "";
      if (plus || deleting || force || del) risky.push(dst);
    }
    if ((force || del) && specs.length === 0) risky.push(currentBranch(gitCwd) || "(현재 브랜치 확인 불가)");
    const hit = risky.find((b) => b.startsWith("(") || protectedBranch(b));
    if (hit) return `보호 브랜치 강제 푸시·삭제 (${hit})`;
  }
  if (sub === "reset" && flags.includes("--hard") && pos.some((p) => /^(origin|upstream)\//.test(p))) {
    return "원격 기준 강제 리셋 (로컬 작업 손실)";
  }
  if (sub === "clean" && !dry) {
    const force = /f/.test(shortLetters) || flags.includes("--force");
    const dirs = /[dxX]/.test(shortLetters);
    if (force && dirs) return "추적되지 않은 파일 일괄 삭제";
  }
  return null;
}

// PowerShell의 $x = irm ... 은 대입 뒤의 명령을 본다
const commandName = (toks) => head(/^\$[\w:]+$/.test(toks[0]) && toks[1] === "=" ? toks.slice(2) : toks).name;

// 파이프로 이어진 앞 구간들의 요약. 구간마다 앞을 다시 훑으면 시간이 파이프 개수의 제곱으로 늘어 시간 초과가 난다
const NO_PIPE = { any: false, fetch: false, root: false, drop: false };
function addPipe(p, seg) {
  return {
    any: true,
    fetch: p.fetch || FETCH.has(commandName(seg.toks)),
    root: p.root || producesRoot(seg),
    drop: p.drop || SQL_DROP.test(seg.toks.join(" "))
  };
}

// 받은 내용이 자료로만 쓰이는가. 명령 전체를 한 번만 따라가 보고 기억한다 (fetch-flow.js)
let reads = null;
function onlyReads() {
  if (reads === null) reads = IS_PS ? psOnlyReads(command) : bashOnlyReads(checked);
  return reads;
}

// 막는 이유가 된 부분. 가장 안쪽에서 먼저 찾은 것을 남긴다. weak는 다른 이유가 나오면 바뀌는 것(닫히지 않은 따옴표)
let part = null, weakPart = false;
function mark(text, weak = false) {
  if (part === null || (weakPart && !weak)) { part = text; weakPart = weak; }
}

// 한 구간을 검사. piped는 파이프로 이어진 앞 구간들의 요약(addPipe)
function checkSeg(seg, piped, depth, vars) {
  const toks = seg.toks.map((t) => expandVars(t, vars));
  const { name, args } = head(toks);
  const text = toks.join(" ");

  // 다른 셸·문자열 실행 안의 명령은 그 안을 다시 검사
  if (SHELLS.has(name)) {
    const k = args.findIndex((a) => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a));
    if (k >= 0 && args[k + 1] !== undefined) return analyze(args[k + 1], false, depth + 1);
    const h = args.indexOf("<<<");
    if (h >= 0 && args[h + 1] !== undefined) return analyze(args[h + 1], false, depth + 1);
  }
  if (name === "powershell" || name === "pwsh") {
    if (args.some((a) => /^-(e|ec|en|enc|enco|encod|encode|encoded|encodedc|encodedco|encodedcom|encodedcomm|encodedcomma|encodedcomman|encodedcommand)$/i.test(a))) {
      return "인코딩된 PowerShell 명령 (내용을 검사할 수 없음)";
    }
    const k = args.findIndex((a) => /^-c(o(m(m(a(n(d)?)?)?)?)?)?$/i.test(a));
    if (k >= 0) return analyze(args.slice(k + 1).join(" "), true, depth + 1);
  }
  if (name === "cmd") {
    const k = args.findIndex((a) => /^\/{1,2}[ck]$/i.test(a));
    if (k >= 0) return analyze(args.slice(k + 1).join(" "), false, depth + 1);
  }
  if (name === "eval") return analyze(args.join(" "), false, depth + 1);
  if (name === "iex" || name === "invoke-expression") {
    if (piped.fetch && !onlyReads()) return "인터넷에서 받은 스크립트 바로 실행";
    if (args.length) return analyze(args.join(" "), true, depth + 1);
    if (piped.any) return "파이프로 받은 내용을 그대로 실행 (내용을 검사할 수 없음)";
  }
  // Invoke-Command { ... } / -ScriptBlock { ... } / -ScriptBlock:{...} 안의 명령. 블록이 시작된 자리와 -ScriptBlock 값을 본다
  if (name === "invoke-command" || name === "icm") {
    const off = toks.length - args.length;
    const texts = (seg.blocks || []).filter((b) => b >= off).map((b) => args.slice(b - off).join(" "));
    const k = args.findIndex((a) => /^-sc/i.test(a));
    if (k >= 0) {
      const m = /^-sc\w*:(.+)$/i.exec(args[k]);
      texts.push(m ? [m[1].replace(/^\{+/, "")].concat(args.slice(k + 1)).join(" ") : args.slice(k + 1).join(" "));
    }
    for (const t of texts) {
      const why = analyze(t, true, depth + 1);
      if (why) return why;
    }
  }
  if (name === "start-process") {
    return analyze(args.filter((a) => !a.startsWith("-")).join(" "), IS_PS, depth + 1);
  }

  if (RM.has(name)) {
    const targets = targetsOf(name, args);
    if (isRecursive(name, args) && targets.some(isRootish)) return "루트·홈·드라이브·현재/상위 디렉터리 통째 삭제";
    if (CMD_STYLE.has(name) && targets.some((t) => isRootish(t) && /\*/.test(t))) return "드라이브 전체 파일 삭제";
    if (targets.length === 0 && piped.root) return "루트·홈 디렉터리 목록을 받아 삭제";
  }
  if (name === "find" && findDeletesRoot(args)) return "루트·홈·현재 디렉터리 전체를 찾아 삭제";
  if (name === "git") {
    const why = checkGit(args);
    if (why) return why;
  }
  if (SQL.has(name) && (SQL_DROP.test(text) || piped.drop)) return "데이터베이스 삭제·초기화";
  if (name === "dropdb") return "데이터베이스 삭제";
  if (name === "prisma" && /\bmigrate\s+reset\b/.test(text)) return "데이터베이스 초기화";
  if ((name === "rails" || name === "rake") && /\bdb:(drop|reset)\b/.test(text)) return "데이터베이스 삭제·초기화";
  if (name === "flyway" && args.includes("clean")) return "데이터베이스 초기화";
  if (RUNNERS.has(name) && piped.fetch && !onlyReads()) return "인터넷에서 받은 스크립트 바로 실행";
  if (name === "chmod" && args.some((a) => /^-[a-zA-Z]*R/.test(a) || a === "--recursive") && args.some((a) => /^0?777$/.test(a))) {
    return "전체 권한 개방";
  }
  if (/^mkfs/.test(name) || name === "format-volume" || name === "clear-disk" || name === "remove-partition" ||
      (name === "dd" && args.some((a) => /^of=\/dev\//.test(a))) ||
      (name === "format" && args.some((a) => /^[a-z]:\\?$/i.test(a)))) return "디스크 초기화";
  if ((name === "terraform" || name === "tofu") && ["apply", "destroy"].includes(args.find((a) => !a.startsWith("-")))) return "인프라 변경";
  if (name === "kubectl" && args.includes("delete")) return "클러스터 리소스 삭제";
  if (["npm", "pnpm", "yarn"].includes(name) && args.includes("publish") && !args.includes("--dry-run")) return "패키지 외부 배포";
  if (name === "docker" && args[0] === "push") return "이미지 외부 배포";
  return null;
}

// 변수 대입 추적: X=/ ; rm -rf $X  /  $x = "C:\" ; Remove-Item $x -Recurse
function expandVars(t, vars) {
  if (!t.includes("$")) return t;
  return t.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (m, v) => {
    if (!Object.prototype.hasOwnProperty.call(vars, v)) return m;
    if ((budget -= vars[v].length) < 0) throw new Error(TOO_COMPLEX); // 긴 값을 여러 번 펼쳐 메모리가 바닥나지 않게
    return vars[v];
  });
}

function recordVars(seg, vars, ps) {
  const t = seg.toks;
  if (!ps && t.every((x) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(x))) {
    for (const x of t) { const k = x.indexOf("="); vars[x.slice(0, k)] = x.slice(k + 1); }
  }
  if (ps && t.length >= 3 && /^\$[A-Za-z_]\w*$/.test(t[0]) && t[1] === "=") vars[t[0].slice(1)] = t.slice(2).join(" ");
}

// 한 번의 판정에서 나눠 읽는 글자 수 합의 상한. $( 나 Invoke-Command를 겹쳐 다시 검사할 양이 곱으로 늘어도
// 시간이 입력 길이에 비례하게 한다. 넘으면 막는다
const BUDGET = 600000;
let budget = BUDGET;
const TOO_COMPLEX = "명령이 너무 복잡해 검사할 수 없습니다";

// 주석을 아는 해석과 모르는 해석(0.7.3까지)을 둘 다 본다. 어느 쪽이든 위험한 명령을 찾으면 막는다.
// 주석 판단이 셸과 어긋나는 자리(heredoc 본문의 # 등)가 있어도 숨은 명령을 놓치지 않으려는 것이다.
// 주석을 모르는 해석은 따옴표가 닫히지 않아도 멈추지 않고 드러난 구간을 끝까지 검사한다.
// 주석 규칙은 주석 속 아포스트로피 때문에 "따옴표가 닫히지 않음"으로 막히던 오탐을 푸는 데만 쓰인다
function analyze(cmd, ps, depth) {
  if (depth > MAX_DEPTH) return "명령이 너무 깊게 중첩되어 검사할 수 없습니다";
  if (depth === 0) { budget = BUDGET; part = null; weakPart = false; }
  if ((budget -= cmd.length + 1) < 0) return TOO_COMPLEX;
  const a = split(cmd, ps, true);
  const whyA = scan(cmd, ps, depth, a);
  if ((whyA && whyA !== UNCLOSED) || !a.comments) return whyA;
  if ((budget -= cmd.length + 1) < 0) return TOO_COMPLEX;
  const whyB = scan(cmd, ps, depth, split(cmd, ps, false), true);
  return whyB && whyB !== UNCLOSED ? whyB : whyA;
}

// 글을 코드로 실행하는 자리에 $(curl ...) 이나 그것을 담은 변수가 바로 오면 그 위치, 없으면 -1.
// 글자만 보고 고르는 것이라, 정말 실행되는지는 onlyReads가 정한다
const RUNS_CODE = /\b(?:eval|(?:(?:ba|z|da|k)?sh|python3?|node|perl|ruby)[ \t]+(?:<<<|-[a-z]*[ce]))[ \t]*["']?(?:(?:\$\(|`)[ \t]*(?:curl|wget)\b|\$\{?(\w+))/g;
const FETCHED_VAR = /\b(\w+)=["']?(?:\$\(|`)[ \t]*(?:curl|wget)\b/g;
function runsFetched(cmd) {
  const vars = new Set(Array.from(cmd.matchAll(FETCHED_VAR), (m) => m[1]));
  for (const m of cmd.matchAll(RUNS_CODE)) if (!m[1] || vars.has(m[1])) return m.index;
  return -1;
}

// full이면 따옴표가 닫히지 않아도 구간을 모두 검사한 뒤에 UNCLOSED를 돌려준다
function scan(cmd, ps, depth, { segs, unclosed, openAt }, full = false) {
  const open = () => { mark(cmd.slice(Math.max(cmd.lastIndexOf("\n", openAt) + 1, openAt - 40), openAt + 1), true); return UNCLOSED; };
  if (!full && unclosed && DANGER_WORDS.test(cmd)) return open();

  // 명령 전체에 걸친 패턴: iex (iwr ...) 처럼 괄호로 나뉜 원격 스크립트 실행
  const names = segs.map((s) => commandName(s.toks));
  if (names.some((n) => n === "iex" || n === "invoke-expression") &&
      (names.some((n) => FETCH.has(n)) || /net\.webclient/i.test(cmd)) && !onlyReads()) {
    mark(cmd.slice(segs[names.findIndex((n) => n === "iex" || n === "invoke-expression")].start));
    return "인터넷에서 받은 스크립트 바로 실행";
  }
  const sub = /<\(\s*(curl|wget)\b/i.exec(cmd);
  if (sub && !onlyReads()) {
    mark(cmd.slice(Math.max(cmd.lastIndexOf("\n", sub.index) + 1, sub.index - 20)));
    return "인터넷에서 받은 스크립트 바로 실행";
  }

  // 받은 것을 $( ) 나 변수에 담아 실행: bash -c "$(curl ...)", X=$(curl ...); eval "$X"
  const run = ps ? -1 : runsFetched(cmd);
  if (run >= 0 && !onlyReads()) {
    mark(cmd.slice(run));
    return "인터넷에서 받은 스크립트 바로 실행";
  }

  // 따옴표 안의 명령 치환 $( ... ) 과 `...` 도 다시 검사
  if (/\$\(|`/.test(cmd)) {
    for (const s of segs) for (const t of s.toks) {
      let k = t.indexOf("$(");
      while (k >= 0) {
        const end = t.indexOf(")", k);
        const inner = t.slice(k + 2, end < 0 ? t.length : end);
        const why = analyze(inner, ps, depth + 1);
        if (why) return why;
        k = t.indexOf("$(", k + 2);
      }
    }
  }

  const vars = {};
  let piped = NO_PIPE;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    // 문자열로 만든 스크립트 블록 [scriptblock]::Create('...') / Create($c) 의 인자를 다시 검사 (iex의 인자와 같게)
    if (seg.sep === "(" && i + 1 < segs.length && seg.toks.some((t) => /scriptblock\]::create$/i.test(t))) {
      const why = analyze(segs[i + 1].toks.map((t) => expandVars(t, vars)).join(" "), true, depth + 1);
      if (why) return why;
    }
    const why = checkSeg(seg, piped, depth, vars);
    if (why) { mark((piped.any ? "| " : "") + cmd.slice(seg.start, seg.end)); return why; }
    recordVars(seg, vars, ps);
    piped = seg.sep === "|" ? addPipe(piped, seg) : NO_PIPE;
  }
  return unclosed && DANGER_WORDS.test(cmd) ? open() : null;
}

// ---------- heredoc, here-string 예외 ----------
// 원래 검사가 "따옴표가 닫히지 않음" 하나로 막았을 때만 본다. 커밋, PR 메시지 본문의 don't 같은
// 아포스트로피 때문에 막히던 오탐을 풀기 위한 것이다. 아래 조건을 하나라도 벗어나면 원래 판정(차단)을 그대로 둔다.
//   - 본문을 문자 그대로 넘기는 형태만: Bash <<'EOF', <<"EOF", <<\EOF / PowerShell @'...'@
//   - 명령은 데이터만 다루는 것뿐: git, gh, cat, tee 등 (셸, eval, source, iex는 안 됨)
//   - 해석이 셸마다 갈리는 문법이 본문 밖에 없음: 주석, 중괄호, 백틱, ${ }, $[ ], $(( )), $' ', 프로세스 치환, 둥근 따옴표
//   - heredoc은 MAX_DOCS개까지
// 본문을 자리표시로 바꾼 나머지 명령은 원래 검사로 다시 본다 (git push --force 같은 것은 계속 막힌다).
const DATA_ONLY_BASH = new Set(["git", "gh", "glab", "cat", "tee", "echo", "printf", "cd", "true", "pwd"]);
const DATA_ONLY_PS = new Set(["git", "gh", "glab", "echo", "write-output", "write-host", "set-content", "add-content", "out-file", "cd", "set-location"]);
const MAX_DOCS = 20;
const DOC = "__CCREADY_DOC__";

// from부터 한 줄씩 보며 조건에 맞는 줄을 찾는다. 찾으면 그 줄의 시작과 끝(줄바꿈 위치)
function findLine(cmd, from, match) {
  let s = from;
  while (s < cmd.length) {
    let e = cmd.indexOf("\n", s);
    if (e < 0) e = cmd.length;
    if (match(cmd.slice(s, e).replace(/\r$/, ""))) return { start: s, end: e };
    s = e + 1;
  }
  return null;
}

// Bash: 따옴표 붙은 heredoc의 본문을 떼어 낸다. 모르는 문법을 만나면 null
// bodies를 주면 떼어 낸 본문을 거기에 담고, 주석과 중괄호도 허용한다 (본문을 따로 검사하는 쪽에서만 쓴다)
function stripBashDocs(cmd, bodies) {
  let out = "", i = 0, count = 0, pending = [], escEnd = -1;
  const stack = [];
  while (i < cmd.length) {
    const c = cmd[i];
    const ctx = stack[stack.length - 1];
    if (ctx === "'") { if (c === "'") stack.pop(); out += c; i++; continue; }
    if (c === "`") return null;
    if (c === "$") {
      const n = cmd[i + 1];
      if (n === "{" || n === "[" || n === "'" || (n === "(" && cmd[i + 2] === "(")) return null;
      if (n === "(") { stack.push("("); out += "$("; i += 2; continue; }
    }
    if (c === "\\") { out += cmd.slice(i, i + 2); i += 2; escEnd = i; continue; }
    if (ctx === '"') { if (c === '"') stack.pop(); out += c; i++; continue; }
    // 여기부터 따옴표 밖
    if (c === "#" && escEnd === i) return null; // "\ #"나 줄 이음 뒤의 # 는 주석이 아닐 수 있다
    if (!bodies && (c === "#" || c === "{" || c === "}")) return null;
    if (c === "#" && (i === 0 || /[\s;&|(]/.test(cmd[i - 1]))) {
      while (i < cmd.length && cmd[i] !== "\n") i++;
      continue;
    }
    if ((c === "<" || c === ">" || c === "(") && cmd[i + 1] === "(") return null;
    if (c === "'" || c === '"' || c === "(") { stack.push(c); out += c; i++; continue; }
    if (c === ")") { if (ctx !== "(") return null; stack.pop(); out += c; i++; continue; }
    if (c === "<" && cmd[i + 1] === "<") {
      if (cmd[i + 2] === "<") { out += "<<<"; i += 3; continue; }
      const m = /^<<(-?)[ \t]*(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)"|\\([A-Za-z_]\w*))(?=[ \t\r\n;|&)<>]|$)/.exec(cmd.slice(i, i + 100));
      if (!m || ++count > MAX_DOCS) return null;
      pending.push({ delim: m[2] || m[3] || m[4], dash: m[1] === "-", at: out.length, len: m[0].length });
      out += m[0]; i += m[0].length; continue;
    }
    if (c === "\n" && pending.length) {
      // 줄이 끝나면 본문들이 순서대로 이어진다
      let pos = i + 1;
      for (const p of pending) {
        const f = findLine(cmd, pos, (l) => (p.dash ? l.replace(/^\t+/, "") : l) === p.delim);
        if (!f) return null;
        if (bodies) bodies.push(cmd.slice(pos, f.start));
        pos = f.end + 1;
      }
      for (let k = pending.length - 1; k >= 0; k--) {
        out = out.slice(0, pending[k].at) + "<<" + DOC + out.slice(pending[k].at + pending[k].len);
      }
      out += "\n"; i = pos; pending = [];
      continue;
    }
    out += c; i++;
  }
  return pending.length || stack.length ? null : out;
}

// PowerShell: @'...'@ 본문을 떼어 낸다. 모르는 문법을 만나면 null
function stripPsDocs(cmd) {
  if (/[‘-„]/.test(cmd)) return null; // 둥근 따옴표도 PowerShell에서는 따옴표다
  let out = "", i = 0, count = 0;
  const stack = [];
  while (i < cmd.length) {
    const c = cmd[i];
    const ctx = stack[stack.length - 1];
    if (ctx === "'") { if (c === "'") stack.pop(); out += c; i++; continue; }
    if (c === "`" || (c === "$" && cmd[i + 1] === "(")) return null;
    if (ctx === '"') { if (c === '"') stack.pop(); out += c; i++; continue; }
    // 여기부터 따옴표 밖
    if (c === "@" && cmd[i + 1] === "'") {
      // @' 뒤는 줄 끝까지 공백만, 닫는 '@ 는 줄 맨 앞. 앞에 공백이 있는 '@ 줄이 먼저 나오면 버전마다 해석이 달라 포기
      const nl = cmd.indexOf("\n", i);
      if (nl < 0 || !/^[ \t\r]*$/.test(cmd.slice(i + 2, nl)) || ++count > MAX_DOCS) return null;
      const f = findLine(cmd, nl + 1, (l) => l.trimStart().startsWith("'@"));
      if (!f || !cmd.startsWith("'@", f.start)) return null;
      out += " " + DOC + " "; i = f.start + 2;
      continue;
    }
    if ((c === "@" && cmd[i + 1] === '"') || c === "#" || c === "{" || c === "}") return null;
    if (c === "'" || c === '"') { stack.push(c); out += c; i++; continue; }
    out += c; i++;
  }
  return stack.length ? null : out;
}

// 예외 조건을 모두 만족하면 본문을 뺀 명령을, 아니면 null
function withoutDocs(cmd, ps) {
  if (cmd.includes(DOC)) return null;
  const outer = ps ? stripPsDocs(cmd) : stripBashDocs(cmd);
  if (!outer || !outer.includes(DOC)) return null;
  const { segs, unclosed } = split(outer, ps);
  if (unclosed) return null;
  const allowed = ps ? DATA_ONLY_PS : DATA_ONLY_BASH;
  for (const s of segs) {
    if (!allowed.has(head(s.toks).name)) return null;
    // 따옴표 안의 "$(cat <<EOF ...)" 는 cat 하나만
    for (const t of s.toks) {
      let k = t.indexOf("$(");
      while (k >= 0) {
        const end = t.indexOf(")", k);
        const inner = t.slice(k + 2, end < 0 ? t.length : end);
        if (inner.includes("$(")) return null;
        if (split(inner, ps).segs.some((x) => head(x.toks).name !== "cat")) return null;
        k = t.indexOf("$(", k + 2);
      }
    }
  }
  return outer;
}

// 위 예외에 들지 않은 heredoc (python - <<'EOF', cat > a.js <<'EOF' 뒤에 다른 명령이 이어지는 것 등).
// 본문의 아포스트로피가 셸 따옴표로 읽히지 않게 본문을 떼어 내되, 본문도 버리지 않고 따로 검사한다.
//   - 본문: 따옴표를 지운 글로 보아, 어디에든 위험한 명령이 드러나 있으면 막는다.
//     ["git", "push", "--force"] 처럼 목록으로 적은 것도 이어 붙여 본다
//   - 본문 밖에 셸이나 스크립트 실행(bash, eval, x.sh 등)이 있으면 본문이 명령으로 실행될 수 있어 원래 판정을 그대로 둔다
const RUNS_SHELL = /\b(sh|bash|zsh|dash|ksh|fish|eval|source|iex|pwsh|powershell|cmd|ssh|su|xargs|parallel|busybox|env|chmod|exec|trap)\b|(^|[\s;&|(])\.\s/;
function checkDocs(cmd) {
  if (cmd.includes(DOC)) return UNCLOSED;
  const bodies = [];
  const outer = stripBashDocs(cmd, bodies);
  if (!outer || !bodies.length || RUNS_SHELL.test(outer)) return UNCLOSED;
  const { segs } = split(outer, false);
  if (segs.some((s) => /^[$.]/.test(s.toks[0]) || /^\$/.test(head(s.toks).name))) return UNCLOSED;
  const why = analyze(outer, false, 0) || scanBodies(bodies);
  if (why) return why;
  if (segs.some((s) => SQL.has(head(s.toks).name)) && bodies.some((b) => SQL_DROP.test(b))) return "데이터베이스 삭제·초기화";
  return null;
}

const DELETES_HOME = /\b(rmtree|rmSync|rmdirSync|rm|rimraf|removedirs|rmdir)\s*\([^\n]{0,200}?(expanduser|homedir|\.home\(|['"](~|\/|[A-Za-z]:[\\/]*)['"])/;

function scanBodies(bodies) {
  for (const body of bodies) {
    if (DELETES_HOME.test(body)) return "루트·홈·드라이브·현재/상위 디렉터리 통째 삭제";
    const bare = body.replace(/['"`,]/g, " ");
    // 따옴표만 지운 글, run(["rm", ...]) 처럼 괄호마다 끊은 글, spawn("rm", [...]) 처럼 대괄호를 이어 붙인 글,
    // cmd = "rm ...", f"rm ...", bash -c "rm ..." 처럼 문자열 하나하나를 명령으로 본 글
    const strings = body.replace(/\\['"]/g, " ").replace(/\b[a-zA-Z]{1,2}(?=['"])/g, "").replace(/['"`]/g, "\n");
    for (const text of [strings, body.replace(/['"`]/g, ""), bare.replace(/[()[\]{}]/g, "\n"), bare.replace(/[[\]]/g, " ").replace(/[(){}]/g, "\n")]) {
      const hit = analyze(text, false, 1);
      if (hit) return hit;
    }
  }
  return null;
}

// 문서로만 가는 heredoc 본문(cat > a.md <<'EOF')을 뺀 명령. 본문은 실행되지 않으니 명령으로 검사하지 않는다
let checked = command;

function decide() {
  if (!IS_PS) checked = dropDocFiles(command);
  let why = analyze(checked, IS_PS, 0);
  if (why === UNCLOSED) {
    const outer = withoutDocs(checked, IS_PS);
    if (outer !== null) why = analyze(outer, IS_PS, 0);
    if (why === UNCLOSED && !IS_PS) why = checkDocs(checked);
  }
  // 긴 명령은 본문을 떼어 내 검사할 수 있을 때만 통과시킨다
  if (!why && checked.length > LONG) {
    const long = IS_PS ? UNCLOSED : checkDocs(checked);
    if (long) why = long === UNCLOSED ? "명령이 너무 길어 검사할 수 없습니다" : long;
  }
  if (!why) {
    const hit = protectedWrite(checked, IS_PS, input, config);
    if (hit) { why = hit.why; part = hit.part; }
  }
  if (!why) {
    for (const s of config.blockedCommands || []) {
      try { const m = new RegExp(s, "i").exec(checked); if (m) { why = `팀 규칙 (${s})`; part = m[0]; break; } } catch { /* 잘못된 정규식은 설정 검증에서 걸러진다 */ }
    }
  }
  return why;
}

// 검사 중 예외가 나면 막는다. 훅이 오류로 끝나면(종료 코드 1) Claude Code는 명령을 그대로 실행한다
let why;
try { why = decide(); } catch (e) { part = null; why = `검사 중 오류가 나서 막았습니다 (${e && e.message})`; }
if (why) block(why, part);
process.exit(0);
