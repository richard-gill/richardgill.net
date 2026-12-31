// Generates the 640px-wide gallery images in public/images/thumbs/md from the
// full-size photos. The admin page makes these itself on upload; run this after
// adding photos by hand:  node scripts/make-md-thumbs.mjs
import { mkdir, readdir } from 'node:fs/promises';
import sharp from 'sharp';

const SRC = 'public/images';
const OUT = `${SRC}/thumbs/md`;

await mkdir(OUT, { recursive: true });
const files = (await readdir(`${SRC}/thumbs`)).filter((f) => /\.(webp|jpe?g)$/i.test(f));
for (const file of files) {
	await sharp(`${SRC}/${file}`)
		.rotate()
		.resize({ width: 640, withoutEnlargement: true })
		.toFormat(/\.webp$/i.test(file) ? 'webp' : 'jpeg', { quality: 75 })
		.toFile(`${OUT}/${file}`);
}
console.log(`Wrote ${files.length} images to ${OUT}`);
