/**
 * Isolation des hôtes : l'app opérateur et le tracking public vivent sur deux
 * noms d'hôte distincts (DASHBOARD_HOST / TRACKING_HOST) afin qu'un lien de
 * sensibilisation ne partage jamais l'origine (cookies, CSP) du tableau
 * de bord. Si l'une des deux variables est absente (développement local), aucune
 * restriction n'est appliquée.
 *
 * Le tracking accepte tout sous-domaine de `TRACKING_HOST` (voir
 * {@link classifyHost}), ce qui permet les sous-domaines de leurre par campagne
 * avec un DNS et un certificat joker.
 */

export type HostConfig = { dashboard?: string; tracking?: string };
export type HostKind = 'dashboard' | 'tracking' | 'unknown' | 'any';

/** Lit la configuration depuis l'environnement ; une valeur vide = non définie. */
export function hostConfigFromEnv(env: NodeJS.ProcessEnv = process.env): HostConfig {
	const clean = (v: string | undefined) => v?.trim().toLowerCase() || undefined;
	return {
		dashboard: clean(env.DASHBOARD_HOST),
		tracking: clean(env.TRACKING_HOST)
	};
}

/** Vrai pour les chemins du tracking public (`/t/...`). */
export function isTrackingPath(pathname: string): boolean {
	return pathname.startsWith('/t/');
}

/**
 * Classe un hôte (avec port éventuel) ; `any` si l'isolation n'est pas configurée.
 *
 * Le tableau de bord exige une correspondance exacte (priorité). Le tracking
 * accepte en plus **tout sous-domaine** de `TRACKING_HOST` : une campagne peut
 * ainsi utiliser un sous-domaine de leurre (p. ex. `office365.verifie-mail.ch`)
 * sans réglage serveur, à condition d'un DNS et d'un certificat joker
 * (`*.verifie-mail.ch`). Le point séparateur empêche qu'un domaine voisin
 * (`xverifie-mail.ch`) ne soit pris pour un sous-domaine.
 */
export function classifyHost(host: string, cfg: HostConfig): HostKind {
	if (!cfg.dashboard || !cfg.tracking) return 'any';
	const h = host.toLowerCase();
	if (h === cfg.dashboard) return 'dashboard';
	if (h === cfg.tracking || h.endsWith(`.${cfg.tracking}`)) return 'tracking';
	return 'unknown';
}

/** Chemins neutres, servis sur les deux hôtes (assets du framework, sonde de santé). */
function isShared(pathname: string): boolean {
	return pathname.startsWith('/_app/') || pathname === '/health' || pathname === '/favicon.ico';
}

/** Cette requête (hôte + chemin) est-elle autorisée ? Sinon l'appelant répond 404. */
export function hostAllows(host: string, pathname: string, cfg: HostConfig): boolean {
	const kind = classifyHost(host, cfg);
	if (kind === 'any') return true;
	// Chemins neutres (sonde de santé, assets du framework, favicon) : servis quel
	// que soit l'hôte, y compris un hôte inconnu — p. ex. le healthcheck du
	// conteneur qui interroge 127.0.0.1. Ils ne révèlent rien de l'isolation.
	if (isShared(pathname)) return true;
	if (kind === 'unknown') return false;
	return kind === 'tracking' ? isTrackingPath(pathname) : !isTrackingPath(pathname);
}
