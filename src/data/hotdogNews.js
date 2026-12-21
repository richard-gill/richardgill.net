// The Daily Wiener: hot dog news, gathered at build time.
// The site is static, so headlines refresh whenever it rebuilds. The deploy
// workflow rebuilds every morning (see .github/workflows/deploy.yml).
//
// Two sections: UK stories (rare, so we search UK sites specifically and keep
// them for longer) and the newest stories from around the world.
//
// Sources: Bing News RSS (real article URLs, summaries, usually a thumbnail),
// plus Google News UK edition for extra UK coverage (headlines only). Articles
// without a thumbnail get the publisher's own og:image where possible.

const UK_SITES = 'site:co.uk OR site:bbc.com OR site:theguardian.com';
const BING_QUERIES = [
	// World
	'"hot dog"',
	'"hot dogs"',
	'hotdog',
	// UK
	`"hot dog" (${UK_SITES})`,
	`"hot dogs" (${UK_SITES})`,
	`hotdog (${UK_SITES})`,
	`intitle:"hot dog" (${UK_SITES})`,
	`intitle:"hot dogs" (${UK_SITES})`,
];
const bingUrl = (q) =>
	`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&qft=${encodeURIComponent('sortbydate="1"')}&mkt=en-GB`;

const GOOGLE_URL =
	'https://news.google.com/rss/search?q=' +
	encodeURIComponent('"hot dog" OR "hot dogs" OR hotdog when:90d') +
	'&hl=en-GB&gl=GB&ceid=GB:en';

const MAX_WORLD = 30;
const MAX_UK = 15;
const UK_MAX_AGE_DAYS = 90;

// UK outlets: any .uk domain, plus big UK publishers on .com domains.
const UK_DOMAINS = ['bbc.com', 'theguardian.com', 'standard.co.uk', 'thetimes.com', 'gbnews.com', 'thelondoneconomic.com'];
export const isUK = (a) =>
	[hostname(a.link), hostname(a.sourceUrl || '')].some(
		(h) => /\.uk$/.test(h) || UK_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)),
	);

// ---------- relevance ----------
// Each story gets a score; only stories that are really about hot dogs (as food) make the paper.
const HOT_DOG_RE = /\bhot[\s-]?dogs?\b|\bhotdogs?\b/gi;
// Hot dog chains and famous names count as hot dog stories even without the words.
const BRAND_RE = /\b(wienerschnitzel|nathan'?s famous|nathan'?s hot|gray'?s papaya|portillo'?s|frankfurter|bratwurst|currywurst|corn ?dogs?|pylsur)\b/i;
// Words that show the story is about food.
const FOOD_RE =
	/\b(menu|restaurants?|cafe|café|diner|stands?|vendors?|carts?|kiosk|food|foods|eats?|ate|eating|chefs?|recipes?|cook(?:ing|ed)?|grill(?:ed|ing)?|buns?|mustard|ketchup|relish|chil[ie]|sauerkraut|onions|toppings?|sausages?|frank(?:s|furters?)?|wieners?|footlong|contest|eating contest|costco|ikea|ballpark|stadium|festival|sonoran|chicago[- ]style|taste[sd]?|tasty|ranked|brands?|grocery|served|serves|serving|deal|price|cheap|combo|snacks?|lunch|dinner|barbecue|bbq|butcher|deli)\b|[$£€]\s?\d/gi;
