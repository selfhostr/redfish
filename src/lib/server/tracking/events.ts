import { and, eq, gte, isNull, ne, or } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { campaignRecipients, campaigns, events, targets } from '$lib/server/db/schema';
import { qualifyScanner } from './scanner';

/** Types d'événements enregistrables depuis les endpoints publics `/t`. */
export type RecordableEventType =
	| 'opened'
	| 'attachment_opened'
	| 'clicked'
	| 'page_interaction'
	| 'form_submitted'
	| 'awareness_viewed'
	| 'reported';

/**
 * Un clic ET un signalement du même destinataire à moins de 3 s d'écart : personne ne
 * lit la page puis revient au message aussi vite. C'est une passerelle qui suit tous
 * les liens de l'e-mail, souvent avec le user-agent d'un navigateur ordinaire.
 */
export const LINK_SWEEP_MS = 3_000;

/** Options d'enregistrement : user-agent (en-tête) et horloge injectable (tests). */
export type RecordEventOptions = { ua?: string | null; now?: Date };

/**
 * Enregistre qu'un événement de tracking a eu lieu pour le destinataire désigné
 * par `token`. Résout le destinataire par son jeton opaque ; si le jeton est
 * inconnu, n'insère RIEN et renvoie `false`. Sinon insère un `Event` du type
 * demandé, qualifié (`uaCategory` grossier + `isAutomated`) via
 * {@link qualifyScanner} à partir du user-agent et du délai depuis l'envoi.
 *
 * GARANTIE « ZÉRO CAPTURE » : cette fonction ne lit ni ne stocke JAMAIS le corps
 * d'une requête ni la moindre valeur saisie par la cible. Elle ne reçoit que le
 * jeton, le type et, au plus, l'en-tête user-agent — réduit à une catégorie.
 */
export async function recordEvent(
	token: string,
	type: RecordableEventType,
	opts: RecordEventOptions = {}
): Promise<boolean> {
	const recipient = db
		.select()
		.from(campaignRecipients)
		.where(eq(campaignRecipients.token, token))
		.get();
	if (!recipient) return false;

	// Campagne clôturée : ses statistiques sont figées (elles alimentent tendances
	// et rapports). Le jeton reste valide (la page de sensibilisation s'affiche),
	// mais plus aucun événement n'est enregistré.
	const campaign = db
		.select({ status: campaigns.status })
		.from(campaigns)
		.where(eq(campaigns.id, recipient.campaignId))
		.get();
	if (campaign?.status === 'completed') return true;

	const now = opts.now ?? new Date();

	// Délai depuis l'envoi : d'abord l'horodatage de l'événement SENT, sinon
	// `sentAt` du destinataire quand il est disponible.
	const sentEvent = db
		.select()
		.from(events)
		.where(and(eq(events.campaignRecipientId, recipient.id), eq(events.type, 'sent')))
		.get();
	const sentAt = sentEvent?.createdAt ?? recipient.sentAt ?? null;
	const msSinceSent = sentAt ? now.getTime() - sentAt.getTime() : null;

	const verdict = qualifyScanner(opts.ua ?? null, msSinceSent);
	const uaCategory = verdict.uaCategory;
	let isAutomated = verdict.isAutomated;

	// Suite d'un balayage de liens : les événements de la fausse page
	// (interaction, soumission, sensibilisation) qui suivent de peu un clic
	// AUTOMATISÉ viennent de la même rafale (la page exécute son JavaScript juste
	// après que la passerelle a suivi le lien), pas d'un humain. On ne requalifie
	// que ces événements aval, et seulement sur la base d'un clic automatisé, pour
	// ne pas confondre avec un vrai signalement qui suit celui d'un robot.
	const PAGE_EVENTS = ['page_interaction', 'form_submitted', 'awareness_viewed'];
	if (!isAutomated && PAGE_EVENTS.includes(type)) {
		const recentAutoClick = db
			.select({ id: events.id })
			.from(events)
			.where(
				and(
					eq(events.campaignRecipientId, recipient.id),
					eq(events.type, 'clicked'),
					eq(events.isAutomated, true),
					gte(events.createdAt, new Date(now.getTime() - LINK_SWEEP_MS))
				)
			)
			.get();
		if (recentAutoClick) isAutomated = true;
	}

	// Plafond anti-croissance : au plus UNE ligne par (destinataire, type,
	// isAutomated). Les entonnoirs comptent des destinataires distincts, donc la
	// première occurrence (humaine et automatisée séparément) suffit ; les
	// répétitions (jeton divulgué, rechargements) n'insèrent rien. Vaut aussi
	// pour `reported` : un signalement automate ne masque pas un vrai signalement.
	const duplicate = db
		.select({ id: events.id })
		.from(events)
		.where(
			and(
				eq(events.campaignRecipientId, recipient.id),
				eq(events.type, type),
				eq(events.isAutomated, isAutomated)
			)
		)
		.get();
	if (duplicate) return true;

	db.insert(events)
		.values({ campaignRecipientId: recipient.id, type, uaCategory, isAutomated, createdAt: now })
		.run();

	if (!isAutomated && (type === 'clicked' || type === 'reported'))
		flagLinkSweep(recipient.id, type === 'clicked' ? 'reported' : 'clicked', now);

	return true;
}

