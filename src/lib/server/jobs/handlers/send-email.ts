import { and, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	campaignRecipients,
	campaigns,
	events,
	scenarios,
	sendingProfiles,
	targets
} from '$lib/server/db/schema';
import { canSendCampaign } from '$lib/server/authorization';
import { renderEmail } from '$lib/server/scenarios/render';
import type { RenderCtx } from '$lib/server/scenarios/render';
import { renderAttachment } from '$lib/server/scenarios/attachment';
import { QR_CID, QR_CONTENT_TYPE, QR_FILENAME, renderQrPng } from '$lib/server/scenarios/qr';
import {
	enqueue,
	registerFailureHandler,
	registerHandler,
	registerRetryHandler
} from '$lib/server/jobs/queue';
import { tenantTimezone } from '$lib/server/tenant';
import {
	DEFAULT_WORK_END_HOUR,
	DEFAULT_WORK_START_HOUR,
	openSegments
} from '$lib/server/campaigns/stagger';
import { describeSendError } from '$lib/server/jobs/describe-error';
import { buildTransport } from '$lib/server/mail/mailer';

export { describeSendError };

/** Les cinq URLs de tracking de l'opérateur injectées dans l'e-mail/la page. */
export type TrackingUrls = RenderCtx['urls'];

/**
 * Construit les cinq URLs de tracking à partir du domaine de la campagne et du
 * jeton opaque du destinataire. Ce sont NOS endpoints (servis par Task 6) :
 * ouverture `/t/o`, clic `/t/c`, soumission `/t/s`, beacon `/t/b`,
 * sensibilisation `/t/a`. Si `base` n'a pas de schéma, on force `https://`.
 */
