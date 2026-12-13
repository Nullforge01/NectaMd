import { C, box } from '../lib/define.js';
import { usage, pick, rnd, getJson, targets, tag, digits } from '../lib/helpers.js';
import { plainHandlers } from '../lib/hooks.js';

const c = C('GAMES');
const G = new Map();     // `${game}:${jid}` -> state
const LAST = new Map();  // jid -> the game most recently started there (plain messages answer this one)
const TTL = 15 * 60 * 1000;
const key = (g, x) => `${g}:${x.jid}`;
const put = (x, g, s) => { G.set(key(g, x), { ...s, t: Date.now() }); LAST.set(x.jid, g); };
const drop = (x, g) => G.delete(key(g, x));
const award = (x, n = 10) => { x.db.user(x.num).points += n; x.db.write(); return `+${n} pts (total ${x.db.user(x.num).points})`; };
const live = (x, g) => {
  const s = G.get(key(g, x));
  if (s && Date.now() - s.t > TTL) { G.delete(key(g, x)); }
  else if (s) return s;
  throw Object.assign(new Error('no game'), { userMessage: `No ${g} running here. Start one first.` });
};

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

// Offline questions, used when the online trivia service is busy.
const BANK = [
  ['What is the capital of Australia?', 'Canberra', ['Sydney', 'Melbourne', 'Perth'], 'Geography'],
  ['Which planet is known as the Red Planet?', 'Mars', ['Venus', 'Jupiter', 'Mercury'], 'Science'],
  ['How many continents are there?', '7', ['5', '6', '8'], 'Geography'],
  ['Which is the largest ocean?', 'Pacific', ['Atlantic', 'Indian', 'Arctic'], 'Geography'],
  ['What is the chemical symbol for gold?', 'Au', ['Ag', 'Gd', 'Go'], 'Science'],
  ['Who wrote Romeo and Juliet?', 'William Shakespeare', ['Charles Dickens', 'Jane Austen', 'Mark Twain'], 'Books'],
  ['What is the smallest prime number?', '2', ['0', '1', '3'], 'Maths'],
  ['What is the hardest natural substance?', 'Diamond', ['Quartz', 'Granite', 'Steel'], 'Science'],
  ['What is the capital of Zimbabwe?', 'Harare', ['Bulawayo', 'Mutare', 'Gweru'], 'Geography'],
  ['Which river flows over Victoria Falls?', 'Zambezi', ['Limpopo', 'Nile', 'Congo'], 'Geography'],
  ['How many players are on the pitch for one football (soccer) team?', '11', ['9', '10', '12'], 'Sport'],
  ['What is the largest mammal?', 'Blue whale', ['African elephant', 'Giraffe', 'Hippopotamus'], 'Nature'],
  ['Which gas do plants absorb from the air?', 'Carbon dioxide', ['Oxygen', 'Nitrogen', 'Helium'], 'Science'],
  ['In which year did World War II end?', '1945', ['1939', '1943', '1950'], 'History'],
  ['What is the capital of Japan?', 'Tokyo', ['Kyoto', 'Osaka', 'Seoul'], 'Geography'],
  ['What is the boiling point of water at sea level in °C?', '100', ['90', '110', '120'], 'Science'],
  ['Who painted the Mona Lisa?', 'Leonardo da Vinci', ['Michelangelo', 'Raphael', 'Pablo Picasso'], 'Art'],
  ['Which is the largest country by area?', 'Russia', ['Canada', 'China', 'United States'], 'Geography'],
  ['Which planet is famous for its prominent ring system?', 'Saturn', ['Mars', 'Venus', 'Mercury'], 'Science'],
  ['What is the capital of Egypt?', 'Cairo', ['Alexandria', 'Luxor', 'Giza'], 'Geography'],
  ['How many sides does a hexagon have?', '6', ['5', '7', '8'], 'Maths'],
  ['What does HTML stand for?', 'HyperText Markup Language', ['HighText Machine Language', 'HyperTool Multi Language', 'Home Text Markup Language'], 'Tech'],
  ['What is the currency of Japan?', 'Yen', ['Won', 'Yuan', 'Ringgit'], 'Geography'],
  ['What is the fastest land animal?', 'Cheetah', ['Lion', 'Greyhound', 'Leopard'], 'Nature'],
  ['Which organ pumps blood around the body?', 'Heart', ['Liver', 'Lung', 'Kidney'], 'Science'],
  ['Mount Everest is part of which mountain range?', 'Himalayas', ['Andes', 'Alps', 'Rockies'], 'Geography'],
  ['How many days are there in a leap year?', '366', ['365', '364', '367'], 'Maths'],
  ['Who co-founded Microsoft with Paul Allen?', 'Bill Gates', ['Steve Jobs', 'Mark Zuckerberg', 'Elon Musk'], 'Tech'],
  ['What is H2O more commonly known as?', 'Water', ['Salt', 'Oxygen', 'Hydrogen peroxide'], 'Science'],
  ['Which language has the most native speakers?', 'Mandarin Chinese', ['English', 'Spanish', 'Hindi'], 'Culture'],
];

