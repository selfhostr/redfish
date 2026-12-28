import { error, redirect } from '@sveltejs/kit';
import { audit } from '$lib/server/audit';
import { getCampaign } from '$lib/server/campaigns';
import { assertTenantAccess } from '$lib/server/tenant';
import { buildReport } from '$lib/server/reports/report';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) throw redirect(303, '/login');
	const campaign = await getCampaign(params.id);
	if (!campaign) throw error(404, 'Campagne introuvable');
	await assertTenantAccess(locals.user, campaign.tenantId);
	const anonymize = !campaign.nominativeResults || url.searchParams.get('detail') !== '1';
	if (!anonymize)
		audit(locals.user, 'campaign.results_nominative', {
			tenantId: campaign.tenantId,
			targetType: 'campaign',
			targetId: campaign.id
		});
	return {
		nominativeAllowed: campaign.nominativeResults,
		report: await buildReport(campaign.id, { anonymize })
	};
};
