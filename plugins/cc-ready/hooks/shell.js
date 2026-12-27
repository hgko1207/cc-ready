// 셸 명령을 구간과 토큰으로 나누는 공통 도구. 차단 훅의 여러 검사가 같이 쓴다

// i 바로 앞의 실제 글자 위치. 줄 이음(이스케이프+줄바꿈)은 셸이 지우므로 건너뛴다
function prevIdx(cmd, i, ESC) {
  let j = i - 1;
  for (;;) {
    let k = j;
    if (cmd[k] === "\n") { k--; if (cmd[k] === "\r") k--; } else if (cmd[k] === "\r") k--; else return j;
    let n = 0;
    while (k - n >= 0 && cmd[k - n] === ESC) n++;
    if (n % 2 === 0) return j;
    j = k - 1;
  }
}

// # 가 단어 시작 자리인가: 맨 앞, 공백, ; & | 뒤. 단어 시작 자리의 ( 바로 뒤도 (PowerShell은 { 도).
// a#b, $(x)#, "x"#, $(#, ${#x} 의 # 는 단어 시작이 아니다
function atWordStart(cmd, i, ps, has, cur, ESC) {
  if (has && !(ps && /^\{+$/.test(cur))) return false;
  let j = prevIdx(cmd, i, ESC);
  while (j >= 0 && (cmd[j] === "(" || (ps && cmd[j] === "{"))) j = prevIdx(cmd, j, ESC);
  return j < 0 || /[\s;&|]/.test(cmd[j]);
}

// 따옴표, 이스케이프, 줄 이음을 처리하며 구간과 토큰으로 나눈다.
// Bash: \ 가 이스케이프, ` 와 $( ) 는 명령 치환(구간 경계로 취급)
// PowerShell: ` 가 이스케이프, \ 는 경로 문자
// comments가 거짓이면 주석을 모른 채 나눈다 (0.7.3까지의 해석)
// 구간(seg)마다 담는 것:
//   toks   토큰(따옴표를 푼 글), live는 토큰마다 변수나 명령 치환처럼 실행할 때 값이 채워지는 부분이 있는지 (작은따옴표 안의 $ 는 글자라 아니다)
//   outs   > >> 로 쓰는 대상, args와 argLive는 리다이렉트를 뺀 토큰과 그 live
//   blocks { 가 시작된 토큰 위치(argBlocks는 args 기준), depth는 괄호 깊이(PowerShell은 { } 도), start와 end는 cmd 안의 자리
function split(cmd, ps, comments = true) {
  const segs = [];
  let toks = [], live = [], marks = [], mark = [], cur = "", has = false, filled = false, q = null, skipped = 0, amps = 0, openAt = -1, start = -1, depth = 0;
  const ESC = ps ? "`" : "\\";
  const pushTok = () => { if (has) { toks.push(cur); live.push(filled); marks.push(mark); } cur = ""; has = false; filled = false; mark = []; };
  const pushSeg = (sep, end) => {
    pushTok();
    if (toks.length) segs.push({ toks, live, marks, sep, start, end, depth });
    toks = []; live = []; marks = []; start = -1;
  };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (start < 0 && !/[\s;&|()]/.test(c)) start = i;
    if (q) {
      if (c === q) { q = null; continue; }
      if (q === '"' && c === ESC && i + 1 < cmd.length) { cur += cmd[++i]; continue; }
      if (q === '"' && (c === "`" || (c === "$" && /[\w{(@*#?!$-]/.test(cmd[i + 1] || "")))) filled = true;
      cur += c;
      continue;
    }
    if (c === ESC && i + 1 < cmd.length) {
      const n = cmd[i + 1];
      i++;
      if (n === "\r" && cmd[i + 1] === "\n") i++;
      if (n === "\n" || n === "\r") continue; // 줄 이음: 셸처럼 앞뒤를 한 단어로 잇는다
      cur += n; has = true;
      continue;
    }
    // 주석: 단어가 시작하는 자리(맨 앞, 공백, ; & | 뒤)의 # 부터 줄 끝까지. a#b, $(x)#, "x"# 의 # 는 주석이 아니다.
    // 주석 안의 아포스트로피를 따옴표로 읽으면 다음 줄 명령이 따옴표 안에 묻혀 검사를 건너뛴다.
    if (comments && c === "#" && atWordStart(cmd, i, ps, has, cur, ESC)) {
      while (i + 1 < cmd.length && cmd[i + 1] !== "\n" && cmd[i + 1] !== "\r") i++;
      skipped++;
      continue;
    }
    // PowerShell 블록 주석 <# ... #>. 닫히지 않으면 나머지가 모두 주석이라 PowerShell은 아무것도 실행하지 않는다
    if (comments && ps && c === "<" && cmd[i + 1] === "#" && atWordStart(cmd, i, ps, has, cur, ESC)) {
      const e = cmd.indexOf("#>", i + 2);
      i = e < 0 ? cmd.length : e + 1;
      skipped++;
      continue;
    }
    if (c === "'" || c === '"') { q = c; openAt = i; has = true; continue; }
    if (c === "`" || (c === "$" && /[\w{(@*#?!$'"-]/.test(cmd[i + 1] || ""))) filled = true;
    if (c === ";" || c === "\n" || c === "\r" || c === "(" || c === ")" || (!ps && c === "`")) {
      pushSeg(c, i);
      if (c === "(") depth++; else if (c === ")" && depth) depth--;
      continue;
    }
    if (c === "&") {
      if (cmd[i - 1] === ">" || cmd[i + 1] === ">") { cur += c; has = true; continue; } // 2>&1, &>
      pushSeg("&", i);
      if (cmd[i + 1] === "&") i++; else amps++;
      continue;
    }
    if (c === "|") {
      if (!ps && mark.length && mark[mark.length - 1].at === cur.length - 1) continue; // >| 는 덮어쓰기 리다이렉트
      if (cmd[i + 1] === "|") { pushSeg("||", i); i++; } else pushSeg("|", i);
      continue;
    }
    if (c === " " || c === "\t") { pushTok(); continue; }
    if (c === ">" || c === "<") mark.push({ at: cur.length, c });
    if (ps && c === "{") depth++;
    if (ps && c === "}" && depth) depth--;
    cur += c; has = true;
  }
  pushSeg(";", cmd.length);
  // 블록 괄호 { } 를 토큰에서 떼어 낸다 (${VAR} 는 유지). 블록이 시작된 토큰 위치는 blocks에 남긴다
  for (const s of segs) {
    const skip = readRedirects(s);
    const args = [], argLive = [], argBlocks = [];
    const out = [], blocks = [], live = [];
    let open = false;
    for (let n = 0; n < s.toks.length; n++) {
      let t = s.toks[n];
      const holder = !ps && t === "{}"; // xargs -I{}, find -exec 의 자리표시
      if (!holder && !t.startsWith("${") && t.startsWith("{")) { t = t.replace(/^\{+/, ""); open = true; }
      if (!holder && !t.includes("${")) t = t.replace(/\}+$/, "");
      if (t === "") continue;
      if (open) { blocks.push(out.length); argBlocks.push(args.length); open = false; }
      if (!skip.has(n)) { args.push(t); argLive.push(s.live[n]); }
      out.push(t);
      live.push(s.live[n]);
    }
    s.toks = out;
    s.live = live;
    s.blocks = blocks;
    s.args = args;
    s.argLive = argLive;
    s.argBlocks = argBlocks;
  }
  return { segs: segs.filter((s) => s.toks.length), unclosed: q !== null, openAt, comments: skipped, amps };
}

// 구간의 리다이렉트를 읽어 쓰는 대상을 s.outs에 담고, 리다이렉트에 쓰인 토큰 자리를 돌려준다
// "> f", ">f", "a>f", "2>>f", "&>f" 를 읽는다. 2>&1 처럼 번호로 가는 것은 파일이 아니다
function readRedirects(s) {
  const skip = new Set();
  s.outs = [];
  for (let n = 0; n < s.toks.length; n++) {
    const m = s.marks[n];
    for (let k = 0; k < m.length; k++) {
      let e = m[k].at + 1;
      let out = m[k].c === ">";
      while (k + 1 < m.length && m[k + 1].at === e) { k++; e++; out = out || m[k].c === ">"; }
      if (/^[\d&*]*$/.test(s.toks[n].slice(0, m[0].at))) skip.add(n);
      let rest = s.toks[n].slice(e, k + 1 < m.length ? m[k + 1].at : undefined);
      if (rest === "" && n + 1 < s.toks.length && k + 1 >= m.length) { rest = s.toks[n + 1]; skip.add(n + 1); }
      if (/^&(\d*|-)$/.test(rest)) continue;
      if (out && rest) s.outs.push(rest.replace(/^&/, "").replace(/^([^$]*[^$}])\}+$/, "$1"));
    }
  }
  return skip;
}

function base(t) {
  return t.replace(/\\/g, "/").split("/").pop().toLowerCase().replace(/\.(exe|cmd|bat|ps1|com)$/, "");
}

// 앞에 붙는 키워드, 래퍼를 건너뛰고 실제 명령어를 찾는다
const WRAP = new Set(["!", "if", "then", "do", "else", "elif", "while", "until", "time", "exec", "command", "builtin",
  "nohup", "call", "sudo", "doas", "env", "nice", "ionice", "timeout", "stdbuf", "chroot", "watch", "xargs", "npx", "bunx"]);
const VALUE_OPTS = {
  sudo: ["-u", "-g", "-C", "-D", "-h", "-p", "-r", "-t", "-U", "--user", "--group", "--chdir"],
  doas: ["-u", "-C"],
  nice: ["-n", "--adjustment"],
  ionice: ["-c", "-n", "-p", "--class", "--classdata"],
  exec: ["-a"],
  env: ["-u", "-C", "-S", "--unset", "--chdir", "--split-string"],
  xargs: ["-I", "-i", "-n", "-L", "-l", "-P", "-d", "-s", "-E", "-e", "-a", "--max-args", "--max-procs", "--delimiter", "--arg-file", "--replace"],
  watch: ["-n", "-d", "--interval"],
  timeout: ["-s", "-k", "--signal", "--kill-after"],
  stdbuf: ["-i", "-o", "-e"],
  npx: ["-p", "--package", "-c", "--call"],
  bunx: ["-p", "--package"]
};
const POSITIONAL_SKIP = { timeout: 1, chroot: 1 };

function head(toks) {
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];
    const b = base(t);
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) { i++; continue; }
    if (WRAP.has(b)) {
      i++;
      const vo = VALUE_OPTS[b] || [];
      while (i < toks.length && toks[i].startsWith("-")) { const o = toks[i]; i++; if (vo.includes(o)) i++; }
      for (let k = 0; k < (POSITIONAL_SKIP[b] || 0) && i < toks.length; k++) i++;
      continue;
    }
    if ((b === "pnpm" || b === "yarn") && base(toks[i + 1] || "") === "dlx") { i += 2; continue; }
    break;
  }
  return { name: base(toks[i] || ""), args: toks.slice(i + 1), at: i };
}

module.exports = { split, base, head };
