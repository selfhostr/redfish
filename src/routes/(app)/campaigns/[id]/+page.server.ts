import { error, fail, redirect } from '@sveltejs/kit';
import {
	canSendCampaign,
	createAuthorization,
	listAuthorizations
} from '$lib/server/authorization';
import { audit } from '$lib/server/audit';
import { parseAuthorizationFields } from '$lib/server/authorization-input';
import { parseZonedDateTime } from '$lib/server/datetime';
import {
	deleteCampaign,
	getCampaign,
	parseSendingPace,
	scheduleCampaign,
	sendingProgress,
	updateSendingPace
} from '$lib/server/campaigns';
import { attachDocument, listDocuments, removeDocument } from '$lib/server/authorization-documents';
import { completeCampaign } from '$lib/server/campaigns/completion';
import { LaunchError, launchCampaign } from '$lib/server/campaigns/launch';
import { editPausedCampaign, pauseCampaign, resumeCampaign } from '$lib/server/campaigns/pause';
import {
	listFailedRecipients,
	listRetryingRecipients,
	retryFailedSends
} from '$lib/server/campaigns/retry';
import { MAX_ATTEMPTS } from '$lib/server/jobs/queue';
import { runPreflight } from '$lib/server/campaigns/preflight';
import { recordManualReports } from '$lib/server/tracking/events';
import { campaignFunnel } from '$lib/server/tracking/stats';
import { assertTenantAccess, tenantTimezone } from '$lib/server/tenant';
import { getScenarioById, toSummary } from '$lib/server/scenarios/listing';
import type { Actions, PageServerLoad } from './$types';

const campaignRef = (c: { id: string; tenantId: string }) => ({
	tenantId: c.tenantId,
	targetType: 'campaign',
	targetId: c.id
});

async function loadCampaign(user: NonNullable<App.Locals['user']>, id: string) {
	const campaign = await getCampaign(id);
	if (!campaign) throw error(404, 'Campagne introuvable');
	await assertTenantAccess(user, campaign.tenantId);
	return campaign;
}

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) throw redirect(303, '/login');
	const campaign = await loadCampaign(locals.user, params.id);
	// Après assertTenantAccess (dans loadCampaign) : le scénario est global, lu par id.
	const scenarioRow = getScenarioById(campaign.scenarioId);
	return {
		campaign,
		timezone: tenantTimezone(campaign.tenantId),
		scenario: scenarioRow ? toSummary(scenarioRow) : null,
		authorizations: await listAuthorizations(campaign.id),
		documents: listDocuments(campaign.id),
		canSend: await canSendCampaign(campaign.id),
		preflight: await runPreflight(campaign.id),
		funnel: await campaignFunnel(campaign.id),
		failedRecipients: listFailedRecipients(campaign.id),
		retryingRecipients: listRetryingRecipients(campaign.id),
		maxAttempts: MAX_ATTEMPTS,
		progress:
			campaign.status === 'sending' || campaign.status === 'paused'
				? sendingProgress(campaign.id)
				: null
	};
};

