// Supabase connection shared by Hot or Not Dog and The People's Hot Dogs (REST API, no SDK).
//
// From Supabase → Project Settings → API.
// The publishable (anon) key is designed to be public: the database rules in
// supabase/*.sql decide what it may do.
export const SUPABASE_URL = 'https://nyhqutvpgrtssvnuvhgf.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_X2rODkYRNVHCJ97op4oVUw_5_waU_ZY';

/**
 * Request headers. Pass a signed-in user's access token to act as them (moderators);
 * without one, requests use the public key's permissions.
 */
export function supabaseHeaders(accessToken, extra = {}) {
	return {
		apikey: SUPABASE_ANON_KEY,
		// Legacy "eyJ…" anon keys are JWTs and also go in Authorization;
		// newer "sb_publishable_…" keys must only be sent as `apikey`.
		...(accessToken
			? { Authorization: `Bearer ${accessToken}` }
			: SUPABASE_ANON_KEY.startsWith('eyJ') && { Authorization: `Bearer ${SUPABASE_ANON_KEY}` }),
		...extra,
	};
}