const board = (b) => b.map((v, i) => v || i + 1).reduce((s, v, i) => s + String(v).padStart(2, ' ') + (i % 3 === 2 ? '\n' : ' |'), '').replace(/X/g, '❌').replace(/O/g, '⭕');
const WIN = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const won = (b, m) => WIN.some((w) => w.every((i) => b[i] === m));
const botMove = (b) => {   // win > block > centre > corner > anything
  const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  for (const m of ['O', 'X']) for (const i of free) { const t = [...b]; t[i] = m; if (won(t, m)) return i; }
  return [4, 0, 2, 6, 8].find((i) => free.includes(i)) ?? pick(free);
};

// ---- answering (shared by the commands and by plain messages) ----
const ANSWER = {
  trivia(x, a) {
    const s = live(x, 'trivia'); a = a.toLowerCase(); drop(x, 'trivia');
    return x.reply(a === s.a ? `✅ Correct! ${award(x)}` : `❌ Nope. It was *${s.ans}*.`);
  },
  hangman(x, l) {
    const s = live(x, 'hangman'); l = l.toLowerCase();
    if (s.g.has(l)) return x.reply('Already guessed.');
    s.g.add(l);
    if (!s.w.includes(l)) s.left--;
    const shown = [...s.w].map((ch) => (s.g.has(ch) ? ch : '_')).join(' ');
    if (!shown.includes('_')) { drop(x, 'hangman'); return x.reply(`🎉 You got it: *${s.w}*! ${award(x, 15)}`); }
    if (s.left <= 0) { drop(x, 'hangman'); return x.reply(`💀 Out of lives. The word was *${s.w}*.`); }
    return x.reply(`${shown}\nLives: ${'❤️'.repeat(s.left)}\nTried: ${[...s.g].join(' ')}`);
  },
  ttt(x, n) {
    const s = live(x, 'ttt'); n -= 1;
    if (s.p[s.turn] !== x.sender) return x.reply("It's not your turn.");
    if (!(n >= 0 && n < 9) || s.b[n]) return x.reply('Pick a free square 1-9.');
    s.b[n] = s.turn;
    if (won(s.b, s.turn)) { drop(x, 'ttt'); return x.reply(`${board(s.b)}\n🏆 ${tag(x.sender)} wins! ${award(x, 20)}`, { mentions: [x.sender] }); }
    if (s.b.every(Boolean)) { drop(x, 'ttt'); return x.reply(`${board(s.b)}\n🤝 Draw.`); }
    if (s.p.O === 'bot') {
      s.b[botMove(s.b)] = 'O';
      if (won(s.b, 'O')) { drop(x, 'ttt'); return x.reply(`${board(s.b)}\n🤖 I win this one!`); }
      if (s.b.every(Boolean)) { drop(x, 'ttt'); return x.reply(`${board(s.b)}\n🤝 Draw.`); }
      return x.reply(`${board(s.b)}\nYour move (1-9).`);
    }
    s.turn = s.turn === 'X' ? 'O' : 'X';
    return x.reply(`${board(s.b)}\nNext: ${tag(s.p[s.turn])}`, { mentions: [s.p[s.turn]] });
  },
  wordle(x, g) {
    const s = live(x, 'wordle'); g = g.toLowerCase();
    const row = [...g].map((ch, i) => (ch === s.w[i] ? '🟩' : s.w.includes(ch) ? '🟨' : '⬛')).join('');
    s.tries.push(`${row} ${g}`);
    if (g === s.w) { drop(x, 'wordle'); return x.reply(`${s.tries.join('\n')}\n🎉 Solved in ${s.tries.length}! ${award(x, 25 - s.tries.length * 2)}`); }
    if (s.tries.length >= 6) { drop(x, 'wordle'); return x.reply(`${s.tries.join('\n')}\n😢 The word was *${s.w}*.`); }
    return x.reply(`${s.tries.join('\n')}\n${6 - s.tries.length} tries left`);
  },
  math(x, v) {
    const s = live(x, 'math'); drop(x, 'math');
    return x.reply(v === s.v ? `✅ Correct in ${((Date.now() - s.t0) / 1000).toFixed(1)}s! ${award(x, 8)}` : `❌ It was *${s.v}*.`);
  },
  riddle(x, t, quiet) {
    const s = live(x, 'riddle');
    if (t.toLowerCase().includes(s.a)) { drop(x, 'riddle'); return x.reply(`✅ Yes, *${s.a}*! ${award(x, 12)}`); }
    return quiet ? undefined : x.reply(`❌ Not quite, try again (or ${x.prefix}gstop to give up).`);
  },
  ng(x, n) {
    const s = live(x, 'ng'); s.tries++;
    if (n === s.n) { drop(x, 'ng'); return x.reply(`🎉 Got it in ${s.tries}! ${award(x, Math.max(5, 25 - s.tries * 2))}`); }
    return x.reply(n < s.n ? '📈 Higher' : '📉 Lower');
  },
  scramble(x, w) {
    const s = live(x, 'scramble');
    if (w.toLowerCase() === s.w) { drop(x, 'scramble'); return x.reply(`✅ ${s.w}! ${award(x, 10)}`); }
    return x.reply('❌ Try again.');
  },
};

