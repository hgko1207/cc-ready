// 인터프리터(python, node, perl, ruby)에 적어 준 코드가 받은 자료를 읽기만 하는지 본다.
// curl ... | python -c "json.load(sys.stdin)" 처럼 실행할 코드가 명령에 다 적혀 있으면 받은 내용은 자료일 뿐이다.
// 아래를 모두 만족할 때만 그렇게 보고, 하나라도 벗어나면 실행으로 본다.
//   - 코드가 글자 그대로 적혀 있다 ($(cat), "$CODE" 처럼 실행할 때 채워지지 않음)
//   - 아는 옵션만 있다 (python -i, node -r 처럼 다른 것을 더 실행하는 옵션은 안 됨)
//   - 코드에 문자열을 실행하거나 다른 프로그램을 부르는 기능이 없다
const SAFE_ENV = /^(PYTHONIOENCODING|PYTHONUTF8|LANG|LC_ALL|NO_COLOR)=/;
const RISKY_ENV = /PYTHON(INSPECT|STARTUP|PATH|HOME|BREAKPOINT)|NODE_(OPTIONS|PATH)|PERL5?(OPT|LIB|DB)|RUBY(OPT|LIB)/;
const PY_MODULES = new Set(["json", "sys", "re", "html", "csv", "io", "collections", "itertools", "functools", "datetime", "time",
  "math", "base64", "hashlib", "urllib", "textwrap", "string", "statistics", "xml", "unicodedata", "pprint", "gzip", "zlib",
  "zipfile", "struct", "difflib", "operator", "pathlib", "os", "codecs", "email", "decimal", "random"]);
