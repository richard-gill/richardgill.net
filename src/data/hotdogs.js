// Derived data for pages that need URLs: every real hot dog (not the "Where Next?" card)
// with a slug for /hotdogs/<slug>, plus the countries they were eaten in.
// Slugs come from the title, so a new hot dog added in /admin gets a page automatically.
// To pin a URL, add `slug: 'my-url'` to the entry in hotdogImages.js.
import { hotdogImages } from './hotdogImages.js';
import { cleanScores, overallScore, verdict, score10 } from './gillometer.js';

export const slugify = (s) =>
	String(s)
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

// Dates are 'YYYY-MM-DD', 'YYYY-MM' or just 'YYYY'.
const DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const formatDate = (date) => {
	const m = DATE_RE.exec(date || '');
	if (!m) return '';
	const [, y, mo, d] = m;
	if (!mo) return y;
	return `${d ? Number(d) + ' ' : ''}${MONTHS[Number(mo) - 1]} ${y}`;
};
export const isoDate = (date) => (DATE_RE.test(date || '') ? date : undefined);

// "in the United Kingdom", "in Germany".
export const inCountry = (name) => (/^(united |netherlands|czech republic|philippines)/i.test(name) ? `the ${name}` : name);

// Image paths may contain spaces (e.g. "Les Arcs.webp").
export const imagePath = (file, size = '') => encodeURI(`/images/${size ? `${size}/` : ''}${file}`);

const used = new Set();
export const hotdogs = hotdogImages
	.filter((img) => img.file !== 'wherenext.webp' && img.country)
	.map((img) => {
		const base = img.slug || slugify(img.title) || slugify(img.file.replace(/\.\w+$/, ''));
		let slug = base;
		for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
		used.add(slug);
		const scores = cleanScores(img.scores);
		const overall = overallScore(scores);
		return {
			...img,
			scores,
			overall, // Gill-O-Meter score out of 10, or null
			verdict: verdict(overall),
			score10: score10(img), // overall, else old stars × 2, else null (for sorting/filtering)
			slug,
			url: `/hotdogs/${slug}`,
			countrySlug: slugify(img.country),
			countryUrl: `/countries/${slugify(img.country)}`,
		};
	});

export const hotdogBySlug = Object.fromEntries(hotdogs.map((h) => [h.slug, h]));
export const hotdogByFile = Object.fromEntries(hotdogs.map((h) => [h.file, h]));

// Countries, most hot dogs first, then alphabetical.
export const countries = Object.values(
	hotdogs.reduce((acc, h) => {
		(acc[h.countrySlug] ??= { name: h.country, slug: h.countrySlug, url: h.countryUrl, hotdogs: [] }).hotdogs.push(h);
		return acc;
	}, {}),
).sort((a, b) => b.hotdogs.length - a.hotdogs.length || a.name.localeCompare(b.name));

export const SITE_NAME = "Richard Gill's Hot Dog World Tour";
