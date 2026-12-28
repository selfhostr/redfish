import { rateLimit } from '$lib/server/ratelimit';

/**
 * Limites anti-flood des endpoints `/t`, par minute. Toute une entreprise sort souvent
 * par UNE adresse IP : la limite par IP doit laisser passer une campagne entière ; celle
 * par lien (IP + jeton) arrête la répétition sur un même destinataire.
 */
export const TRACK_LIMIT = 60;
export const TRACK_IP_LIMIT = 1200;
export const TRACK_WINDOW_MS = 60_000;

/**
 * Garde commune à toutes les routes `/t/*` : compte un appel et renvoie `true` si une
 * limite est dépassée. À appeler AVANT tout accès base. Voir docs/configuration.md pour
 * les limites du limiteur en mémoire.
 */
export function isTrackingLimited(getClientAddress: () => string, token: string): boolean {
	const ip = getClientAddress();
	if (!rateLimit(`t:${ip}`, { limit: TRACK_IP_LIMIT, windowMs: TRACK_WINDOW_MS }).ok) return true;
	return !rateLimit(`t:${ip}:${token}`, { limit: TRACK_LIMIT, windowMs: TRACK_WINDOW_MS }).ok;
}