const NODE_MODULES = /^\(\s*(['"])(node:)?(fs|fs\/promises|path|url|util|zlib|crypto|os|readline|querystring|string_decoder|buffer|assert|events|stream)\1\s*\)/;
const CODE_RISK = {
  python: /exec|eval|(?<!\bre\.)compile|__|system|popen|subprocess|spawn|fork|getattr|globals|locals|\bvars\b|breakpoint|interact|startfile|modules|builtins|loader/i,
  node: /eval|Function|child_process|\bimport\b|\bvm\b|Worker|constructor|binding|_compile|[mM]odule|runIn|\brepl\b|createRequire|process\s*\[|global(This)?\s*\[|this\s*\[|\]\s*\(|\\u00|\\x/,
  perl: /eval|system|exec|qx|\bdo\b|require|syscall|fork|readpipe|open|glob|ARGV|`|\(\?\??\{|&\s*[${]|[^\w\s][gimosxru]*e[gimosxru]*e/,
  ruby: /eval|exec|system|spawn|popen|Open3|`|%x|\bload\b|require|send|\bopen\b|fork|syscall|Marshal|binding|const_get|method|trap|\bIO\b/
};
const SCRIPT_EXT = { python: /\.pyw?$/i, node: /\.[cm]?[jt]s$/i, perl: /\.p[lm]$/i, ruby: /\.rb$/i };

function langOf(name) {
  const lang = name === "python3" ? "python" : name;
  return Object.prototype.hasOwnProperty.call(CODE_RISK, lang) ? lang : null;
}

// 인터프리터가 무엇을 실행하는지 옵션을 읽어 가린다. at은 args 안의 자리
//   code   -c, -e 로 적은 코드들       script  파일       module  python -m
//   stdin  표준 입력을 코드로 실행       info    --version  unknown 모르는 옵션이 있음
function readArgs(lang, args) {
  const code = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (code.length && !a.startsWith("-")) { // 코드 뒤는 코드가 받는 인자. perl, ruby는 "명령|" 을 파일 이름으로 주면 실행한다
      if (lang !== "node" && a.includes("|")) return { kind: "unknown", at: [] };
      continue;
    }
    if (a === "-" || /^\/(dev|proc)\//.test(a)) return { kind: "stdin", at: [i] };
    if (/^(--version|--help|-V|-h)$/.test(a) || (a === "-v" && lang !== "python")) return { kind: "info", at: [i] };
    if (!a.startsWith("-")) return { kind: "script", at: [i] };
    if (lang === "python") {
      if (/^-[IEsSuBbOqP]*c$/.test(a)) return args[i + 1] === undefined ? { kind: "unknown", at: [] } : { kind: "code", at: [i + 1] };
      if (/^-[IEsSuBbOqP]*m$/.test(a)) return args[i + 1] === undefined ? { kind: "unknown", at: [] } : { kind: "module", at: [i + 1] };
      if (a === "-X" || a === "-W") { i++; continue; }
      if (/^-([IEsSuBbOqP]+|[XW].+)$/.test(a)) continue;
      return { kind: "unknown", at: [] };
    }
    if (lang === "node" ? /^(-e|--eval|-p|--print|-pe)$/.test(a) : /^-[0-9lnpaw]*[eE]$/.test(a)) {
      if ((a === "-p" || a === "--print") && /^(-e|--eval)$/.test(args[i + 1] || "")) continue;
      if (args[i + 1] === undefined) return { kind: "unknown", at: [] };
      code.push(++i);
      continue;
    }
    if (lang === "node" && /^--(input-type=(module|commonjs)|no-warnings)$/.test(a)) continue;
    if (lang === "perl" && (/^-[0-9lnpaw]+$/.test(a) || /^-C[SDAIOEL0-9]*$/.test(a) || /^-M(JSON(::PP)?|utf8|strict|warnings|Encode|HTML::Entities|List::Util)(=[\w,:]+)?$/.test(a))) continue;
    if (lang === "ruby" && (/^-[0-9lnpaw]+$/.test(a) || /^-r(json|csv|uri|cgi|time|date|set)$/.test(a))) continue;
    return { kind: "unknown", at: [] };
  }
  return code.length ? { kind: "code", at: code } : { kind: "stdin", at: [] };
}

function harmlessCode(lang, raw) {
  const code = raw.normalize("NFKC"); // 파이썬은 전각 글자 이름도 같은 이름으로 읽는다
  if (CODE_RISK[lang].test(code)) return false;
  if (lang === "python") {
    // 모듈은 아는 것만. import를 모두 읽어 내지 못하면 막는다
    let n = 0;
    for (const m of code.matchAll(/(?:^|[;:\n])[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import\b|import[ \t]+([^;\n]+))/g)) {
      n++;
      const mods = m[1] ? [m[1]] : m[2].split(",").map((x) => x.trim().split(/\s/)[0]);
      if (!mods.every((x) => PY_MODULES.has(x.split(".")[0]))) return false;
    }
    return n === (code.match(/\bimport\b/g) || []).length;
  }
  if (lang === "node") {
    for (const m of code.matchAll(/\brequire\b/g)) if (!NODE_MODULES.test(code.slice(m.index + 7, m.index + 60))) return false;
  }
  if (lang === "perl") return !/\buse\s+(?!(JSON(::PP)?|utf8|strict|warnings|Encode|HTML::Entities|List::Util)\b)/.test(code);
  return true;
}

// 코드가 파일에 쓰는가. 이름이 글자로 적혀 있으면 files에, 알 수 없으면 unknown
function codeWrites(lang, code) {
  const files = [];
  let unknown = false;
  if (lang === "python") {
    for (const m of code.matchAll(/\bopen\s*\(/g)) {
      const rest = code.slice(m.index + m[0].length, m.index + m[0].length + 300);
      const lit = /^\s*[rRbBuU]{0,2}(['"])([^'"\n]*)\1\s*(?:\)|,\s*(?:mode\s*=\s*)?(['"])([a-zA-Z+]*)\3|,\s*\w+\s*=)/.exec(rest);
      if (!lit) { if (/^[^)]*\bmode\s*=/.test(rest) || !/^\s*[\w.[\]]+\s*(\)|,\s*(encoding|errors|newline)\s*=)/.test(rest)) unknown = true; }
      else if (/[wax+]/.test(lit[4] || "")) files.push(lit[2]);
      else if (/^[^)]*\bmode\s*=/.test(rest.slice(lit[0].length))) unknown = true;
    }
    if (/write_(text|bytes)|\bos\.(open|write|rename|replace|link|symlink|truncate)|\.rename\s*\(|link_to|symlink_to|extract|FileIO|fdopen|ZipFile|\.touch/.test(code)) unknown = true;
  } else if (lang === "node") {
    const all = (code.match(/writeFile|appendFile|createWriteStream/g) || []).length;
    for (const m of code.matchAll(/(?:writeFile|appendFile|createWriteStream)(?:Sync)?\s*\(\s*(['"`])([^'"`$\n]*)\1/g)) files.push(m[2]);
    if (all !== files.length || /rename|copyFile|\bcp(Sync)?\b|symlink|\blink|openSync|\bopen\b/.test(code)) unknown = true;
  } else if (lang === "perl") unknown = /\b(rename|link|symlink)\b/.test(code);
  else unknown = /File(?!\.(read|basename|extname|dirname|join|exist))|Pathname|Tempfile|CSV\.open/.test(code);
  return { files, unknown };
}

module.exports = { SAFE_ENV, RISKY_ENV, CODE_RISK, SCRIPT_EXT, langOf, readArgs, harmlessCode, codeWrites };
