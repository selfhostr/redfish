import { error } from '@sveltejs/kit';
import { audit } from '$lib/server/audit';
import { getCampaign } from '$lib/server/campaigns';
import { assertTenantAccess } from '$lib/server/tenant';
import { buildResultsCsv } from '$lib/server/reports/results-export';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) throw error(401, 'Authentification requise');
	const campaign = await getCampaign(params.id);
	if (!campaign) throw error(404, 'Campagne introuvable');
	await assertTenantAccess(locals.user, campaign.tenantId);
	if (!campaign.nominativeResults)
		throw error(403, 'Cette campagne ne prévoit que des résultats globaux.');
	audit(locals.user, 'campaign.export', {
		tenantId: campaign.tenantId,
		targetType: 'campaign',
		targetId: campaign.id
	});
	return new Response(await buildResultsCsv(campaign.id), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="campagne-${campaign.id.replace(/[^A-Za-z0-9_-]/g, '_')}-resultats.csv"`,
			'cache-control': 'no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
