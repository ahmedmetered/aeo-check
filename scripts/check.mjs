#!/usr/bin/env node
// Can AI assistants reach and read this site? GET requests only, nothing to install, works on localhost.
// Usage: node check.mjs <base URL> [--max 40]
const args = process.argv.slice(2), at = args.indexOf('--max');
const max = at >= 0 ? Number(args[at + 1]) : 40;
const given = args.find((a, i) => !a.startsWith('--') && !(at >= 0 && i === at + 1));
if (!given || !(max > 0)) { console.error('Usage: node check.mjs <base URL> [--max 40]'); process.exit(2); }
const base = new URL(/^https?:/.test(given) ? given : (/^(localhost|127\.)/.test(given) ? 'http://' : 'https://') + given);

const BOTS = { 'OAI-SearchBot': 'search', 'Claude-SearchBot': 'search', PerplexityBot: 'search', Googlebot: 'search', bingbot: 'search', 'ChatGPT-User': 'user', 'Claude-User': 'user', 'Perplexity-User': 'user', GPTBot: 'training', ClaudeBot: 'training', 'Google-Extended': 'training' };
const out = { FAIL: [], WARN: [], INFO: [] };
const say = (level, text) => out[level].push(text);
const get = async (url, agent = 'aeo-check') => {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': agent }, signal: AbortSignal.timeout(15000) });
    return { status: r.status, url: r.url, type: r.headers.get('content-type') || '', noindex: /noindex/i.test(r.headers.get('x-robots-tag') || ''), body: await r.text() };
  } catch (e) { return { status: 0, url: String(url), type: '', body: '', error: e.cause?.code || e.name }; }
};
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (h) => h.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : NAMED[e.toLowerCase()] ?? all)).replace(/\s+/g, ' ').trim();
const visible = (h) => plain(h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<head\b[\s\S]*?<\/head>/i, ' ').replace(/<[^>]+>/g, ' '));
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? plain(m[1] ?? m[2] ?? m[3]) : null; };
const tags = (h, name) => h.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || [];
const squash = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const pool = async (list, n, f) => { const q = [...list.entries()], res = []; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift());) res[x[0]] = await f(x[1]); })); return res; };

