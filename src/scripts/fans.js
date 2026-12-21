// The People's Hot Dogs: fan photo submissions stored in Supabase (see supabase/fan-submissions.sql).
// Visitors can add a submission and read approved ones; signed-in moderators can review them.
import { SUPABASE_URL, supabaseHeaders } from './supabase.js';

const BUCKET = 'fan-photos';
const TABLE = `${SUPABASE_URL}/rest/v1/fan_submissions`;
const PUBLIC_COLS = 'id,created_at,name,place,country,caption,lat,lng,photo_path,width,height';

export const photoUrl = (path) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;

async function check(res, what) {
	if (res.ok) return res;
	let detail = '';
	try {
		const body = await res.json();
		detail = body.message || body.error_description || body.error || body.msg || '';
	} catch {
		/* no JSON body */
	}
	throw new Error(`${what} failed (${res.status}${detail ? `: ${detail}` : ''})`);
}

/** Approved submissions, newest first. */
export async function fetchApproved() {
	const res = await fetch(`${TABLE}?select=${PUBLIC_COLS}&order=created_at.desc&limit=500`, { headers: supabaseHeaders() });
	await check(res, 'Loading fan photos');
	return res.json();
}

// ---------- submitting ----------

/**
 * Shrinks a photo to at most `maxLong` px and re-encodes it as JPEG. Re-encoding through a
 * canvas also drops the file's hidden metadata (including any GPS location).
 */
export async function preparePhoto(file, maxLong = 1600) {
	const url = URL.createObjectURL(file);
	try {
		const img = new Image();
		img.decoding = 'async';
		img.src = url;
		await img.decode();
		const scale = Math.min(1, maxLong / Math.max(img.naturalWidth, img.naturalHeight));
		const w = Math.round(img.naturalWidth * scale);
		const h = Math.round(img.naturalHeight * scale);
		const canvas = document.createElement('canvas');
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext('2d');
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, w, h);
		const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
		if (!blob) throw new Error("Couldn't read that photo. Try a JPEG or PNG.");
		return { blob, width: w, height: h };
	} finally {
		URL.revokeObjectURL(url);
	}
}

// About 1km: enough for the map, without pinpointing anyone's home.
const roundCoord = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
const clean = (s, max) => {
	const t = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
	return t || null;
};

/** Uploads the photo, then saves the submission as pending. */
export async function submitFanPhoto({ photo, name, place, country, caption, lat, lng }) {
	const path = `u/${crypto.randomUUID()}.jpg`;
	const upload = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
		method: 'POST',
		headers: supabaseHeaders(null, { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }),
		body: photo.blob,
	});
	await check(upload, 'Uploading the photo');

	const res = await fetch(TABLE, {
		method: 'POST',
		headers: supabaseHeaders(null, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
		body: JSON.stringify({
			name: clean(name, 40),
			place: clean(place, 80),
			country: clean(country, 60),
			caption: clean(caption, 280),
			lat: roundCoord(lat),
			lng: lat == null ? null : roundCoord(lng),
			photo_path: path,
			width: photo.width,
			height: photo.height,
			consent: true,
		}),
	});
	await check(res, 'Saving your submission');
}

// ---------- moderating ----------

const SESSION_KEY = 'fanModeratorSession';

function saveSession(data) {
	const session = {
		access_token: data.access_token,
		refresh_token: data.refresh_token,
		expires_at: Date.now() + (data.expires_in || 3600) * 1000,
		email: data.user?.email || '',
	};
	try {
		localStorage.setItem(SESSION_KEY, JSON.stringify(session));
	} catch {
		/* storage unavailable: session lasts until the page closes */
	}
	return session;
}

export function storedSession() {
	try {
		return JSON.parse(localStorage.getItem(SESSION_KEY)) || null;
	} catch {
		return null;
	}
}

export function signOut() {
	try {
		localStorage.removeItem(SESSION_KEY);
	} catch {
		/* nothing to clear */
	}
}

export async function signIn(email, password) {
	const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
		method: 'POST',
		headers: supabaseHeaders(null, { 'Content-Type': 'application/json' }),
		body: JSON.stringify({ email, password }),
	});
	await check(res, 'Signing in');
	return saveSession(await res.json());
}

/** A current access token, refreshing the session if it has expired. */
async function token() {
	const s = storedSession();
	if (!s) throw new Error('Not signed in');
	if (s.expires_at - Date.now() > 60_000) return s.access_token;
	const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
		method: 'POST',
		headers: supabaseHeaders(null, { 'Content-Type': 'application/json' }),
		body: JSON.stringify({ refresh_token: s.refresh_token }),
	});
	if (!res.ok) {
		signOut();
		throw new Error('Your moderator session expired. Sign in again.');
	}
	return saveSession(await res.json()).access_token;
}

/** Submissions with the given status ('pending' or 'approved'), as a moderator. */
export async function listSubmissions(status) {
	const order = status === 'pending' ? 'created_at.asc' : 'created_at.desc';
	const res = await fetch(`${TABLE}?select=*&status=eq.${status}&order=${order}&limit=200`, {
		headers: supabaseHeaders(await token()),
	});
	await check(res, 'Loading submissions');
	return res.json();
}

export async function approveSubmission(id) {
	const res = await fetch(`${TABLE}?id=eq.${encodeURIComponent(id)}`, {
		method: 'PATCH',
		headers: supabaseHeaders(await token(), { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
		body: JSON.stringify({ status: 'approved', reviewed_at: new Date().toISOString() }),
	});
	await check(res, 'Approving');
	if (!(await res.json()).length) throw new Error("Approving failed: this account isn't a moderator");
}

/** Rejects (or takes down) a submission: deletes its photo and its row. */
export async function deleteSubmission(row) {
	const auth = await token();
	const del = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${row.photo_path}`, {
		method: 'DELETE',
		headers: supabaseHeaders(auth),
	});
	if (!del.ok && del.status !== 404) await check(del, 'Deleting the photo');
	const res = await fetch(`${TABLE}?id=eq.${encodeURIComponent(row.id)}`, {
		method: 'DELETE',
		headers: supabaseHeaders(auth, { Prefer: 'return=representation' }),
	});
	await check(res, 'Deleting the submission');
	if (!(await res.json()).length) throw new Error("Deleting failed: this account isn't a moderator");
}