/** Requalifie en « automatisé » les événements d'un balayage de liens (cf. LINK_SWEEP_MS). */
function flagLinkSweep(recipientId: string, other: 'clicked' | 'reported', now: Date): void {
	const since = new Date(now.getTime() - LINK_SWEEP_MS);
	const recent = and(
		eq(events.campaignRecipientId, recipientId),
		eq(events.isAutomated, false),
		ne(events.type, 'sent'),
		or(isNull(events.uaCategory), ne(events.uaCategory, 'operator')),
		gte(events.createdAt, since)
	);
	const hit = db
		.select({ id: events.id })
		.from(events)
		.where(and(recent, eq(events.type, other)))
		.get();
	if (hit) db.update(events).set({ isAutomated: true }).where(recent).run();
}

/**
 * Saisie manuelle par l'opérateur : enregistre `reported` pour les destinataires
 * de la campagne dont l'adresse figure dans `emails` (comparaison insensible à la
 * casse). Idempotent (pas de doublon si déjà signalé par un humain). Renvoie les
 * adresses reconnues et celles qui ne correspondent à aucun destinataire.
 */
export function recordManualReports(
	campaignId: string,
	emails: string[]
): { matched: string[]; unmatched: string[] } {
	// Seuls les destinataires réellement envoyés : on ne peut pas signaler un
	// message qu'on n'a pas reçu, et le compter fausserait le taux de signalement.
	const rows = db
		.select({ id: campaignRecipients.id, email: targets.email })
		.from(campaignRecipients)
		.innerJoin(targets, eq(campaignRecipients.targetId, targets.id))
		.where(
			and(eq(campaignRecipients.campaignId, campaignId), eq(campaignRecipients.sendStatus, 'sent'))
		)
		.all();
	const byEmail = new Map(rows.map((r) => [r.email.trim().toLowerCase(), r.id]));
	const matched: string[] = [];
	const unmatched: string[] = [];
	const seen = new Set<string>();
	for (const raw of emails) {
		const email = raw.trim().toLowerCase();
		if (!email || seen.has(email)) continue;
		seen.add(email);
		const rid = byEmail.get(email);
		if (!rid) {
			unmatched.push(email);
			continue;
		}
		matched.push(email);
		const already = db
			.select({ id: events.id })
			.from(events)
			.where(
				and(
					eq(events.campaignRecipientId, rid),
					eq(events.type, 'reported'),
					eq(events.isAutomated, false)
				)
			)
			.get();
		if (!already)
			db.insert(events)
				.values({
					campaignRecipientId: rid,
					type: 'reported',
					uaCategory: 'operator',
					isAutomated: false,
					createdAt: new Date()
				})
				.run();
	}
	return { matched, unmatched };
}
