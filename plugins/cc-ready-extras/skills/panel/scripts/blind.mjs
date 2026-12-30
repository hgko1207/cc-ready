// 이름을 가린 채점 묶음을 만든다.
// 쓰는 법: node blind.mjs <빈 폴더> 이름=<영상 하나 또는 그림,그림,…> [이름=…]
// 영상은 00.png에 첫 3초(0, 1, 2, 3초), 01.png부터 일정한 간격으로 다섯 칸씩 붙인다. 길면 간격을 늘려 12장(60칸) 안에 담는다.
// 순서를 섞어 A, B, C…로 넣고 답은 key.json에 둔다. 검토자에게는 blind 폴더만 알려 준다.
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomInt } from 'node:crypto';

const run = promisify(execFile);
const [, , out, ...args] = process.argv;
const VIDEO = /\.(mp4|mov|webm|mkv|m4v)$/i;
const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
const stop = (msg) => { console.error(msg); process.exit(1); };

if (!out || !args.length || args.some((a) => a.indexOf('=') < 1)) stop('쓰는 법: node blind.mjs <빈 폴더> 이름=<영상 또는 그림,그림,…> [이름=…]');
if (args.length > 26) stop('한 번에 26개까지만 견준다.');
if (existsSync(out) && (await readdir(out)).length) stop(`비어 있지 않은 폴더: ${out}`);

const items = args.map((a) => {
  const cut = a.indexOf('=');
  const whole = a.slice(cut + 1);
  // 파일 이름에 쉼표가 있을 수 있어, 통째로 있는 파일이면 나누지 않는다
  return { name: a.slice(0, cut), files: existsSync(whole) ? [whole] : whole.split(',') };
});
for (const { name, files } of items) {
  for (const f of files) {
    if (!existsSync(f)) stop(`파일이 없음: ${f}`);
    if (!VIDEO.test(f) && !IMAGE.test(f)) stop(`영상이나 그림이 아님: ${f}`);
  }
  if (files.some((f) => VIDEO.test(f)) && files.length > 1) stop(`영상은 하나씩만 준다: ${name}`);
}

if (items.some((i) => VIDEO.test(i.files[0]))) {
  for (const tool of ['ffmpeg', 'ffprobe']) await run(tool, ['-version']).catch(() => stop(`${tool}이 없음. ffmpeg를 설치한 뒤 다시 돌린다.`));
}
const ffmpeg = (a) => run('ffmpeg', ['-nostdin', '-y', '-loglevel', 'error', ...a]);
const seconds = async (f) => Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])).stdout);

for (let i = items.length - 1; i > 0; i--) {
  const j = randomInt(i + 1);
  [items[i], items[j]] = [items[j], items[i]];
}

const key = {};
items.forEach(({ name }, i) => { key[String.fromCharCode(65 + i)] = name; });
const notes = await Promise.all(items.map(async ({ files }, i) => {
  const letter = String.fromCharCode(65 + i);
  const dir = join(out, 'blind', letter);
  await mkdir(dir, { recursive: true });
  if (VIDEO.test(files[0])) {
    const length = await seconds(files[0]);
    if (!(length > 0)) stop(`길이를 읽지 못함: ${files[0]}`);
    const step = Math.max(2, Math.ceil(length / 60));
    const scale = 'scale=400:-2';
    await Promise.all([
      ffmpeg(['-t', '3.5', '-i', files[0], '-vf', `fps=1:round=up,${scale},tile=4x1`, '-frames:v', '1', join(dir, '00.png')]),
      ffmpeg(['-i', files[0], '-vf', `fps=1/${step}:round=up,${scale},tile=5x1`, join(dir, '%02d.png')]),
    ]);
    return `${letter}: 영상 ${Math.round(length)}초, 01.png부터 ${step}초 간격`;
  }
  // 이름에 뜻이 담겨 있을 수 있어 번호로 바꾼다
  await Promise.all(files.map((f, n) => copyFile(f, join(dir, String(n + 1).padStart(2, '0') + extname(f).toLowerCase()))));
  return `${letter}: 그림 ${files.length}장`;
}));
console.log(notes.join('\n'));
await writeFile(join(out, 'key.json'), JSON.stringify(key, null, 2));
console.log(`검토자에게 줄 폴더: ${resolve(out, 'blind')}`);
console.log(`답(검토자에게 알리지 않음): ${resolve(out, 'key.json')}`);
