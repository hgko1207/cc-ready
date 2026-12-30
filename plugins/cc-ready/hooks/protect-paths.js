// PreToolUse(Edit|Write|NotebookEdit): 보호 경로 수정 차단 (셸 명령으로 쓰는 것은 block-dangerous-bash.js가 같은 목록으로 막는다)
const { readInput, loadConfig, protectedHit, CONFIG_FILE } = require("./lib");

const input = readInput();
const ti = input.tool_input || {};
const target = typeof ti.file_path === "string" ? ti.file_path : typeof ti.notebook_path === "string" ? ti.notebook_path : "";
if (!target) process.exit(0);

function block(msg) {
  process.stderr.write(msg + "\n");
  process.exit(2);
}

const configPath = CONFIG_FILE.split("\\").join("/");
const config = loadConfig(input);

// 설정 파일이 깨졌으면 모든 수정을 막는다. 설정 파일은 사람이 직접 고친다.
if (config.error) {
  block(`팀 설정을 읽을 수 없어 안전을 위해 파일 수정을 막았습니다: ${config.error}. 사용자에게 ${configPath}를 직접 고쳐 달라고 요청하세요.`);
}

const hit = protectedHit(input, config, target);
if (hit && hit.kind === "path") {
  block(
    `보호 경로라서 수정할 수 없습니다: ${hit.path} (규칙: ${hit.rule}). ` +
      `꼭 필요하면 사용자에게 직접 수정을 요청하세요. ` +
      (hit.team ? `이 규칙은 팀이 ${configPath}에 적은 것입니다.` : "기본 규칙이라 설정으로 풀 수 없습니다.")
  );
}
if (hit) {
  block(
    `${hit.which}은 안전장치를 끌 수 있어서 Claude가 직접 수정할 수 없습니다: ${hit.path}. ` +
      `바꿀 내용을 사용자에게 보여 주고 직접 적용해 달라고 요청하세요.`
  );
}
process.exit(0);