// robots.txt: the group naming the bot wins over "*"; the longest matching rule wins, Allow on a tie.
const robots = await get(new URL('/robots.txt', base));
const hasRobots = robots.status === 200 && !/html/.test(robots.type), groups = [], maps = [];
if (hasRobots) {
  let g = null, open = false;
  for (const raw of robots.body.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') { if (!open) groups.push(g = { agents: [], rules: [] }); g.agents.push(m[2].toLowerCase()); open = true; }
    else if (key === 'sitemap') maps.push(m[2]);
    else { open = false; if (g && (key === 'allow' || key === 'disallow') && m[2]) g.rules.push([key === 'allow', m[2]]); }
  }
}
const allowed = (bot, path) => {
  const named = groups.filter((g) => g.agents.includes(bot.toLowerCase())), use = named.length ? named : groups.filter((g) => g.agents.includes('*'));
  const hit = use.flatMap((g) => g.rules).filter(([, p]) => new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')).test(path)).sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0];
  return !hit || hit[0];
};
if (!hasRobots) say('INFO', `robots.txt: none (status ${robots.status}); crawlers take that as "allowed"`);

// Pages: the sitemap, or the links on the home page.
const home = await get(base);
if (home.status !== 200) { console.log(`FAIL home page answers ${home.status || home.error}: ${base}`); process.exit(1); }
const rebase = (u) => { try { const x = new URL(u, home.url); return new URL(x.pathname + x.search, base).href; } catch { return null; } };
const readMap = async (u, depth = 0) => {
  const r = await get(u); if (r.status !== 200 || !/<(urlset|sitemapindex)\b/i.test(r.body)) return null;
  const locs = [...r.body.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => plain(m[1]));
  if (!/<sitemapindex\b/i.test(r.body)) return locs;
  return depth ? [] : (await pool(locs.slice(0, 20), 4, (l) => readMap(rebase(l), 1))).flatMap((x) => x || []);
};
const mapUrl = maps[0] ? rebase(maps[0]) : new URL('/sitemap.xml', base).href, fromMap = await readMap(mapUrl);
if (!fromMap) say('WARN', `sitemap: ${mapUrl} is missing or not a sitemap; used the home page links instead`);
const hosts = new Set((fromMap || []).map((u) => { try { return new URL(u).host; } catch { return 'invalid'; } }));
if (fromMap && [...hosts].some((h) => h !== base.host)) say('INFO', `sitemap names ${[...hosts].join(', ')}, checked here on ${base.host}: right only if that is the final domain`);
const linked = tags(home.body, 'a').map((a) => attr(a, 'href')).filter((h) => h && !/^(mailto|tel|javascript|#)/i.test(h)).filter((h) => { try { return new URL(h, home.url).host === new URL(home.url).host; } catch { return false; } });
const every = [...new Set([base.href, ...(fromMap?.length ? fromMap : linked).map(rebase)])].filter((u) => u && !/\.(pdf|jpe?g|png|webp|svg|zip|xml|css|js)$/i.test(new URL(u).pathname));
const list = every.slice(0, max);
if (every.length > list.length) say('INFO', `checked ${list.length} of ${every.length} pages (--max ${every.length} for all)`);

for (const [bot, kind] of Object.entries(BOTS)) {
  const shut = list.filter((u) => !allowed(bot, new URL(u).pathname));
  if (shut.length) say(kind === 'training' ? 'INFO' : 'FAIL', `robots.txt keeps ${bot} (${kind}) out of ${shut.length} of ${list.length} pages${kind === 'training' ? ': fine if the owner wants that' : ''}`);
}
// The server or a firewall may turn agents away whatever robots.txt says. Real crawlers come from known addresses, so this is a hint.
for (const bot of Object.keys(BOTS).filter((b) => b !== 'Google-Extended')) {
  const r = await get(base, `Mozilla/5.0 (compatible; ${bot}/1.0)`);
  if (r.status !== 200) say('WARN', `home page answers ${r.status || r.error} to ${bot}; check the firewall`);
  else if (visible(r.body).length < visible(home.body).length / 2) say('WARN', `${bot} gets much less text on the home page than others`);
}
const gone = await get(new URL('/aeo-check-no-such-page-7f3a/', base));
if (gone.status === 200) say('FAIL', 'a page that does not exist answers 200 instead of 404');
else if (![404, 410].includes(gone.status)) say('WARN', `a page that does not exist answers ${gone.status || gone.error}`);

const CHECKED = ['telephone', 'email', 'streetAddress', 'postalCode', 'price', 'ratingValue', 'reviewCount'];
const titles = new Map(), offPage = new Map(); let withLd = 0;
await pool(list, 6, async (u) => {
  const r = await get(u), p = new URL(u).pathname;
  if (r.status !== 200) return say('FAIL', `${p} answers ${r.status || r.error}`);
  if (!/html/.test(r.type)) return;
  const h = r.body, text = visible(h), words = text.split(' ').length;
  if (words < 50) say('FAIL', `${p} has only ${words} words without JavaScript`);
  else if (words < 120) say('WARN', `${p} is thin without JavaScript: ${words} words`);
  if (r.noindex || tags(h, 'meta').some((m) => /^(robots|googlebot)$/i.test(attr(m, 'name') || '') && /noindex/i.test(attr(m, 'content') || ''))) say('WARN', `${p} is in the sitemap or menu but marked noindex`);
  const title = plain((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ''])[1]);
  if (!title) say('WARN', `${p} has no title`); else titles.set(title, [...(titles.get(title) || []), p]);
  if (!attr(tags(h, 'html')[0] || '', 'lang')) say('WARN', `${p} does not declare its language`);
  if (!tags(h, 'link').some((l) => /canonical/i.test(attr(l, 'rel') || '') && attr(l, 'href'))) say('WARN', `${p} has no canonical address`);
  if (!tags(h, 'meta').some((m) => /^description$/i.test(attr(m, 'name') || '') && attr(m, 'content'))) say('WARN', `${p} has no description`);
  const h1 = tags(h, 'h1').length; if (h1 !== 1) say('WARN', `${p} has ${h1} h1 headings`);
  const flat = squash(text + ' ' + tags(h, 'a').map((a) => attr(a, 'href') || '').join(' ')); let has = false;
  for (const [, a, code] of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/application\/ld\+json/i.test(a)) continue;
    has = true; let data;
    try { data = JSON.parse(code); } catch { say('FAIL', `${p} has structured data that is not valid JSON`); continue; }
    const miss = (what, v) => { const k = `${what} "${String(v).slice(0, 70)}"`; offPage.set(k, [...(offPage.get(k) || []), p]); };
    const walk = (x) => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== 'object') return;
      for (const k of CHECKED) for (const v of [x[k]].flat()) if ((typeof v === 'string' || typeof v === 'number') && v !== '' && !flat.includes(squash(v))) miss(k, v);
      if (x['@type'] === 'Question') { if (!flat.includes(squash(x.name))) miss('question', x.name); const t = [x.acceptedAnswer].flat()[0]?.text; if (t && !flat.includes(squash(plain(t.replace(/<[^>]+>/g, ' '))))) miss('answer', t); }
      Object.values(x).forEach(walk);
    };
    walk(data);
  }
  if (has) withLd++;
});
for (const [t, ps] of titles) if (ps.length > 1) say('WARN', `same title "${t}" on ${ps.join(', ')}`);
for (const [k, ps] of offPage) say('WARN', `structured data has ${k}, not in the visible text of ${ps.slice(0, 3).join(', ')}${ps.length > 3 ? ` and ${ps.length - 3} more` : ''}`);
say(withLd ? 'INFO' : 'WARN', `structured data on ${withLd} of ${list.length} pages`);
const llms = await get(new URL('/llms.txt', base)), hasLlms = llms.status === 200 && !/html/.test(llms.type);
say('INFO', hasLlms ? `llms.txt: ${llms.body.length} characters` : 'llms.txt: none (optional)');
if (hasLlms) await pool([...new Set([...llms.body.matchAll(/\]\((https?:[^)\s]+)\)/g)].map((m) => m[1]))].filter((l) => hosts.has(new URL(l).host) || new URL(l).host === base.host).slice(0, 30), 6, async (l) => { const r = await get(rebase(l)); if (r.status !== 200) say('WARN', `llms.txt links to ${l}, which answers ${r.status || r.error}`); });

console.log(`AEO check of ${base.href}: ${list.length} pages, ${out.FAIL.length} FAIL, ${out.WARN.length} WARN\n`);
for (const level of ['FAIL', 'WARN', 'INFO']) for (const t of out[level].sort()) console.log(level.padEnd(5) + t);