export function buildTrackingUrls(base: string, token: string): TrackingUrls {
	const root = (/^https?:\/\//i.test(base) ? base : `https://${base}`).replace(/\/+$/, '');
	return {
		open: `${root}/t/o/${token}`,
		click: `${root}/t/c/${token}`,
		submit: `${root}/t/s/${token}`,
		beacon: `${root}/t/b/${token}`,
		awareness: `${root}/t/a/${token}`,
		report: `${root}/t/r/${token}`,
		attachmentOpen: `${root}/t/ao/${token}`
	};
}

/**
 * Handler du job `send-email`. Charge destinataire → campagne → scénario →
 * profil d'envoi → cible (le profil est résolu via la campagne : son id ne vient
 * jamais de l'utilisateur). Re-vérifie l'autorisation à l'instant d'envoi
 * (défense TOCTOU, report de Plan 1 / Task 3) : si l'envoi n'est plus autorisé,
 * marque le destinataire `skipped` et sort sans rien envoyer. Sinon rend
 * l'e-mail avec les URLs de tracking, l'envoie en SMTP (From : nom affiché =
 * celui du scénario s'il est renseigné, sinon celui du profil ; l'adresse est
 * toujours celle du profil ; + en-têtes personnalisés du profil), marque `sent`
 * et enregistre un événement `sent`. Une erreur SMTP est propagée (→ réessai du job).
 */
export async function sendRecipient(recipientId: string): Promise<void> {
	const recipient = db
		.select()
		.from(campaignRecipients)
		.where(eq(campaignRecipients.id, recipientId))
		.get();
	if (!recipient) throw new Error('Destinataire introuvable');

	// Déjà traité (job repris après expiration du bail) : jamais de second e-mail.
	if (recipient.sendStatus !== 'pending') return;

	// `sentAt` posé alors que le statut est encore « pending » = un envoi était en
	// cours puis le worker a été interrompu (arrêt, panne) entre l'acceptation SMTP
	// et l'écriture. Ne JAMAIS renvoyer : mieux vaut un envoi à vérifier qu'un doublon.
	// Une tentative qui a échoué proprement a remis `sentAt` à NULL (voir plus bas).
	if (recipient.sentAt) return;

	const campaign = db.select().from(campaigns).where(eq(campaigns.id, recipient.campaignId)).get();
	if (!campaign) throw new Error('Campagne introuvable');

	// Campagne en pause : ne rien envoyer et NE PAS toucher au destinataire. Il
	// reste « pending » pour être remis en file à la reprise (cf. resumeCampaign).
	// La pause supprime déjà les jobs en file ; ce garde-fou couvre un job qui
	// tournait déjà à l'instant de la mise en pause.
	if (campaign.status === 'paused') return;

	// Campagne clôturée (arrêtée) avant l'heure planifiée : plus aucun envoi.
	if (campaign.status !== 'sending') {
		db.update(campaignRecipients)
			.set({ sendStatus: 'skipped' })
			.where(
				and(eq(campaignRecipients.id, recipientId), eq(campaignRecipients.sendStatus, 'pending'))
			)
			.run();
		return;
	}

	// Heures ouvrées : même après une panne du worker (jobs en retard qui
	// deviennent tous dus d'un coup) ou une relance, ne jamais envoyer en pleine
	// nuit. Si l'instant courant est hors de la fenêtre ouvrée, replanifier ce seul
	// destinataire au prochain créneau ouvré au lieu d'envoyer tout de suite.
	if (campaign.workingHoursOnly) {
		const wh = {
			startHour: campaign.workStartHour ?? DEFAULT_WORK_START_HOUR,
			endHour: campaign.workEndHour ?? DEFAULT_WORK_END_HOUR
		};
		const nowMs = Date.now();
		const nextOpen = openSegments(nowMs, wh, tenantTimezone(campaign.tenantId)).next().value?.[0];
		if (nextOpen && nextOpen > nowMs) {
			await enqueue('send-email', { recipientId }, new Date(nextOpen));
			return;
		}
	}

	// Défense TOCTOU : l'autorisation a pu expirer entre le lancement et l'envoi.
	const check = await canSendCampaign(campaign.id, new Date());
	if (!check.ok) {
		db.update(campaignRecipients)
			.set({ sendStatus: 'skipped' })
			.where(eq(campaignRecipients.id, recipientId))
			.run();
		return;
	}

	const scenario = db.select().from(scenarios).where(eq(scenarios.id, campaign.scenarioId)).get();
	if (!scenario) throw new Error('Scénario introuvable');

	// Profil résolu via la campagne (son tenant) : l'id n'est pas fourni par l'utilisateur.
	const profile = db
		.select()
		.from(sendingProfiles)
		.where(eq(sendingProfiles.id, campaign.sendingProfileId))
		.get();
	if (!profile) throw new Error("Profil d'envoi introuvable");

	const target = db.select().from(targets).where(eq(targets.id, recipient.targetId)).get();
	if (!target) throw new Error('Cible introuvable');
	// Personne effacée depuis le lancement : plus rien ne doit lui être adressé.
	if (target.anonymizedAt) {
		db.update(campaignRecipients)
			.set({ sendStatus: 'skipped' })
			.where(eq(campaignRecipients.id, recipientId))
			.run();
		return;
	}

	const ctx: RenderCtx = {
		firstName: target.firstName,
		lastName: target.lastName,
		email: target.email,
		awarenessMessage: campaign.awarenessMessage ?? undefined,
		urls: buildTrackingUrls(campaign.trackingDomain, recipient.token)
	};
	const { subject, html } = await renderEmail(scenario, ctx);
	// Pièces jointes (selon le scénario), accumulées dans un seul tableau :
	// - PJ piégée : HTML à beacon d'ouverture ou PDF à lien cliquable (ou aucune) ;
	// - QR code (« quishing ») : image inline PNG (cid) encodant l'URL de clic,
	//   affichée à la place de `{{qrCode}}` dans le corps de l'e-mail.
	const attachments: {
		filename: string;
		content: string | Buffer;
		contentType: string;
		cid?: string;
	}[] = [];
	const attachment = await renderAttachment(scenario, ctx);
	if (attachment) {
		attachments.push({
			filename: attachment.filename,
			content: attachment.content,
			contentType: attachment.contentType
		});
	}
	if (scenario.includeQr) {
		attachments.push({
			filename: QR_FILENAME,
			// Le QR n'encode QUE l'URL de clic de tracking (scanner = cliquer).
			content: await renderQrPng(ctx.urls.click),
			contentType: QR_CONTENT_TYPE,
			cid: QR_CID
		});
	}

	const transport = await buildTransport(profile);
	// headersJson est saisi par l'opérateur et n'est pas validé à la création :
	// un JSON invalide ne doit pas bloquer l'envoi (sinon le destinataire reste
	// « pending » et le job épuise ses réessais). On ignore alors les en-têtes.
	let headers: Record<string, string> | undefined;
	if (profile.headersJson) {
		try {
			headers = JSON.parse(profile.headersJson) as Record<string, string>;
		} catch {
			// Ne jamais journaliser headersJson : il pourrait contenir un secret.
			console.warn(`headersJson invalide pour le profil ${profile.id}, en-têtes ignorés`);
		}
	}
	// Réservation atomique AVANT l'envoi : on pose `sentAt` tant que le statut reste
	// « pending ». SQLite sérialise les écritures, donc un seul worker gagne cette
	// mise à jour ; un autre (bail repris) verra `changes === 0` et n'enverra pas.
	// C'est ce qui empêche le double envoi entre deux workers et après une reprise.
	const claim = db
		.update(campaignRecipients)
		.set({ sentAt: new Date() })
		.where(
			and(
				eq(campaignRecipients.id, recipientId),
				eq(campaignRecipients.sendStatus, 'pending'),
				isNull(campaignRecipients.sentAt)
			)
		)
		.run();
	if (claim.changes === 0) return;

	// Une erreur SMTP remonte ici : le handler la propage → le job sera réessayé.
	// Nom affiché : celui du scénario s'il est renseigné, sinon celui du profil.
	// L'adresse d'expéditeur reste toujours celle du profil (SPF/DKIM/DMARC).
	try {
		await transport.sendMail({
			from: {
				name: scenario.fromName?.trim() || profile.fromName,
				address: profile.fromAddress
			},
			// `address` explicite : jamais le nom, pour qu'une adresse mal formée ne
			// puisse pas introduire un second destinataire. L'import l'a déjà validée.
			to: { name: '', address: target.email },
			subject,
			html,
			headers,
			attachments: attachments.length > 0 ? attachments : undefined
		});
	} catch (err) {
		// Échec propre : on relâche la réservation pour que le réessai renvoie.
		db.update(campaignRecipients)
			.set({ sentAt: null })
			.where(
				and(eq(campaignRecipients.id, recipientId), eq(campaignRecipients.sendStatus, 'pending'))
			)
			.run();
		throw err;
	}

	// `sent` et l'événement « envoyé » dans une seule transaction : les taux du
	// rapport ne peuvent pas diverger si une des deux écritures échoue.
	db.transaction((tx) => {
		tx.update(campaignRecipients)
			.set({ sendStatus: 'sent', sendError: null })
			.where(eq(campaignRecipients.id, recipientId))
			.run();
		tx.insert(events).values({ campaignRecipientId: recipientId, type: 'sent' }).run();
	});
}

/**
 * Enregistre le dernier motif (assaini) d'une tentative échouée qui sera
 * réessayée : le destinataire reste « pending », l'interface peut l'afficher.
 */
export function recordRecipientRetry(recipientId: string, err: unknown): void {
	db.update(campaignRecipients)
		.set({ sendError: describeSendError(err) })
		.where(
			and(eq(campaignRecipients.id, recipientId), eq(campaignRecipients.sendStatus, 'pending'))
		)
		.run();
}

/** Marque le destinataire en échec définitif (sauf s'il est déjà envoyé/ignoré). */
export function markRecipientFailed(recipientId: string, err: unknown): void {
	db.update(campaignRecipients)
		.set({ sendStatus: 'failed', sendError: describeSendError(err) })
		.where(
			and(eq(campaignRecipients.id, recipientId), eq(campaignRecipients.sendStatus, 'pending'))
		)
		.run();
}

// Enregistre le handler au chargement du module : la file ne réclame que les
// types ayant un handler, donc ce module doit être importé par le worker.
registerHandler<{ recipientId: string }>('send-email', (payload) =>
	sendRecipient(payload.recipientId)
);
registerFailureHandler<{ recipientId: string }>('send-email', (payload, err) =>
	markRecipientFailed(payload.recipientId, err)
);
registerRetryHandler<{ recipientId: string }>('send-email', (payload, err) =>
	recordRecipientRetry(payload.recipientId, err)
);
