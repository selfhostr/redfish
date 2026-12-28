import { error } from '@sveltejs/kit';
import { getDocument } from '$lib/server/authorization-documents';
import { getCampaign } from '$lib/server/campaigns';
import { assertTenantAccess } from '$lib/server/tenant';
import type { RequestHandler } from './$types';

/** Télécharge un mandat signé ; toujours en pièce jointe, jamais affiché dans l'origine. */
export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) throw error(401, 'Authentification requise');
	const campaign = await getCampaign(params.id);
	if (!campaign) throw error(404, 'Campagne introuvable');
	await assertTenantAccess(locals.user, campaign.tenantId);
	const doc = getDocument(campaign.id, params.documentId);
	if (!doc) throw error(404, 'Document introuvable');
	return new Response(new Uint8Array(doc.content), {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `attachment; filename="mandat.pdf"; filename*=UTF-8''${encodeURIComponent(doc.filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
			'cache-control': 'private, no-store'
		}
	});
};
