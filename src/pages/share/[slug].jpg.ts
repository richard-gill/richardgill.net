// A 1200x630 share-preview image for each hot dog (/share/<slug>.jpg), made at build time:
// the photo cropped to fit, with the World Tour logo in the corner.
// No text, so it doesn't depend on fonts being installed on the build machine;
// share previews show the page title next to the image anyway.
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import path from 'node:path';
import { hotdogs, hotdogBySlug } from '../../data/hotdogs.js';

const W = 1200;
const H = 630;
const pub = (...p: string[]) => path.join(process.cwd(), 'public', 'images', ...p);

export function getStaticPaths() {
	return hotdogs.map((h) => ({ params: { slug: h.slug } }));
}

let logo: Promise<Buffer> | undefined;

export const GET: APIRoute = async ({ params }) => {
	const dog = hotdogBySlug[params.slug as string];
	logo ??= sharp(pub('hotdoglogo.webp')).resize({ width: 190 }).png().toBuffer();

	const photo = await sharp(pub(dog.file))
		.rotate()
		.resize(W, H, { fit: 'cover', position: 'attention' })
		.toBuffer();

	const jpg = await sharp(photo)
		.composite([{ input: await logo, left: 24, top: 24 }])
		.jpeg({ quality: 82, mozjpeg: true })
		.toBuffer();

	return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
