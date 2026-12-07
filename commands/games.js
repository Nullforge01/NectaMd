import { C, box } from '../lib/define.js';
import { usage, pick, rnd, getJson, targets, tag, digits } from '../lib/helpers.js';

const c = C('GAMES');
const G = new Map(); // `${game}:${jid}` -> state
const key = (g, x) => `${g}:${x.jid}`;
const award = (x, n = 10) => { x.db.user(x.num).points += n; x.db.write(); return `+${n} pts (total ${x.db.user(x.num).points})`; };
const live = (x, g) => { const s = G.get(key(g, x)); if (!s) throw Object.assign(new Error('no game'), { userMessage: `No ${g} running. Start one first.` }); return s; };

const WORDS = ['planet', 'rocket', 'wizard', 'jungle', 'bridge', 'castle', 'pirate', 'silver', 'garden', 'coffee', 'dragon', 'puzzle', 'camera', 'island', 'market', 'winter', 'summer', 'ticket', 'orange', 'laptop', 'future', 'energy', 'forest', 'guitar', 'hunter', 'mirror', 'shadow', 'thunder'];
const WORDLE = ['apple', 'brave', 'crane', 'dream', 'eagle', 'flame', 'ghost', 'happy', 'ivory', 'jolly', 'knife', 'lemon', 'mango', 'night', 'ocean', 'piano', 'queen', 'river', 'storm', 'tiger', 'unity', 'vivid', 'water', 'youth', 'zebra', 'light', 'bread', 'cloud'];
const RIDDLES = [
  ['What has keys but cannot open locks?', 'piano'], ['What gets wetter the more it dries?', 'towel'], ['What has hands but cannot clap?', 'clock'],
  ['What can travel around the world while staying in a corner?', 'stamp'], ['The more you take, the more you leave behind. What am I?', 'footsteps'],
  ['What has a head and a tail but no body?', 'coin'], ['What begins with T, ends with T, and has T in it?', 'teapot'], ['What has many teeth but cannot bite?', 'comb'],
  ['I speak without a mouth and hear without ears. What am I?', 'echo'], ['What comes down but never goes up?', 'rain'],
];
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&').replace(/&eacute;/g, 'é').replace(/&ldquo;|&rdquo;/g, '"').replace(/&[a-z]+;/g, '');
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);

const board = (b) => b.map((v, i) => v || i + 1).reduce((s, v, i) => s + String(v).padStart(2, ' ') + (i % 3 === 2 ? '\n' : ' |'), '').replace(/X/g, '❌').replace(/O/g, '⭕');
const WIN = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

