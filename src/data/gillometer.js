// 🌭 The Gill-O-Meter: every hot dog scored out of 10 in five categories.
// In hotdogImages.js an entry gets a line like:
//   scores: { sausage: 9, bun: 7, toppings: 8, value: 9, experience: 9 },
// Leave a category out if you can't judge it; the overall is the average of the rest.
// Used by the site pages and the /admin scoring form.

export const CATEGORIES = [
	{ key: 'sausage', label: 'Sausage quality', board: 'Best sausage', emoji: '🌭' },
	{ key: 'bun', label: 'Bun quality', board: 'Best bun', emoji: '🥖' },
	{ key: 'toppings', label: 'Toppings', board: 'Best toppings', emoji: '🧅' },
	{ key: 'value', label: 'Value for money', board: 'Best value', emoji: '💷' },
	{ key: 'experience', label: 'Location and experience', board: 'Best experience', emoji: '📍' },
];

const valid = (n) => Number.isFinite(n) && n >= 1 && n <= 10;

/** The categories that have a score, as numbers 1–10. */
export function cleanScores(scores) {
	const out = {};
	for (const { key } of CATEGORIES) {
		const n = Math.round(Number(scores?.[key]));
		if (valid(n)) out[key] = n;
	}
	return out;
}

/** Overall Wiener Score (one decimal), or null if nothing is scored. */
export function overallScore(scores) {
	const vals = Object.values(cleanScores(scores));
	if (!vals.length) return null;
	return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

/** The verdict that goes with an overall score. */
export function verdict(score) {
	if (score == null) return '';
	if (score >= 9) return 'Legendary Wiener 👑';
	if (score >= 8) return 'Top Dog!';
	if (score >= 7) return 'Good Boy';
	if (score >= 6) return 'Solid Sausage';
	if (score >= 5) return 'Middle of the Bun';
	if (score >= 4) return 'Ruff Day';
	return 'In the Doghouse';
}

/**
 * A hot dog's score out of 10 for sorting and filtering: the Gill-O-Meter overall if it has
 * one, otherwise its old star rating × 2 (4★ = 8), otherwise null.
 */
export function score10(dog) {
	const overall = overallScore(dog.scores);
	if (overall != null) return overall;
	const stars = Math.round(Number(dog.rating) || 0);
	return stars >= 1 && stars <= 5 ? stars * 2 : null;
}

export const formatScore = (n) => (n == null ? '' : Number.isInteger(n) ? `${n}` : n.toFixed(1));
