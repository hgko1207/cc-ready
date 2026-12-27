// Bash 명령을 구조대로 읽는다: 문장 > 파이프라인 > 단계 > 단어(와 그 안의 명령 치환), 리다이렉트, heredoc.
// shell.js의 split은 납작하게 나누기만 해서 "이 출력이 어디로 가는가"를 알 수 없다. 이 파일은 막힌 명령을 풀어 줘도 되는지,
// heredoc 본문이 어디서 끝나는지 판단할 때 쓴다. 모르는 문법을 만나면 짐작하지 않고 null을 돌려준다(부르는 쪽은 막는 쪽을 고른다).
const { head } = require("./shell");

const MAX_NEST = 40;
class Unknown extends Error {}
const giveUp = () => { throw new Unknown("모르는 문법"); };

// 돌려주는 모양
//   program  = [pipeline],  pipeline = [stage]
//   stage    = { type: "cmd", words, redirs } | { type: "group", body, redirs, loop? } | { type: "func", name, body }
//   word     = { text, live, vars, subs, start, end }  live: 실행할 때 값이 채워짐, subs: [{ kind: "$" | "<" | ">", body }]
//   redir    = { op, word } | { op: "<<", doc: { body, quoted, vars, start, end, opStart, opEnd } }
function parse(src) {
  if (/\r/.test(src)) return null;
  let i = 0, nest = 0, pending = [];
  const docs = [];

  // 줄이 끝나면 밀린 heredoc 본문을 순서대로 읽는다
  function newline() {
    i++;
    for (const d of pending) {
      let s = i;
      for (;;) {
        if (s > src.length || (s === src.length && i !== s)) giveUp();
        let e = src.indexOf("\n", s);
        if (e < 0) e = src.length;
        const line = src.slice(s, e);
        if ((d.dash ? line.replace(/^\t+/, "") : line) === d.delim) {
          d.body = src.slice(i, s);
          d.start = i; d.end = Math.min(e + 1, src.length);
          i = e;
          break;
        }
        if (e >= src.length) giveUp();
        s = e + 1;
      }
      if (!d.quoted) {
        if (/`|\$\(|\\\n/.test(d.body)) giveUp();
        d.vars = varsIn(d.body);
      }
      if (i < src.length) i++;
    }
    pending = [];
  }

  function blanks() {
    for (;;) {
      if (src[i] === " " || src[i] === "\t") i++;
      else if (src[i] === "\\" && src[i + 1] === "\n") { if (pending.length) giveUp(); i += 2; }
      else if (src[i] === "#" && (i === 0 || /[\s;&|()]/.test(src[i - 1]))) {
        if (src[i - 1] === "\n" && src[i - 2] === "\\") giveUp();
        while (i < src.length && src[i] !== "\n") i++;
      }
      else return;
    }
  }
  function gaps() { for (;;) { blanks(); if (src[i] === "\n") newline(); else return; } }

  const varsIn = (t) => Array.from(t.matchAll(/\$\{?[#!]?([A-Za-z_]\w*|[@*0-9#?$!-])/g), (m) => m[1]);

  // $ 로 시작하는 것. 단어 w에 더한다
  function dollar(w) {
    const n = src[i + 1] || "";
    if (n === "(" && src[i + 2] === "(") {
      // $(( 산술 )). 안에 명령 치환이 있거나 $( ( 와 헷갈리면 포기
      let d = 0, j = i + 1;
      for (; j < src.length; j++) { if (src[j] === "(") d++; else if (src[j] === ")" && --d === 0) break; else if (src[j] === "`" || (src[j] === "$" && src[j + 1] === "(")) giveUp(); }
      if (j >= src.length || src[j - 1] !== ")") giveUp();
      w.live = true; w.text += "$"; w.vars.push(...varsIn(src.slice(i, j))); i = j + 1;
      return;
    }
    if (n === "(") { i += 2; w.subs.push({ kind: "$", body: nested(")") }); w.live = true; w.text += "$()"; return; }
    if (n === "{") {
      let d = 0, j = i + 1;
      for (; j < src.length; j++) {
        const c = src[j];
        if (c === "\\") { j++; continue; }
        if (c === "`" || (c === "$" && src[j + 1] === "(") || c === "'" || c === '"' || c === "\n") giveUp();
        if (c === "{") d++; else if (c === "}" && --d === 0) break;
      }
      if (j >= src.length) giveUp();
      const t = src.slice(i, j + 1);
      if (t[2] === "!") giveUp(); // ${!X} 는 X에 적힌 이름의 변수라 무엇인지 모른다
      w.vars.push(...varsIn(t)); w.live = true; w.text += t; i = j + 1;
      return;
    }
    if (n === "[") {
      // $[ 산술 ] 옛 표기
      const j = src.indexOf("]", i);
      if (j < 0 || /[`\n<]|\$\(/.test(src.slice(i, j))) giveUp();
      w.live = true; w.text += "$"; w.vars.push(...varsIn(src.slice(i + 2, j))); i = j + 1;
      return;
    }
    const m = /^\$([A-Za-z_]\w*|[@*0-9#?$!-])/.exec(src.slice(i, i + 200));
    if (!m) { w.text += "$"; i++; return; }
    w.vars.push(m[1]); w.live = true; w.text += m[0]; i += m[0].length;
  }

  // `명령`. 안의 \` \\ \$ 는 풀어서 따로 읽는다
  function backtick(w, inQuote) {
    let j = i + 1, t = "";
    for (; j < src.length && src[j] !== "`"; j++) {
      if (src[j] === "\\" && (/[`\\$]/.test(src[j + 1] || "") || (inQuote && src[j + 1] === '"'))) j++;
      t += src[j];
    }
    if (j >= src.length) giveUp();
    const sub = nest < MAX_NEST ? parse(t) : null;
    if (!sub || sub.docs.length) giveUp();
    w.subs.push({ kind: "$", body: sub.body }); w.live = true; w.text += "$()"; i = j + 1;
  }

  function nested(close) {
    if (++nest > MAX_NEST || pending.length) giveUp();
    const body = list([close]);
    if (src[i] !== close || pending.length) giveUp();
    i++; nest--;
    return body;
  }

  // 단어 하나. 배열 대입 A=( ... ) 도 한 단어로 읽는다
  function word() {
    const w = { text: "", live: false, bare: true, vars: [], subs: [], start: i, end: i };
    for (;;) {
      const c = src[i];
      if (c === undefined || /[\s;&|)]/.test(c)) break;
      if ((c === "<" || c === ">") && src[i + 1] === "(" && w.text === "" && w.bare) {
        i += 2; w.subs.push({ kind: c, body: nested(")") }); w.live = true; w.text += c + "()";
        continue;
      }
      if (c === "<" || c === ">") break;
      if (c === "(") {
        if (!w.bare || !/^[A-Za-z_]\w*\+?=$/.test(w.text)) break;
        i++;
        for (;;) {
          gaps();
          if (src[i] === ")") { i++; break; }
          const e = word();
          if (e.start === e.end) giveUp();
          w.text += e.text + " "; w.live = w.live || e.live; w.vars.push(...e.vars); w.subs.push(...e.subs);
        }
        break;
      }
      if (c === "'") {
        const j = src.indexOf("'", i + 1);
        if (j < 0) giveUp();
        const t = src.slice(i + 1, j);
        if (pending.length && t.includes("\n")) giveUp();
        w.text += t; w.bare = false; i = j + 1;
      } else if (c === '"' || (c === "$" && src[i + 1] === '"')) {
        i += c === "$" ? 2 : 1; w.bare = false;
        while (src[i] !== '"') {
          const d = src[i];
          if (d === undefined || (d === "\n" && pending.length)) giveUp();
          if (d === "\\") { const n = src[i + 1]; if (n === undefined) giveUp(); w.text += n === "\n" ? "" : /[$`"\\]/.test(n) ? n : "\\" + n; i += 2; }
          else if (d === "$") dollar(w);
          else if (d === "`") backtick(w, true);
          else { w.text += d; i++; }
        }
        i++;
      } else if (c === "$" && src[i + 1] === "'") {
        // $'...' 는 \x41 처럼 다른 글자로 풀리므로 값을 모르는 것으로 본다
        let j = i + 2;
        while (j < src.length && src[j] !== "'") j += src[j] === "\\" ? 2 : 1;
        if (j >= src.length) giveUp();
        w.text += src.slice(i, j + 1); w.live = true; w.bare = false; i = j + 1;
      } else if (c === "$") dollar(w);
      else if (c === "`") backtick(w, false);
      else if (c === "\\") {
        const n = src[i + 1];
        if (n === undefined || (n === "\n" && pending.length)) giveUp();
        if (n !== "\n") { w.text += n; w.bare = false; }
        i += 2;
      } else { w.text += c; i++; }
    }
    w.end = i;
    return w;
  }

  // 리다이렉트면 읽어서 돌려주고 아니면 null
  function redir() {
    const m = /^(\d*)(&>>|&>|<<<|<<-|<<|<>|<&|<|>>|>\||>&|>)/.exec(src.slice(i, i + 12));
    if (!m) return null;
    if (/^[<>]$/.test(m[2]) && src[i + m[0].length] === "(") return m[1] ? giveUp() : null;
    const opStart = i;
    i += m[0].length;
    blanks();
    if (m[2] !== "<<" && m[2] !== "<<-") {
      const w = word();
      if (w.start === w.end) giveUp();
      return { op: m[2], fd: m[1], word: w };
    }
    const d = /^(?:'([^'\n]+)'|"([^"\n$`\\]+)"|\\([A-Za-z_]\w*)|([A-Za-z_]\w*))(?=[\s;|&)<>]|$)/.exec(src.slice(i, i + 200));
    if (!d) giveUp();
    i += d[0].length;
    const doc = { delim: d[1] || d[2] || d[3] || d[4], dash: m[2] === "<<-", quoted: !d[4], body: "", vars: [], opStart, opEnd: i };
    pending.push(doc); docs.push(doc);
    return { op: "<<", fd: m[1], doc };
  }

  function redirsAfter() {
    const out = [];
    for (;;) { blanks(); const r = redir(); if (!r) return out; out.push(r); }
  }

  function group(closers, extra) {
    if (++nest > MAX_NEST) giveUp();
    const body = list(closers);
    const w = word();
    if (!closers.includes(w.text)) giveUp();
    nest--;
    return { type: "group", body, redirs: redirsAfter(), ...extra };
  }

  function caseGroup() {
    if (++nest > MAX_NEST) giveUp();
    blanks();
    const subject = word();
    gaps();
    if (word().text !== "in") giveUp();
    const body = [[{ type: "cmd", words: [{ ...lit(":") }, subject], redirs: [] }]];
    for (;;) {
      gaps();
      if (/^esac(?![\w-])/.test(src.slice(i, i + 5))) { i += 4; break; }
      if (src[i] === "(") i++;
      for (;;) { blanks(); const p = word(); if (p.start === p.end || p.subs.length) giveUp(); blanks(); if (src[i] === "|") { i++; continue; } if (src[i] === ")") { i++; break; } giveUp(); }
      body.push(...list([";;", "esac"]));
      if (src.startsWith(";;", i)) { i += 2; if (src[i] === "&") i++; } else if (src.startsWith(";&", i)) i += 2;
    }
    nest--;
    return { type: "group", body, redirs: redirsAfter() };
  }
  const lit = (text) => ({ text, live: false, bare: true, vars: [], subs: [], start: i, end: i });

  function stage() {
    blanks();
    if (src[i] === "(") {
      if (src[i + 1] === "(") {
        const j = src.indexOf("))", i);
        if (j < 0 || /`|\$\(|<<|\n/.test(src.slice(i, j))) giveUp();
        i = j + 2;
        return { type: "cmd", words: [lit(":")], redirs: redirsAfter() };
      }
      i++;
      const body = nested(")");
      return { type: "group", body, redirs: redirsAfter() };
    }
    const st = { type: "cmd", words: [], redirs: [] };
    for (;;) {
      blanks();
      const c = src[i];
      if (c === undefined || /[\n;|)]/.test(c) || (c === "&" && src[i + 1] !== ">")) break;
      const r = redir();
      if (r) { st.redirs.push(r); continue; }
      const w = word();
      if (w.start === w.end) {
        // name() { ... }
        if (c === "(" && st.words.length === 1 && !st.redirs.length && st.words[0].bare && /^\(\s*\)/.test(src.slice(i, i + 20))) {
          i += /^\(\s*\)/.exec(src.slice(i, i + 20))[0].length;
          gaps();
          const body = stage();
          if (body.type !== "group") giveUp();
          return { type: "func", name: st.words[0].text, body };
        }
        giveUp();
      }
      st.words.push(w);
      if (st.words.length === 1 && w.bare && !w.live && !st.redirs.length) {
        switch (w.text) {
          case "{": return group(["}"]);
          case "if": return group(["fi"]);
          case "while": case "until": return group(["done"]);
          case "case": return caseGroup();
          case "for": case "select": return forGroup();
          case "[[": return testWords();
          case "function": case "coproc": return giveUp();
          case "!": case "time": case "then": case "do": case "else": case "elif": gaps(); return stage();
        }
      }
    }
    return st;
  }

  function forGroup() {
    blanks();
    if (src.startsWith("((", i)) {
      const j = src.indexOf("))", i);
      if (j < 0 || /`|\$\(/.test(src.slice(i, j))) giveUp();
      i = j + 2;
      return forBody(null, []);
    }
    const v = word();
    if (!/^[A-Za-z_]\w*$/.test(v.text)) giveUp();
    const words = [];
    gaps();
    if (/^in(?=\s)/.test(src.slice(i, i + 3))) {
      i += 2;
      for (;;) { blanks(); if (src[i] === undefined || /[;\n&|)]/.test(src[i])) break; const w = word(); if (w.start === w.end) giveUp(); words.push(w); }
    } else words.push({ ...lit("$@"), live: true, vars: ["@"] });
    return forBody(v.text, words);
  }
  function forBody(name, words) {
    blanks();
    if (src[i] === ";") i++;
    return group(["done"], { loop: { name, words } });
  }

  // [[ ... ]] 안의 < > && || ( ) 는 비교 기호다
  function testWords() {
    const words = [lit(":")];
    for (;;) {
      while (/[\s<>&|()]/.test(src[i] || "")) { if (src[i] === "\n" && pending.length) giveUp(); i++; }
      if (src[i] === undefined || src[i] === ";") giveUp();
      const w = word();
      if (w.text === "]]" && w.bare) break;
      words.push(w);
    }
    return { type: "cmd", words, redirs: redirsAfter() };
  }

  // closers가 나올 때까지의 문장들. closers는 ) } fi done esac ;;
  function list(closers) {
    const out = [];
    for (;;) {
      gaps();
      const c = src[i];
      if (c === undefined) { if (closers.length || pending.length) giveUp(); return out; }
      if (c === ")") { if (!closers.includes(")")) giveUp(); return out; }
      if (src.startsWith(";;", i) || src.startsWith(";&", i)) { if (!closers.includes(";;")) giveUp(); return out; }
      const kw = /^(\}|fi|done|esac)(?=[\s;&|)<>]|$)/.exec(src.slice(i, i + 6));
      if (kw) { if (!closers.includes(kw[1])) giveUp(); return out; }
      const line = [];
      for (;;) {
        const st = stage();
        if (st.type === "cmd" && !st.words.length && !st.redirs.length) giveUp();
        line.push(st);
        blanks();
        if (src[i] === "|" && src[i + 1] !== "|") { i += src[i + 1] === "&" ? 2 : 1; gaps(); continue; }
        break;
      }
      out.push(line);
      if (src.startsWith("&&", i) || src.startsWith("||", i)) i += 2;
      else if (src.startsWith(";;", i) || src.startsWith(";&", i)) continue;
      else if (src[i] === ";" || src[i] === "&") i++;
      else if (src[i] !== "\n" && src[i] !== undefined && src[i] !== ")") giveUp();
    }
  }

  try {
    const body = list([]);
    return { body, docs };
  } catch (e) {
    if (e instanceof Unknown || e instanceof RangeError) return null;
    throw e;
  }
}

// 모든 단계를 차례로 부른다. later는 같은 파이프라인의 뒤 단계들, top은 맨 바깥 문장인지
function eachStage(body, fn, top = true) {
  for (const line of body) line.forEach((st, k) => {
    fn(st, line.slice(k + 1), top && line.length === 1);
    if (st.type === "group") eachStage(st.body, fn, false);
    if (st.type === "func") eachStage([[st.body]], fn, false);
    const words = (st.words || []).concat((st.redirs || []).map((r) => r.word).filter(Boolean), st.loop ? st.loop.words : []);
    for (const w of words) for (const s of w.subs) eachStage(s.body, fn, false);
  });
}

const SHELL_NAME = /^(sh|bash|zsh|dash|ksh)$/;
const isShell = (st) => st.type === "cmd" && SHELL_NAME.test(head(st.words.map((w) => w.text)).name);

function cutDocs(src, docs) {
  const cuts = docs.flatMap((d) => [[d.start, d.end], [d.opStart, d.opEnd]]).sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [s, e] of cuts) { out.push(src.slice(at, s)); at = e; }
  return out.concat(src.slice(at)).join("");
}

// heredoc 본문을 모두 뺀 명령. 셸이 받아 실행하는 본문은 shellDocs에 담는다
function dropDocs(src, shellDocs) {
  if (!src.includes("<<")) return src;
  const tree = parse(src);
  if (tree) {
    eachStage(tree.body, (st, later) => {
      for (const r of st.redirs || []) if (r.doc && (isShell(st) || later.some(isShell))) shellDocs.push(r.doc.body);
    });
    return cutDocs(src, tree.docs);
  }
  // 구조를 읽지 못하면 줄 단위로 어림한다
  const out = [];
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    out.push(lines[i]);
    const m = /(?:^|[^<])<<-?[ \t]*['"\\]?([A-Za-z_]\w*)/.exec(lines[i]);
    if (!m) continue;
    const e = lines.findIndex((l, k) => k > i && l.trim() === m[1]);
    if (e < 0) break;
    if (/\b(sh|bash|zsh|dash)\b/.test(lines[i])) shellDocs.push(lines.slice(i + 1, e).join("\n"));
    i = e;
  }
  return out.join("\n");
}

module.exports = { parse, eachStage, cutDocs, dropDocs };
