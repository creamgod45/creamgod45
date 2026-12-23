// 把過去一年的貢獻擠成奶油，讓橘貓走過去吃。GitHub Actions 每天跑一次，不用裝任何套件。
//   node tools/cream-cat.mjs              向 GitHub 要資料（要有 GITHUB_TOKEN）
//   node tools/cream-cat.mjs 資料.json     用自己的資料預覽：[{ "date": "2026-12-23", "count": 1 }, …]
// 產生 assets/cream-cat.svg（電腦，整年）和 assets/cream-cat-small.svg（手機，最近 24 週）。
import { readFile, writeFile } from 'node:fs/promises';

const LOGIN = process.env.GITHUB_REPOSITORY_OWNER ?? 'creamgod45';
const here = (name) => new URL(name, import.meta.url);
const picture = async (name) => `data:image/webp;base64,${(await readFile(here(name))).toString('base64')}`;

/* ── 資料 ─────────────────────────────────────────────────────────────── */
async function fromGitHub() {
  const query = 'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}';
  const answer = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json', 'user-agent': LOGIN },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const { data, errors } = await answer.json();
  if (!data?.user) throw new Error(`GitHub 沒有給資料（${answer.status}）：${JSON.stringify(errors)}`);
  return data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
}
const days = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : await fromGitHub();
if (days.length < 300) throw new Error(`只拿到 ${days.length} 天，先不要覆蓋舊的圖`);

/* ── 字：粉圓的外框，不用載入字型 ─────────────────────────────────────── */
// glyphs.json 只有用得到的 43 個字，取自 jf open 粉圓（SIL OFL 1.1）：https://github.com/justfont/open-huninn-font
const GLYPHS = JSON.parse(await readFile(here('glyphs.json'), 'utf8'));
function say(text, x, y, size, { end = false, dim = 1 } = {}) {
  const letters = [...text].filter((c) => GLYPHS[c]);
  let at = end ? -letters.reduce((sum, c) => sum + GLYPHS[c][0], 0) : 0;
  const d = letters.map((c) => {
    const one = `<path transform="translate(${at})" d="${GLYPHS[c][1]}"/>`;
    at += GLYPHS[c][0];
    return one;
  });
  return `<g transform="translate(${x} ${y}) scale(${size / 1000})"${dim < 1 ? ` opacity="${dim}"` : ''}>${d.join('')}</g>`;
}

/* ── 橘貓：8 格走路圖，嘴巴在 (101, 90) ───────────────────────────────── */
const CAT = { w: 166, h: 143, x: 101, y: 90, frames: 8, picture: await picture('cat-walk.webp') };
const CREAM = await picture('cream.webp');
const LOOP = 24; //   一圈幾秒
const WALK = 0.86; // 走到這裡就離開畫面，剩下的時間把奶油補回來

const n = (v) => +v.toFixed(2);