export default [
  c('trivia', 'Multiple-choice trivia', async (x) => {
    const d = (await getJson('https://opentdb.com/api.php?amount=1&type=multiple')).results?.[0];
    if (!d) return x.reply('Trivia service is busy, try again.');
    const opts = shuffle([d.correct_answer, ...d.incorrect_answer || d.incorrect_answers]).map(decode);
    G.set(key('trivia', x), { a: 'abcd'[opts.indexOf(decode(d.correct_answer))], ans: decode(d.correct_answer) });
    return x.reply(`🧠 *${decode(d.question)}*\n${decode(d.category)} • ${d.difficulty}\n\n${opts.map((o, i) => `${'ABCD'[i]}. ${o}`).join('\n')}\n\nAnswer with ${x.prefix}ans <a-d>`);
  }, { cooldown: 5000 }),
  c('ans', 'Answer trivia: ans <a-d>', (x) => {
    const s = live(x, 'trivia'), a = (x.args[0] || '').toLowerCase();
    if (!/^[a-d]$/.test(a)) return usage(x, '<a|b|c|d>');
    G.delete(key('trivia', x));
    return x.reply(a === s.a ? `✅ Correct! ${award(x)}` : `❌ Nope. It was *${s.ans}*.`);
  }),
  c('hangman', 'Start hangman', (x) => {
    const w = pick(WORDS);
    G.set(key('hangman', x), { w, g: new Set(), left: 6 });
    return x.reply(`🪢 Hangman started!\n${'_ '.repeat(w.length)}\nGuess with ${x.prefix}hg <letter>`);
  }),
  c('hg', 'Hangman guess: hg <letter>', (x) => {
    const s = live(x, 'hangman'), l = (x.args[0] || '').toLowerCase();
    if (!/^[a-z]$/.test(l)) return usage(x, '<letter>');
    if (s.g.has(l)) return x.reply('Already guessed.');
    s.g.add(l);
    if (!s.w.includes(l)) s.left--;
    const shown = [...s.w].map((ch) => (s.g.has(ch) ? ch : '_')).join(' ');
    if (!shown.includes('_')) { G.delete(key('hangman', x)); return x.reply(`🎉 You got it: *${s.w}*! ${award(x, 15)}`); }
    if (s.left <= 0) { G.delete(key('hangman', x)); return x.reply(`💀 Out of lives. The word was *${s.w}*.`); }
    return x.reply(`${shown}\nLives: ${'❤️'.repeat(s.left)}\nTried: ${[...s.g].join(' ')}`);
  }),
  c('tictactoe', 'Challenge someone: tictactoe @user', (x) => {
    const t = targets(x.msg, x.args);
    if (!t.length) return usage(x, '@opponent');
    G.set(key('ttt', x), { b: Array(9).fill(''), p: { X: x.sender, O: t[0] }, turn: 'X' });
    return x.reply(`⭕❌ ${tag(x.sender)} (X) vs ${tag(t[0])} (O)\n\n${board(Array(9).fill(''))}\n${tag(x.sender)} starts. Use ${x.prefix}tm <1-9>`, { mentions: [x.sender, t[0]] });
  }),
  c('tm', 'Tic-tac-toe move: tm <1-9>', (x) => {
    const s = live(x, 'ttt'), n = Number(x.args[0]) - 1;
    if (s.p[s.turn] !== x.sender) return x.reply("It's not your turn.");
    if (!(n >= 0 && n < 9) || s.b[n]) return x.reply('Pick a free square 1-9.');
    s.b[n] = s.turn;
    if (WIN.some((w) => w.every((i) => s.b[i] === s.turn))) { G.delete(key('ttt', x)); return x.reply(`${board(s.b)}\n🏆 ${tag(x.sender)} wins! ${award(x, 20)}`, { mentions: [x.sender] }); }
    if (s.b.every(Boolean)) { G.delete(key('ttt', x)); return x.reply(`${board(s.b)}\n🤝 Draw.`); }
    s.turn = s.turn === 'X' ? 'O' : 'X';
    return x.reply(`${board(s.b)}\nNext: ${tag(s.p[s.turn])}`, { mentions: [s.p[s.turn]] });
  }),
  c('wordle', 'Start Wordle (5 letters, 6 tries)', (x) => {
    G.set(key('wordle', x), { w: pick(WORDLE), tries: [] });
    return x.reply(`🟩 Wordle started! Guess a 5-letter word with ${x.prefix}wg <word>\n🟩 right spot • 🟨 wrong spot • ⬛ not in word`);
  }),
  c('wg', 'Wordle guess: wg <word>', (x) => {
    const s = live(x, 'wordle'), g = (x.args[0] || '').toLowerCase();
    if (!/^[a-z]{5}$/.test(g)) return usage(x, '<5-letter word>');
    const row = [...g].map((ch, i) => (ch === s.w[i] ? '🟩' : s.w.includes(ch) ? '🟨' : '⬛')).join('');
    s.tries.push(`${row} ${g}`);
    if (g === s.w) { G.delete(key('wordle', x)); return x.reply(`${s.tries.join('\n')}\n🎉 Solved in ${s.tries.length}! ${award(x, 25 - s.tries.length * 2)}`); }
    if (s.tries.length >= 6) { G.delete(key('wordle', x)); return x.reply(`${s.tries.join('\n')}\n😢 The word was *${s.w}*.`); }
    return x.reply(`${s.tries.join('\n')}\n${6 - s.tries.length} tries left`);
  }),
  c('mathgame', 'Quick maths question', (x) => {
    const a = rnd(2, 40), b = rnd(2, 20), op = pick(['+', '-', '*']);
    G.set(key('math', x), { v: String(op === '+' ? a + b : op === '-' ? a - b : a * b), t: Date.now() });
    return x.reply(`➗ What is *${a} ${op} ${b}*?\nAnswer with ${x.prefix}mans <number>`);
  }),
  c('mans', 'Answer maths: mans <number>', (x) => {
    const s = live(x, 'math');
    G.delete(key('math', x));
    return x.reply(x.args[0] === s.v ? `✅ Correct in ${((Date.now() - s.t) / 1000).toFixed(1)}s! ${award(x, 8)}` : `❌ It was *${s.v}*.`);
  }),
  c('riddle', 'Get a riddle', (x) => {
    const [q, a] = pick(RIDDLES);
    G.set(key('riddle', x), { a });
    return x.reply(`🧩 ${q}\nAnswer with ${x.prefix}rans <word>`);
  }),
  c('rans', 'Answer riddle: rans <word>', (x) => {
    const s = live(x, 'riddle');
    if ((x.text || '').toLowerCase().includes(s.a)) { G.delete(key('riddle', x)); return x.reply(`✅ Yes, *${s.a}*! ${award(x, 12)}`); }
    return x.reply('❌ Not quite, try again (or gstop to give up).');
  }),
  c('rps', 'Rock paper scissors: rps rock|paper|scissors', (x) => {
    const m = { rock: '🪨', paper: '📄', scissors: '✂️' }, u = (x.args[0] || '').toLowerCase();
    if (!m[u]) return usage(x, 'rock|paper|scissors');
    const b = pick(Object.keys(m));
    const win = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const res = u === b ? '🤝 Draw' : win[u] === b ? `🏆 You win! ${award(x, 5)}` : '😈 I win!';
    return x.reply(`You ${m[u]} vs Bot ${m[b]}\n${res}`);
  }),
  c('slots', 'Spin the slot machine', (x) => {
    const s = Array.from({ length: 3 }, () => pick(['🍒', '🍋', '🍇', '💎', '7️⃣', '🔔']));
    const win = s[0] === s[1] && s[1] === s[2];
    return x.reply(`🎰 ${s.join(' | ')}\n${win ? `🎉 JACKPOT! ${award(x, 50)}` : s[0] === s[1] || s[1] === s[2] ? `Nice pair! ${award(x, 5)}` : 'No luck, spin again.'}`);
  }),
  c('numguess', 'Guess a number 1-100', (x) => {
    G.set(key('ng', x), { n: rnd(1, 100), tries: 0 });
    return x.reply(`🔢 I picked a number 1-100. Guess with ${x.prefix}ng <number>`);
  }),
  c('ng', 'Number guess: ng <number>', (x) => {
    const s = live(x, 'ng'), n = Number(x.args[0]);
    if (!Number.isInteger(n)) return usage(x, '<number>');
    s.tries++;
    if (n === s.n) { G.delete(key('ng', x)); return x.reply(`🎉 Got it in ${s.tries}! ${award(x, Math.max(5, 25 - s.tries * 2))}`); }
    return x.reply(n < s.n ? '📈 Higher' : '📉 Lower');
  }),
  c('scramble', 'Unscramble the word', (x) => {
    const w = pick(WORDS);
    let s = shuffle([...w]).join('');
    if (s === w) s = [...w].reverse().join('');
    G.set(key('scramble', x), { w });
    return x.reply(`🔀 Unscramble: *${s}*\nAnswer with ${x.prefix}sans <word>`);
  }),
  c('sans', 'Scramble answer: sans <word>', (x) => {
    const s = live(x, 'scramble');
    if ((x.args[0] || '').toLowerCase() === s.w) { G.delete(key('scramble', x)); return x.reply(`✅ ${s.w}! ${award(x, 10)}`); }
    return x.reply('❌ Try again.');
  }),
  c('gstop', 'Stop all games in this chat', (x) => {
    for (const k of [...G.keys()]) if (k.endsWith(':' + x.jid)) G.delete(k);
    return x.reply('🛑 Games stopped.');
  }),
  c('leaderboard', 'Top players by points', (x) => {
    const top = Object.entries(x.db.data.users).sort((a, b) => b[1].points - a[1].points).slice(0, 10).filter(([, u]) => u.points > 0);
    return x.reply(top.length ? box('LEADERBOARD', top.map(([n, u], i) => `${i + 1}. +${n} — ${u.points} pts`)) : 'No points yet. Play a game!');
  }),
];
