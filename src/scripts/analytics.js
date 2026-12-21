// Send a GA4 event from page scripts. Does nothing until GA is set up
// (see src/components/Analytics.astro), so it's always safe to call.
export function trackEvent(name, params = {}) {
	try {
		window.trackEvent?.(name, params);
	} catch {
		/* analytics must never break the page */
	}
}
