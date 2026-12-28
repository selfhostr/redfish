import { randomBytes } from 'node:crypto';
import { parse, serialize, type DefaultTreeAdapterTypes as T } from 'parse5';

/**
 * Garantie « zéro capture » appliquée AU RENDU, quelle que soit l'origine du gabarit.
 *
 * La validation à l'import lit le texte du gabarit : une variable inconnue au milieu
 * d'une balise ou un guillemet mal placé suffisent à la tromper. Ici on travaille sur
 * l'arbre HTML final, tel que le navigateur le verra : aucun script du gabarit ne
 * survit, aucun champ n'est nommé, et un formulaire ne poste que vers notre route,
 * qui ne lit pas le corps.
 */

/**
 * Marque du seul script autorisé sur les pages publiques. Aléatoire par processus : un
 * gabarit ne peut pas la deviner pour obtenir un nonce (cf. `hooks.server.ts`).
 */
export const BEACON_MARK = randomBytes(16).toString('hex');
export const BEACON_TAG = `<script data-rf-beacon="${BEACON_MARK}">`;

/** `noscript` et `template` : leur contenu échappe au parcours de l'arbre. */
const REMOVED = new Set([
	'script',
	'iframe',
	'frame',
	'object',
	'embed',
	'applet',
	'base',
	'noscript',
	'template'
]);
const REMOVED_ATTRS = new Set([
	'formaction',
	'formmethod',
	'formenctype',
	'formtarget',
	'form',
	'ping',
	'srcdoc'
]);
/** Éléments où `name` ne nomme pas une valeur envoyée. */
const NAME_ALLOWED = new Set(['meta', 'a', 'map']);

export type HardenOptions = {
	/** Cible des formulaires ; absente, un formulaire n'envoie rien. */
	submitUrl?: string;
	/** Balise d'affichage à ajouter en fin de page (POST sans corps). */
	beaconUrl?: string;
};

function isElement(node: T.Node): node is T.Element {
	return 'tagName' in node;
}

function clean(parent: T.ParentNode, opts: HardenOptions): void {
	parent.childNodes = parent.childNodes.filter((node) => {
		if (!isElement(node)) return true;
		const tag = node.tagName.toLowerCase();
		if (REMOVED.has(tag)) return false;
		if (tag === 'meta' && node.attrs.some((a) => a.name.toLowerCase() === 'http-equiv'))
			return false;
		node.attrs = node.attrs.filter((a) => {
			const name = a.name.toLowerCase();
			if (name.startsWith('on') || REMOVED_ATTRS.has(name)) return false;
			return name !== 'name' || NAME_ALLOWED.has(tag);
		});
		if (tag === 'form') {
			const forced = ['action', 'method', 'enctype', 'target'];
			node.attrs = node.attrs.filter((a) => !forced.includes(a.name.toLowerCase()));
			if (opts.submitUrl)
				node.attrs.push(
					{ name: 'action', value: opts.submitUrl },
					{ name: 'method', value: 'post' }
				);
			// `dialog` hors d'une boîte de dialogue : l'envoi ne fait rien.
			else node.attrs.push({ name: 'method', value: 'dialog' });
		}
		clean(node, opts);
		return true;
	});
}

/** Rend inoffensif un document HTML de gabarit déjà interpolé. */
export function hardenHtml(html: string, opts: HardenOptions = {}): string {
	const doc = parse(html);
	clean(doc, opts);
	const out = serialize(doc);
	if (!opts.beaconUrl) return out;
	const url = JSON.stringify(opts.beaconUrl).replace(/</g, '\\u003c');
	const beacon = `${BEACON_TAG}try{navigator.sendBeacon(${url})}catch(e){}</script>`;
	const end = out.lastIndexOf('</body>');
	return end === -1 ? out + beacon : out.slice(0, end) + beacon + out.slice(end);
}
