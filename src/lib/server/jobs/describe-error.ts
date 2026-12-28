/** Motif court d'une erreur d'envoi : une ligne, sans adresse, identifiant ni jeton, tronqué. */
export function describeSendError(err: unknown): string {
	let msg = err instanceof Error ? err.message : String(err);
	msg = msg.split(/\r?\n/)[0];
	msg = msg
		.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1***@')
		// Les serveurs répètent l'adresse refusée : elle survivrait à l'effacement de la personne.
		.replace(/[^\s<>"'(),;:@]+@[^\s<>"'(),;:@]+\.[^\s<>"'(),;:@]+/g, '***')
		.replace(/\b(pass(?:word)?|pwd|secret|token|api[-_ ]?key|auth)(\s*[=:]\s*)\S+/gi, '$1$2***')
		.replace(/\b(Bearer|Basic)\s+\S+/gi, '$1 ***')
		.replace(/\b[A-Za-z0-9+/_-]{32,}={0,2}/g, '***');
	msg = msg.trim() || 'Erreur inconnue';
	return msg.length > 200 ? `${msg.slice(0, 197)}...` : msg;
}