export const actions: Actions = {
	launch: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		if (campaign.status !== 'draft' && campaign.status !== 'scheduled')
			return fail(409, { error: `Campagne déjà lancée (statut : ${campaign.status})` });
		try {
			await launchCampaign(campaign.id);
		} catch (e) {
			if (e instanceof LaunchError) {
				const map = {
					unauthorized: [403, 'Lancement bloqué : aucune autorisation valide pour cette campagne.'],
					empty_list: [422, 'La liste de cibles est vide : ajoutez des cibles avant de lancer.'],
					bad_status: [409, 'Cette campagne a déjà été lancée.'],
					not_found: [404, 'Campagne introuvable.'],
					preflight_failed: [422, e.message],
					window_unauthorized: [422, e.message]
				} as const;
				const [status, message] = map[e.code];
				return fail(status, { error: message });
			}
			throw e;
		}
		audit(locals.user, 'campaign.launch', campaignRef(campaign));
		return { success: true };
	},
	pace: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		const pace = parseSendingPace(await request.formData());
		if ('error' in pace) return fail(400, { error: pace.error });
		if (!updateSendingPace(campaign.id, pace))
			return fail(409, { error: "Le rythme d'envoi ne se modifie plus après le lancement." });
		audit(locals.user, 'campaign.pace', { ...campaignRef(campaign), details: pace });
		return { success: true };
	},
	retryFailed: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		// Réessai possible uniquement pendant l'envoi (jamais après la clôture).
		if (campaign.status !== 'sending')
			return fail(409, { error: "Seule une campagne en cours d'envoi peut réessayer ses envois." });
		const check = await canSendCampaign(campaign.id);
		if (!check.ok) return fail(403, { error: `Envoi bloqué : ${check.reason}` });
		const n = retryFailedSends(campaign.id);
		audit(locals.user, 'campaign.retry_failed', {
			...campaignRef(campaign),
			details: { count: n }
		});
		return { success: true };
	},
	pause: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		if (campaign.status !== 'sending')
			return fail(409, { error: "Seule une campagne en cours d'envoi peut être mise en pause." });
		if (!pauseCampaign(campaign.id))
			return fail(409, { error: "Seule une campagne en cours d'envoi peut être mise en pause." });
		audit(locals.user, 'campaign.pause', campaignRef(campaign));
		return { success: true };
	},
	resume: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		if (campaign.status !== 'paused')
			return fail(409, { error: 'Seule une campagne en pause peut être reprise.' });
		try {
			if (!resumeCampaign(campaign.id))
				return fail(409, { error: 'Seule une campagne en pause peut être reprise.' });
		} catch (e) {
			if (e instanceof LaunchError) return fail(422, { error: e.message });
			throw e;
		}
		audit(locals.user, 'campaign.resume', campaignRef(campaign));
		return { success: true };
	},
	edit: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		if (campaign.status !== 'paused')
			return fail(409, { error: 'La campagne doit être en pause pour être modifiée.' });
		const data = await request.formData();
		const pace = parseSendingPace(data);
		if ('error' in pace) return fail(400, { error: pace.error });
		const res = editPausedCampaign(campaign.id, {
			trackingDomain: String(data.get('trackingDomain') ?? ''),
			awarenessMessage: String(data.get('awarenessMessage') ?? ''),
			pace
		});
		if (!res.ok) return fail(400, { error: res.error });
		// Audit : seulement les NOMS des champs modifiés (aucun contenu / secret).
		audit(locals.user, 'campaign.edit', {
			...campaignRef(campaign),
			details: { fields: res.changed }
		});
		return { success: true };
	},
	authorize: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		const data = await request.formData();
		const str = (k: string) => String(data.get(k) ?? '').trim();
		const auth = parseAuthorizationFields(str, tenantTimezone(campaign.tenantId));
		if ('error' in auth) return fail(400, { error: auth.error });
		try {
			await createAuthorization({
				tenantId: campaign.tenantId,
				campaignId: campaign.id,
				...auth
			});
		} catch (e) {
			return fail(400, { error: e instanceof Error ? e.message : 'Autorisation invalide' });
		}
		audit(locals.user, 'campaign.authorize', {
			...campaignRef(campaign),
			details: { reference: auth.reference }
		});
		return { success: true };
	},
	attachDocument: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		const data = await request.formData();
		const file = data.get('document');
		if (!(file instanceof File)) return fail(400, { error: 'Choisissez un fichier PDF.' });
		let doc;
		try {
			doc = attachDocument(campaign.id, String(data.get('authorizationId') ?? ''), {
				name: file.name,
				bytes: Buffer.from(await file.arrayBuffer())
			});
		} catch (e) {
			return fail(400, { error: e instanceof Error ? e.message : 'Ajout impossible' });
		}
		// L'empreinte au journal prouve quel document était joint, même après suppression.
		audit(locals.user, 'campaign.document', {
			...campaignRef(campaign),
			details: { sha256: doc.sha256 }
		});
		return { success: true };
	},
	removeDocument: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		const documentId = String((await request.formData()).get('documentId') ?? '');
		const sha256 = removeDocument(campaign.id, documentId);
		if (!sha256) return fail(404, { error: 'Document introuvable.' });
		// Retrait délibéré et tracé : l'empreinte reste au journal comme preuve.
		audit(locals.user, 'campaign.document.remove', {
			...campaignRef(campaign),
			details: { sha256 }
		});
		return { success: true };
	},
	schedule: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		const scheduledAt = parseZonedDateTime(
			String((await request.formData()).get('scheduledAt') ?? ''),
			tenantTimezone(campaign.tenantId)
		);
		if (!scheduledAt) return fail(400, { error: 'Date invalide' });
		try {
			await scheduleCampaign(campaign.id, scheduledAt);
		} catch (e) {
			return fail(403, { error: e instanceof Error ? e.message : 'Envoi bloqué' });
		}
		audit(locals.user, 'campaign.schedule', {
			...campaignRef(campaign),
			details: { scheduledAt: scheduledAt.toISOString() }
		});
		return { success: true };
	},
	report: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		// Campagne clôturée : statistiques figées, comme pour le tracking.
		if (campaign.status === 'completed')
			return fail(409, { error: 'Campagne terminée : les signalements ne sont plus enregistrés.' });
		const raw = String((await request.formData()).get('emails') ?? '');
		const emails = raw
			.split(/[\r\n,;]+/)
			.map((e) => e.trim())
			.filter(Boolean);
		if (emails.length === 0) return fail(400, { error: 'Aucune adresse e-mail saisie.' });
		if (emails.length > 5000) return fail(400, { error: 'Trop d’adresses (5000 maximum).' });
		const { matched, unmatched } = recordManualReports(campaign.id, emails);
		audit(locals.user, 'campaign.report', {
			...campaignRef(campaign),
			details: { matched: matched.length, unmatched: unmatched.length }
		});
		return { reported: { matched: matched.length, unmatched } };
	},
	complete: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		if (!completeCampaign(campaign.id))
			return fail(409, { error: `Seule une campagne en cours d'envoi peut être clôturée.` });
		audit(locals.user, 'campaign.complete', { ...campaignRef(campaign), details: { auto: false } });
		return { success: true };
	},
	delete: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		const campaign = await loadCampaign(locals.user, params.id);
		const confirm = String((await request.formData()).get('confirm') ?? '').trim();
		// Vérification côté serveur : le nom saisi doit correspondre exactement.
		if (confirm !== campaign.name)
			return fail(400, { error: 'Le nom saisi ne correspond pas au nom de la campagne.' });
		await deleteCampaign(locals.user, campaign.id);
		audit(locals.user, 'campaign.delete', {
			...campaignRef(campaign),
			details: { name: campaign.name, status: campaign.status }
		});
		throw redirect(303, '/campaigns');
	}
};