// Probably not about eating one.
const PET_RE = /\b(dachshunds?|pupp(?:y|ies)|pups?|pets?|wiener dogs?|dog beds?|mugs?|toy)\b/i;
const GRIM_RE = /\b(killed|killing|murder(?:ed)?|stabb(?:ed|ing)|shooting|shot dead|fatal(?:ly)?|dies|died|death|assault(?:ed)?|charged with|manslaughter)\b/i;
// Games, films and TV that just have "hot dog" in the name.
const GAME_RE = /\b(vr|ps[45]|xbox|nintendo|steam|trophies|trophy|video ?game|gameplay|shooter|card game|cards)\b/i;
const SCREEN_RE = /\b(casting|movie|film|series|episode|comic|sitcom|trailer)\b/i;
const ROUNDUP_RE = /\b(round-?up|newsletter|what'?s on|live updates?|briefing|morning report)\b/i;

const count = (re, text) => (text.match(re) || []).length;

/**
 * How much a story is about hot dogs. 7 or more makes the paper: "hot dog" in the headline
 * gets a story in unless something says it's about pets, games, TV, crime or a roundup.
 * Food words push it up the rankings (and towards the front page).
 */
export function relevanceScore(a) {
	const title = a.title || '';
	const text = `${title} ${a.summary || ''}`;
	let score = 0;
	const inTitle = count(HOT_DOG_RE, title);
	if (inTitle) score += 7;
	else if (BRAND_RE.test(title)) score += 6;
	else score += Math.min(2, count(HOT_DOG_RE, a.summary || '')); // a passing mention in the summary
	if (count(HOT_DOG_RE, text) >= 2) score += 1;
	score += Math.min(3, new Set((text.match(FOOD_RE) || []).map((w) => w.toLowerCase())).size);
	if (PET_RE.test(text)) score -= 4;
	if (GAME_RE.test(title)) score -= 5;
	if (SCREEN_RE.test(title)) score -= 4;
	if (GRIM_RE.test(text)) score -= 5;
	if (ROUNDUP_RE.test(title)) score -= 3;
	if (title.split(/\s+/).length < 4) score -= 10; // "US News" and other non-headlines
	return score;
}
export const RELEVANCE_THRESHOLD = 7;
export const isAboutHotDogs = (a) => relevanceScore(a) >= RELEVANCE_THRESHOLD;

// ---------- duplicate detection ----------
// The same story often arrives from several searches and outlets with different headlines.
const STOPWORDS = new Set(
	'a an and are as at be but by for from has have how in is it its of on or that the their this to was were what when where which who why will with you your i we our they he she his her them after over into than then just about more most new says said video watch photos hot dog dogs hotdog hotdogs'.split(' '),
);
const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
export const titleTokens = (title) =>
	new Set(
		title
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[£$€](\d+)\.(\d+)/g, '$1$2') // "£21.50" -> "2150"
			.replace(/['’]/g, '')
			.split(/[^a-z0-9]+/)
			.filter((w) => w && !STOPWORDS.has(w))
			.map(stem),
	);

/** True when two headlines are very likely the same story. */
export function sameStory(a, b) {
	if (a.date && b.date && Math.abs(new Date(a.date) - new Date(b.date)) > 7 * 864e5) return false;
	const ta = titleTokens(a.title);
	const tb = titleTokens(b.title);
	if (!ta.size || !tb.size) return false;
	let shared = 0;
	for (const t of ta) if (tb.has(t)) shared++;
	const jaccard = shared / (ta.size + tb.size - shared);
	const containment = shared / Math.min(ta.size, tb.size);
	return jaccard >= 0.5 || (shared >= 4 && containment >= 0.5);
}

// Links that differ only by tracking or AMP are the same article.
export function canonicalUrl(link) {
	try {
		const u = new URL(link);
		u.hash = '';
		for (const k of [...u.searchParams.keys()]) {
			if (/^(utm_|fbclid|gclid|ocid|cvid|ei|mc_|cmpid|ito|src|ref)/i.test(k)) u.searchParams.delete(k);
		}
		u.hostname = u.hostname.replace(/^(www|m|amp)\./, '');
		u.pathname = u.pathname.replace(/\/amp\/?$/, '').replace(/\/+$/, '');
		return `${u.hostname}${u.pathname}${u.search}`.toLowerCase();
	} catch {
		return link;
	}
}
const UA = 'Mozilla/5.0 (compatible; HotDogNewsBot/1.0; +https://richardgill.net/dailywiener)';

const decodeEntities = (s) =>
	s
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
		.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&quot;/g, '"')
		.replace(/&apos;|&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.trim();

const tag = (xml, name) => {
	const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
	return m ? decodeEntities(m[1]) : '';
};

const isHttp = (u) => /^https?:\/\//i.test(u);

// Bing wraps links in a click-tracking redirect; link straight to the article instead.
function unwrapLink(link) {
	try {
		const u = new URL(link);
		if (u.hostname.endsWith('bing.com') && u.searchParams.get('url')) return u.searchParams.get('url');
	} catch {
		/* not a URL */
	}
	return link;
}

// Bing thumbnails: force https and ask for a 16:9 crop at a sensible size.
export function sizeBingImage(src, w = 480, h = 270) {
	if (!src) return '';
	try {
		const u = new URL(src.replace(/^http:/, 'https:'));
		if (u.hostname.endsWith('bing.com')) {
			u.searchParams.set('w', String(w));
			u.searchParams.set('h', String(h));
			u.searchParams.set('c', '7'); // smart crop
		}
		return u.toString();
	} catch {
		return '';
	}
}

const hostname = (url) => {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return '';
	}
};

/** Parses a Bing or Google News RSS document into article objects. */
export function parseFeed(xml) {
	const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
	return items
		.map((item) => {
			const source = tag(item, 'News:Source') || tag(item, 'source');
			let title = tag(item, 'title');
			// Google News titles look like "Headline - Source"; drop the duplicated source.
			if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
			const link = unwrapLink(tag(item, 'link'));
			const date = new Date(tag(item, 'pubDate'));
			const rawDesc = tag(item, 'description');
			// Google's description is just the headline as HTML; only keep real summaries.
			const summary = /<a\s/i.test(rawDesc) ? '' : rawDesc.replace(/<[^>]+>/g, '').trim();
			return {
				title,
				link,
				source: source || hostname(link),
				sourceUrl: (item.match(/<source[^>]*url="([^"]+)"/i) || [])[1] || '',
				summary,
				image: sizeBingImage(tag(item, 'News:Image')),
				date: isNaN(date) ? null : date.toISOString(),
			};
		})
		.filter((a) => a.title && isHttp(a.link));
}

// Which copy of a story to show: one with a picture and summary, linking to the publisher.
const isMsnChannel = (a) => / on MSN$/i.test(a.source || '');
const quality = (a) =>
	(a.image ? 3 : 0) +
	(a.summary ? 2 : 0) +
	(hostname(a.link) === 'news.google.com' ? 0 : 2) +
	(isUK(a) ? 1 : 0) -
	(isMsnChannel(a) ? 1 : 0); // prefer the publisher's own copy

/**
 * Groups copies of the same story (same link, or a near-identical headline), keeps the best copy,
 * and sorts newest first. Each story gets `coverage` (how many outlets ran it) and `alsoIn`.
 */
export function mergeArticles(lists, limit = Infinity) {
	const clusters = [];
	const byUrl = new Map();
	for (const a of lists.flat()) {
		const url = canonicalUrl(a.link);
		let c = byUrl.get(url) || clusters.find((c) => c.items.some((b) => sameStory(a, b)));
		if (!c) clusters.push((c = { items: [] }));
		c.items.push(a);
		byUrl.set(url, c);
	}
	return clusters
		.map(({ items }) => {
			const best = items.reduce((x, y) => (quality(y) > quality(x) ? y : x));
			const sources = [...new Set(items.map((i) => i.source).filter(Boolean))];
			// The earliest report dates the story; summary/picture can come from any copy.
			const dates = items.map((i) => i.date).filter(Boolean).sort();
			return {
				...best,
				date: best.date || dates[0] || null,
				summary: best.summary || items.find((i) => i.summary)?.summary || '',
				image: best.image || items.find((i) => i.image)?.image || '',
				coverage: sources.length || 1,
				alsoIn: sources.filter((src) => src !== best.source).slice(0, 3),
			};
		})
		.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
		.slice(0, limit);
}

/** Every distinct, relevant story with its relevance score, newest first. */
export function buildPool(lists) {
	return mergeArticles(lists)
		.map((a) => ({ ...a, relevance: relevanceScore(a) }))
		.filter((a) => a.relevance >= RELEVANCE_THRESHOLD);
}

// ---------- featured stories ----------
const FEATURED = 3;
const ageDays = (a, now) => (a.date ? (now - new Date(a.date)) / 864e5 : Infinity);
/** How front-page-worthy a story is: relevant, widely covered, recent, with a picture. */
export function featureScore(a, now = Date.now()) {
	const age = ageDays(a, now);
	return (
		a.relevance +
		2 * Math.min(3, (a.coverage || 1) - 1) +
		(age <= 2 ? 3 : age <= 4 ? 2 : age <= 7 ? 1 : 0) +
		(a.image ? 3 : 0) +
		(a.summary ? 1 : 0) -
		(isMsnChannel(a) ? 4 : 0) // "… on MSN" is mostly short videos from small channels
	);
}
function pickFeatured(pool, now) {
	// Prefer this week's news; fall back to the last month on quiet weeks.
	for (const days of [7, 30]) {
		const recent = pool.filter((a) => ageDays(a, now) <= days);
		if (recent.length >= FEATURED) {
			return recent.sort((a, b) => featureScore(b, now) - featureScore(a, now)).slice(0, FEATURED);
		}
	}
	return [...pool].sort((a, b) => featureScore(b, now) - featureScore(a, now)).slice(0, FEATURED);
}

/** Splits the stories into { featured, uk, world }; featured stories aren't repeated below. */
export function pickSections(pool, now = Date.now()) {
	const featured = pickFeatured(pool, now);
	const rest = pool.filter((a) => !featured.includes(a));
	const ukCutoff = new Date(now - UK_MAX_AGE_DAYS * 864e5).toISOString();
	const uk = rest.filter((a) => isUK(a) && (!a.date || a.date >= ukCutoff)).slice(0, MAX_UK);
	const world = rest.filter((a) => !uk.includes(a)).slice(0, MAX_WORLD);
	return { featured, uk, world };
}

export const splitSections = (lists, now = Date.now()) => pickSections(buildPool(lists), now);

async function fetchText(url, ms = 15000) {
	const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res.text();
}

// Reads the publisher's og:image / twitter:image from the article page.
async function findPageImage(url) {
	try {
		const html = (await fetchText(url, 6000)).slice(0, 300_000);
		const meta = (prop) =>
			html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i'))?.[1] ||
			html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i'))?.[1];
		const src = meta('og:image') || meta('og:image:url') || meta('twitter:image');
		if (!src) return '';
		const abs = new URL(decodeEntities(src), url).toString();
		return abs.startsWith('https://') ? abs : ''; // avoid mixed-content images
	} catch {
		return '';
	}
}

// Runs fn over items with limited concurrency.
async function mapLimit(items, limit, fn) {
	const out = new Array(items.length);
	let i = 0;
	const worker = async () => {
		while (i < items.length) {
			const idx = i++;
			out[idx] = await fn(items[idx]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return out;
}

const warn = (msg, e) => console.warn(`[daily-wiener] ${msg}: ${e?.cause?.code || e?.message || e}`);

// Returns { featured, uk, world }. Never throws: a news outage must not break the site build.
export async function getHotdogNews() {
	// Offline/dev: DAILY_WIENER_FIXTURES=path/a.xml,path/b.xml uses saved RSS files instead of the network.
	const fixtures = process.env.DAILY_WIENER_FIXTURES;
	if (fixtures) {
		const { readFileSync } = await import('node:fs');
		return splitSections(fixtures.split(',').map((f) => parseFeed(readFileSync(f.trim(), 'utf8'))));
	}

	const load = (url, label) =>
		fetchText(url)
			.then(parseFeed)
			.catch((e) => (warn(`${label} failed`, e), []));

	const lists = await Promise.all([
		...BING_QUERIES.map((q) => load(bingUrl(q), `Bing "${q}"`)),
		load(GOOGLE_URL, 'Google News'), // last, so Bing's copy of a story (with image) wins
	]);
	const pool = buildPool(lists);
	const now = Date.now();

	// Fill in missing pictures from the article pages themselves (Google links can't be followed),
	// for every story that might be shown, including front-page candidates, then pick again:
	// a story with a picture makes a better front page.
	const first = pickSections(pool, now);
	const candidates = [...pool].sort((a, b) => featureScore(b, now) - featureScore(a, now)).slice(0, 10);
	const shown = new Set([...first.featured, ...first.uk, ...first.world, ...candidates]);
	const missing = [...shown].filter((a) => !a.image && hostname(a.link) !== 'news.google.com');
	await mapLimit(missing, 6, async (a) => {
		a.image = await findPageImage(a.link);
	});
	const { featured, uk, world } = pickSections(pool, now);
	// The front page shows pictures bigger; ask Bing for a sharper copy.
	for (const a of featured) a.imageLarge = sizeBingImage(a.image, 960, 540) || a.image;

	const tally = (l) => `${l.length} (${l.filter((a) => a.image).length} with images)`;
	console.log(`[daily-wiener] featured: ${tally(featured)}, UK: ${tally(uk)}, world: ${tally(world)}`);
	if (!featured.length && !uk.length && !world.length) warn("Couldn't fetch hot dog news", 'no articles from any source');
	return { featured, uk, world };
}
