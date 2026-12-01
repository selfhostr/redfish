/**
 * Sous-domaine de leurre par campagne.
 *
 * Le domaine de tracking d'une campagne (`trackingDomain`, p. ex.
 * `verifie-mail.ch`) est le domaine réellement possédé et pointé en DNS. Une
 * campagne peut en plus choisir un **sous-domaine** de leurre (p. ex.
 * `office365`) : l'hôte effectif des liens devient alors
 * `office365.verifie-mail.ch`. Le but est purement psychologique — la cible lit
 * une marque familière en tête d'URL alors que seul le domaine de base compte.
 *
 * Côté infrastructure, cela suppose un DNS joker (`*.verifie-mail.ch`) et un
 * certificat TLS joker : aucun réglage par campagne n'est alors nécessaire.
 * L'isolation des hôtes (voir `server/hosts.ts`) accepte pour cette raison tout
 * sous-domaine de `TRACKING_HOST`.
 *
 * Ce module est volontairement sans dépendance serveur : l'UI l'utilise pour
 * l'aperçu en direct de l'hôte effectif, le serveur pour construire les liens.
 */

/** Normalise un sous-domaine saisi : sans espaces, en minuscules, sans points de bord. */
export function normalizeSubdomain(v: string | null | undefined): string {
	return (v ?? '')
		.trim()
		.toLowerCase()
		.replace(/^\.+|\.+$/g, '');
}

/** Un label DNS : 1 à 63 caractères, lettres/chiffres/tirets, sans tiret en bordure. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Sous-domaine valide : vide (aucun leurre) ou une suite de labels DNS séparés
 * par des points (p. ex. `office365`, `login.office365`), 255 caractères au plus.
 * La saisie est d'abord normalisée.
 */
export function isValidSubdomain(v: string | null | undefined): boolean {
	const s = normalizeSubdomain(v);
	if (s === '') return true;
	if (s.length > 255) return false;
	return s.split('.').every((label) => LABEL.test(label));
}

/**
 * Hôte effectif des liens de tracking : le domaine de base préfixé du
 * sous-domaine de leurre s'il y en a un. Un éventuel schéma (`https://`) du
 * domaine de base est préservé, le sous-domaine s'insérant juste après.
 * Renvoie le domaine de base inchangé si le sous-domaine est vide.
 */
export function trackingLinkBase(
	trackingDomain: string,
	subdomain: string | null | undefined
): string {
	const sub = normalizeSubdomain(subdomain);
	const base = (trackingDomain ?? '').trim();
	if (!sub) return base;
	const m = /^(https?:\/\/)?(.*)$/i.exec(base);
	const scheme = m?.[1] ?? '';
	const rest = m?.[2] ?? base;
	return `${scheme}${sub}.${rest}`;
}