function draw({ width, height, top, weeks, pitch, route, words }) {
  const first = new Date(`${days[0].date}T00:00Z`).getUTCDay();
  const columns = Math.ceil((days.length + first) / 7);
  const cells = days.map((d, i) => ({ ...d, col: Math.floor((i + first) / 7) - (columns - weeks), row: (i + first) % 7 })).filter((c) => c.col >= 0);
  const most = Math.max(1, ...days.map((d) => d.count));
  const left = (width - (weeks - 1) * pitch) / 2;
  const X = (col) => left + col * pitch;
  const Y = (row) => top + row * pitch;

  // 貓的路線：從左邊走進來，一路彎來彎去，從右邊離開。route 給 [走在第幾排, 上下晃幾排]，避開上面的字
  const [from, to] = [-70, width + 95];
  const path = (x) => {
    const [row, sway] = route(x);
    return Y(row + sway * Math.sin((x / 330) * Math.PI * 2 + 0.6));
  };
  const when = (x) => ((x - from) / (to - from)) * WALK * 100; // 嘴巴走到 x 的時候，是一圈的百分之幾
  const back = (col) => 90 + (col / weeks) * 6.5; //              第幾行什麼時候補回來

  const css = [];
  const eaten = new Set();
  const cream = cells.filter((c) => c.count).map((c) => {
    const [x, y] = [X(c.col), Y(c.row)];
    const size = pitch * (0.56 + 1.2 * Math.sqrt(c.count / most)); // 開根號，看起來的面積才跟次數差不多
    const gone = Math.abs(y - path(x)) < pitch * 0.95;
    if (gone) eaten.add(c.col);
    return `<g transform="translate(${n(x)} ${n(y)})"><use href="#o" class="o${gone ? ` t e${c.col}` : ''}" style="--s:${n(size / 20)}"/></g>`;
  });
  for (const col of eaten) {
    const [a, b] = [when(X(col)), back(col)];
    css.push(`.e${col}{animation-name:e${col}}@keyframes e${col}{0%,${n(a)}%{transform:scale(var(--s))}${n(a + 0.5)}%{transform:scale(calc(var(--s)*1.25))}${n(a + 1)}%,${n(b)}%{transform:scale(0)}${n(b + 0.9)}%{transform:scale(calc(var(--s)*1.2))}${n(b + 1.6)}%,to{transform:scale(var(--s))}}`);
  }

  // 走過的地方留下腳印，補奶油的時候擦掉
  const paws = [];
  for (let x = left, side = 1; x < width - left + 8; x += 13, side = -side) {
    const turn = Math.atan2(path(x + 2) - path(x - 2), 4);
    const col = Math.max(0, Math.round((x - left) / pitch));
    const [px, py] = [x - Math.sin(turn) * 4.2 * side, path(x) + Math.cos(turn) * 4.2 * side];
    const show = when(x + 62);
    css.push(`.p${paws.length}{animation-name:p${paws.length}}@keyframes p${paws.length}{0%,${n(show)}%{opacity:0}${n(show + 0.4)}%,${n(back(col))}%{opacity:.55}${n(back(col) + 1)}%,to{opacity:0}}`);
    paws.push(`<g transform="translate(${n(px)} ${n(py)}) rotate(${n((turn * 180) / Math.PI + 90)})"><use href="#p" class="t p p${paws.length}"/></g>`);
  }

  const steps = Array.from({ length: 49 }, (_, i) => {
    const x = from + ((to - from) * i) / 48;
    return `${n(when(x))}%{transform:translate(${n(x - CAT.x)}px,${n(path(x) - CAT.y)}px)}`;
  });
  const still = width * 0.62; // 不播動畫的時候（網址後面加 #still），貓站在這裡

  const months = [];
  let last = -9;
  for (const c of cells) {
    if (c.date.slice(8) > '07' || c.col - last < 2.5 || c.col > weeks - 2) continue;
    last = c.col;
    months.push(say(`${+c.date.slice(5, 7)}月`, n(X(c.col) - 5), n(Y(6) + pitch * 1.75), 11.5, { dim: 0.8 }));
  }

  const total = days.reduce((sum, d) => sum + d.count, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
<title>過去一年 ${total} 次貢獻，橘貓正在吃</title>
<style>
.t{animation:${LOOP}s linear -4.4s infinite}
.cat{animation-name:cat;transform:translate(${n(still - CAT.x)}px,${n(path(still) - CAT.y)}px)}
.legs{animation:legs .66s steps(${CAT.frames}) infinite}
.o{transform:scale(var(--s))}
.p{opacity:0}
@keyframes legs{to{transform:translateX(${-CAT.w * CAT.frames}px)}}
@keyframes cat{${steps.join('')}to{transform:translate(${to}px,0)}}
${css.join('\n')}
#still:target *{animation:none}
</style>
<defs>
<image id="o" href="${CREAM}" x="-13.6" y="-13.6" width="30" height="30"/>
<g id="p" fill="#fff6e3"><ellipse rx="2.3" ry="1.9"/><circle cx="-2.4" cy="-2.6" r="1"/><circle cy="-3.5" r="1.1"/><circle cx="2.4" cy="-2.6" r="1"/></g>
<pattern id="dots" x="${n(left % pitch)}" y="${n(top % pitch)}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse" patternTransform="translate(${-pitch / 2} ${-pitch / 2})"><circle cx="${pitch / 2}" cy="${pitch / 2}" r="1.05" fill="#fff6e3" opacity=".34"/></pattern>
<linearGradient id="g" x2="0" y2="1"><stop offset="${n((top - pitch * 1.6) / height)}" stop-color="#000"/><stop offset="${n((top - pitch * 0.6) / height)}" stop-color="#fff"/><stop offset="${n((Y(6) + pitch * 0.6) / height)}" stop-color="#fff"/><stop offset="${n((Y(6) + pitch * 1.2) / height)}" stop-color="#000"/></linearGradient>
<mask id="m"><rect width="${width}" height="${height}" fill="url(#g)"/></mask>
<clipPath id="c"><rect width="${width}" height="${height}" rx="24"/></clipPath>
</defs>
<g id="still" clip-path="url(#c)">
<rect width="${width}" height="${height}" fill="#79608e"/>
<rect width="${width}" height="${height}" fill="url(#dots)" mask="url(#m)"/>
<g fill="#fff6e3">${words({ total, most: days.find((d) => d.count === most), left })}${months.join('')}</g>
${paws.join('')}
${cream.join('')}
<g class="t cat"><svg width="${CAT.w}" height="${CAT.h}"><image class="legs" href="${CAT.picture}" width="${CAT.w * CAT.frames}" height="${CAT.h}"/></svg></g>
</g>
</svg>
`;
}

const day = (date) => `${+date.slice(5, 7)} 月 ${+date.slice(8)} 日`;
await writeFile(here('../assets/cream-cat.svg'), draw({
  width: 846, height: 250, top: 106, weeks: 53, pitch: 15,
  route: (x) => (x < 470 ? [4.7, 1.15] : [3.5 + 1.2 * Math.max(0, 1 - (x - 470) / 90), 1.9 - 0.75 * Math.max(0, 1 - (x - 470) / 90)]),
  words: ({ total, most }) => say(`過去一年 ${total.toLocaleString('en')} 次貢獻`, 32, 44, 24)
    + say('一坨奶油是一天，越大坨貢獻越多。橘貓吃掉的，等等會補。', 32, 68, 14, { dim: 0.9 })
    + say(`最大坨是 ${day(most.date)}，${most.count} 次`, 814, 44, 14, { end: true, dim: 0.9 }),
}));
await writeFile(here('../assets/cream-cat-small.svg'), draw({
  width: 420, height: 264, top: 114, weeks: 24, pitch: 16,
  route: () => [4.3, 1.6],
  words: ({ total }) => say(`過去一年 ${total.toLocaleString('en')} 次貢獻`, 26, 44, 25)
    + say('這是最近 24 週，一坨奶油是一天，越大坨越多。', 26, 68, 15.5, { dim: 0.92 }),
}));