// Plain messages answer the game that was started last in this chat.
const SHAPE = { trivia: /^[a-d]$/i, hangman: /^[a-z]$/i, wordle: /^[a-z]{5}$/i, math: /^-?\d+$/, ng: /^\d{1,3}$/, scramble: /^[a-z]{3,12}$/i, ttt: /^[1-9]$/, riddle: /^[\w\s'-]{2,30}$/ };
plainHandlers.push(async (x) => {
  const g = LAST.get(x.jid), s = g && G.get(key(g, x));
  if (!s || Date.now() - s.t > TTL) return false;
  const t = x.text.trim();
  if (!SHAPE[g]?.test(t)) return false;
  if (g === 'ttt' && s.p[s.turn] !== x.sender) return false;
  if (g === 'riddle') { if (!t.toLowerCase().includes(s.a)) return false; await ANSWER.riddle(x, t, true); return true; }
  const arg = ['math', 'trivia', 'hangman', 'wordle', 'scramble', 'riddle'].includes(g) ? t : Number(t);
  await ANSWER[g](x, arg);
  return true;
});

export default [
  c('trivia', 'Multiple-choice trivia (answer with a, b, c or d)', async (x) => {
    let q, ans, opts, meta;
    try {
      const d = (await getJson('https://opentdb.com/api.php?amount=1&type=multiple')).results?.[0];
      if (d) { q = decode(d.question); ans = decode(d.correct_answer); opts = shuffle([ans, ...d.incorrect_answers.map(decode)]); meta = `${decode(d.category)} • ${d.difficulty}`; }
    } catch { /* use the offline bank */ }
    if (!q) { const [bq, ba, bw, bc] = pick(BANK); q = bq; ans = ba; opts = shuffle([ba, ...bw]); meta = bc; }
    put(x, 'trivia', { a: 'abcd'[opts.indexOf(ans)], ans });
    return x.reply(`🧠 *${q}*\n${meta}\n\n${opts.map((o, i) => `${'ABCD'[i]}. ${o}`).join('\n')}\n\nReply with a, b, c or d.`);
  }, { cooldown: 5000 }),
  c('ans', 'Answer trivia: ans <a-d>', (x) => {
    const a = (x.args[0] || '').toLowerCase();
    if (!/^[a-d]$/.test(a)) return usage(x, '<a|b|c|d>');
    return ANSWER.trivia(x, a);
  }),
  c('hangman', 'Start hangman (then send single letters)', (x) => {
    const w = pick(WORDS);
    put(x, 'hangman', { w, g: new Set(), left: 6 });
    return x.reply(`🪢 Hangman started!\n${'_ '.repeat(w.length)}\nSend a letter to guess.`);
  }),
  c('hg', 'Hangman guess: hg <letter>', (x) => {
    const l = (x.args[0] || '').toLowerCase();
    if (!/^[a-z]$/.test(l)) return usage(x, '<letter>');
    return ANSWER.hangman(x, l);
  }),
  c('tictactoe', 'Tic-tac-toe: tictactoe @user (or alone to play me)', (x) => {
    const t = targets(x.msg, x.args)[0];
    put(x, 'ttt', { b: Array(9).fill(''), p: { X: x.sender, O: t || 'bot' }, turn: 'X' });
    return x.reply(`⭕❌ ${tag(x.sender)} (X) vs ${t ? tag(t) : '🤖 me'} (O)\n\n${board(Array(9).fill(''))}\n${tag(x.sender)} starts. Send a number 1-9.`, { mentions: t ? [x.sender, t] : [x.sender] });
  }),
  c('tm', 'Tic-tac-toe move: tm <1-9>', (x) => ANSWER.ttt(x, Number(x.args[0]))),
  c('wordle', 'Start Wordle (5 letters, 6 tries)', (x) => {
    put(x, 'wordle', { w: pick(WORDLE), tries: [] });
    return x.reply('🟩 Wordle started! Send a 5-letter word.\n🟩 right spot • 🟨 wrong spot • ⬛ not in word');
  }),
  c('wg', 'Wordle guess: wg <word>', (x) => {
    const g = (x.args[0] || '').toLowerCase();
    if (!/^[a-z]{5}$/.test(g)) return usage(x, '<5-letter word>');
    return ANSWER.wordle(x, g);
  }),
  c('mathgame', 'Quick maths question', (x) => {
    const a = rnd(2, 40), b = rnd(2, 20), op = pick(['+', '-', '*']);
    put(x, 'math', { v: String(op === '+' ? a + b : op === '-' ? a - b : a * b), t0: Date.now() });
    return x.reply(`➗ What is *${a} ${op} ${b}*?\nSend the number.`);
  }),
  c('mans', 'Answer maths: mans <number>', (x) => ANSWER.math(x, x.args[0] || '')),
  c('riddle', 'Get a riddle (just type the answer)', (x) => {
    const [q, a] = pick(RIDDLES);
    put(x, 'riddle', { a });
    return x.reply(`🧩 ${q}\nType your answer.`);
  }),
  c('rans', 'Answer riddle: rans <word>', (x) => ANSWER.riddle(x, x.text || '')),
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
  c('numguess', 'Guess a number 1-100 (then send numbers)', (x) => {
    put(x, 'ng', { n: rnd(1, 100), tries: 0 });
    return x.reply('🔢 I picked a number from 1 to 100. Send your guess.');
  }),
  c('ng', 'Number guess: ng <number>', (x) => {
    const n = Number(x.args[0]);
    if (!Number.isInteger(n)) return usage(x, '<number>');
    return ANSWER.ng(x, n);
  }),
  c('scramble', 'Unscramble the word (then type it)', (x) => {
    const w = pick(WORDS);
    let s = shuffle([...w]).join('');
    if (s === w) s = [...w].reverse().join('');
    put(x, 'scramble', { w });
    return x.reply(`🔀 Unscramble: *${s}*\nType the word.`);
  }),
  c('sans', 'Scramble answer: sans <word>', (x) => ANSWER.scramble(x, x.args[0] || '')),
  c('gstop', 'Stop all games in this chat', (x) => {
    for (const k of [...G.keys()]) if (k.endsWith(':' + x.jid)) G.delete(k);
    LAST.delete(x.jid);
    return x.reply('🛑 Games stopped.');
  }),
  c('leaderboard', 'Top players by points', (x) => {
    const top = Object.entries(x.db.data.users).sort((a, b) => b[1].points - a[1].points).slice(0, 10).filter(([, u]) => u.points > 0);
    return x.reply(top.length ? box('LEADERBOARD', top.map(([n, u], i) => `${i + 1}. +${n} — ${u.points} pts`)) : 'No points yet. Play a game!');
  }),
];
