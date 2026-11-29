// Generates public/share.jpg (1200x630), the preview image shown when the site is
// shared on WhatsApp, Facebook, X, iMessage, Slack etc.
// Run after changing the logo or wanting different photos:  node scripts/make-share-image.mjs
import sharp from 'sharp';

const W = 1200;
const H = 630;
const PHOTOS = ['lasVegas.webp', 'Berlin.webp', 'tenerife.webp', 'runcornGolfClub.webp'];
const LOGO = 'public/images/hotdoglogo.webp';
const OUT = 'public/share.jpg';

// Right-hand 2x2 photo grid.
const GRID_X = 600;
const GAP = 10;
const cellW = (W - GRID_X - GAP * 3) / 2;
const cellH = (H - GAP * 3) / 2;

const tiles = await Promise.all(
	PHOTOS.map(async (file, i) => ({
		input: await sharp(`public/images/thumbs/${file}`)
			.resize(Math.round(cellW), Math.round(cellH), { fit: 'cover', position: 'attention' })
			.toBuffer(),
		left: Math.round(GRID_X + GAP + (i % 2) * (cellW + GAP)),
		top: Math.round(GAP + Math.floor(i / 2) * (cellH + GAP)),
	})),
);

const logo = await sharp(LOGO).resize({ width: 300 }).toBuffer();
const logoMeta = await sharp(logo).metadata();

const text = Buffer.from(`
<svg width="${GRID_X}" height="${H}" xmlns="http://www.w3.org/2000/svg">
	<style>
		.title { font: 800 54px 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; fill: #ffffff; }
		.sub { font: 400 28px 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; fill: #d1d5db; }
		.url { font: 700 26px 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; fill: #f87171; }
	</style>
	<text x="${GRID_X / 2}" y="420" text-anchor="middle" class="title">Hot Dog World Tour</text>
	<text x="${GRID_X / 2}" y="470" text-anchor="middle" class="sub">Hot dogs from around the world,</text>
	<text x="${GRID_X / 2}" y="506" text-anchor="middle" class="sub">rated, mapped and voted on.</text>
	<text x="${GRID_X / 2}" y="575" text-anchor="middle" class="url">richardgill.net</text>
</svg>`);

await sharp({ create: { width: W, height: H, channels: 3, background: '#1a1a1a' } })
	.composite([
		...tiles,
		{ input: logo, left: Math.round((GRID_X - logoMeta.width) / 2), top: 40 },
		{ input: text, left: 0, top: 0 },
	])
	.jpeg({ quality: 85, mozjpeg: true })
	.toFile(OUT);

console.log(`Wrote ${OUT}`);
