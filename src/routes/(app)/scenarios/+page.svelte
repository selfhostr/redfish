<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import {
		Button,
		CopyButton,
		EmptyState,
		ErrorNotice,
		Page,
		Panel,
		Plate
	} from '$lib/components/ui';
	import { categoryLabel, difficultyLabel, localeLabel } from '$lib/scenario-labels';
	import { withParams } from '$lib/url-params';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const isSuperadmin = $derived(data.user.role === 'superadmin');
	let importing = $state(false);
	let fileInput: HTMLInputElement | undefined = $state();
	let pendingKey: string | null = $state(null);
	const pending = $derived(data.scenarios.find((s) => s.key === pendingKey));
	const pendingUsage = $derived(pending ? (data.usage[pending.key] ?? 0) : 0);

	const hasFilters = $derived(
		Boolean(
			data.filters.q || data.filters.category || data.filters.difficulty || data.filters.locale
		)
	);
	const resetHref = $derived(
		withParams(page.url, { q: null, category: null, difficulty: null, locale: null })
	);
	const summary = $derived(
		data.total === 0
			? 'Aucun scénario pour le moment.'
			: `${data.scenarios.length} scénario${data.scenarios.length > 1 ? 's' : ''} affiché${data.scenarios.length > 1 ? 's' : ''} sur ${data.total}. Ouvrez-en un pour voir son aperçu.`
	);
	const archivedHref = $derived(withParams(page.url, { archived: data.showArchived ? null : '1' }));
</script>

{#snippet rowAction(s: PageData['scenarios'][number])}
	{#if s.archived}
		<form method="POST" action="?/restore" use:enhance>
			<input type="hidden" name="key" value={s.key} />
			<Button type="submit" variant="secondary" size="sm">Restaurer</Button>
		</form>
	{:else}
		<Button variant="danger" size="sm" onclick={() => (pendingKey = s.key)}>Supprimer</Button>
	{/if}
{/snippet}

<Page title="Scénarios" description={summary}>
	{#snippet actions()}
		{#if isSuperadmin}
			<form
				method="POST"
				action="?/import"
				enctype="multipart/form-data"
				class="max-md:w-full"
				use:enhance={() => {
					importing = true;
					return async ({ update }) => {
						await update();
						if (fileInput) fileInput.value = '';
						importing = false;
					};
				}}
			>
				<input
					bind:this={fileInput}
					id="import-file"
					class="sr-only"
					type="file"
					name="file"
					accept="application/json,.json"
					disabled={importing}
					onchange={(e) => e.currentTarget.form?.requestSubmit()}
				/>
				<label
					for="import-file"
					class="btn-import max-md:flex max-md:justify-center"
					aria-disabled={importing || undefined}
				>
					{importing ? 'Import en cours...' : 'Importer un scénario'}
				</label>
			</form>
			<Button href="/scenarios/new" variant="primary" class="max-md:w-full">
				Créer un scénario
			</Button>
		{/if}
	{/snippet}

	{#if form?.error}
		<ErrorNotice message={form.error} />
		{#if form && 'confirmOverwrite' in form && form.confirmOverwrite && 'json' in form}
			<form method="POST" action="?/import" use:enhance class="mt-2">
				<input type="hidden" name="json" value={form.json} />
				<input type="hidden" name="overwrite" value="true" />
				<Button type="submit" variant="danger" size="sm">Remplacer le scénario existant</Button>
			</form>
		{/if}
	{:else if form && 'removed' in form}
		<p role="status" class="text-ink">
			{form.removed === 'deleted' ? 'Scénario supprimé' : 'Scénario archivé'} :
			<span class="font-mono">{form.key}</span>
		</p>
	{:else if form && 'restored' in form}
		<p role="status" class="text-ink">
			Scénario restauré : <span class="font-mono">{form.key}</span>
		</p>
	{:else if form?.success}
		<p role="status" class="text-ink">
			Scénario importé : <span class="font-mono">{form.key}</span>
		</p>
	{/if}

	<div class="flex flex-wrap items-end justify-between gap-3 max-md:flex-col max-md:items-stretch">
		<form
			method="GET"
			role="search"
			aria-label="Filtrer les scénarios"
			class="flex flex-col gap-3 max-md:w-full md:flex-row md:flex-wrap md:items-end"
		>
			<label class="flex flex-col gap-1.5">
				<span class="rf-label">Recherche</span>
				<input
					class="rf-input md:w-72"
					type="search"
					name="q"
					value={data.filters.q ?? ''}
					placeholder="Titre, clé ou tag"
				/>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="rf-label">Catégorie</span>
				<select class="rf-input md:w-44" name="category">
					<option value="">Toutes</option>
					{#each data.available.categories as c (c)}
						<option value={c} selected={data.filters.category === c}>{categoryLabel(c)}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="rf-label">Difficulté</span>
				<select class="rf-input md:w-36" name="difficulty">
					<option value="">Toutes</option>
					{#each data.available.difficulties as d (d)}
						<option value={d} selected={data.filters.difficulty === d}>{difficultyLabel(d)}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="rf-label">Langue</span>
				<select class="rf-input md:w-36" name="locale">
					<option value="">Toutes</option>
					{#each data.available.locales as l (l)}
						<option value={l} selected={data.filters.locale === l}>{localeLabel(l)}</option>
					{/each}
				</select>
			</label>
			<Button type="submit" variant="secondary" class="max-md:w-full">Filtrer</Button>
			{#if hasFilters}
				<Button href={resetHref} variant="ghost" class="max-md:w-full">Réinitialiser</Button>
			{/if}
		</form>
		<Button href={archivedHref} variant="ghost">
			{data.showArchived ? 'Masquer les archivés' : 'Afficher les archivés'}
		</Button>
	</div>

	{#if pending && isSuperadmin}
		<Panel>
			<form
				method="POST"
				action="?/delete"
				class="flex flex-col gap-3"
				use:enhance={() => {
					return async ({ update }) => {
						await update();
						pendingKey = null;
					};
				}}
			>
				<input type="hidden" name="key" value={pending.key} />
				<p class="text-ink">
					{#if pendingUsage > 0}
						Le scénario « {pending.title} » est utilisé par {pendingUsage}
						{pendingUsage > 1 ? 'campagnes' : 'campagne'} : il sera archivé (masqué de la liste et du
						choix pour les nouvelles campagnes) mais restera visible dans les campagnes et rapports existants.
					{:else}
						Supprimer définitivement le scénario « {pending.title} » ? Il n'est utilisé par aucune campagne.
						Cette action est irréversible.
					{/if}
				</p>
				<div class="flex gap-3 max-md:flex-col">
					<Button type="submit" variant="danger" class="max-md:w-full">
						{pendingUsage > 0 ? 'Archiver' : 'Supprimer définitivement'}
					</Button>
					<Button variant="ghost" class="max-md:w-full" onclick={() => (pendingKey = null)}>
						Annuler
					</Button>
				</div>
			</form>
		</Panel>
	{/if}

	{#if data.total === 0}
		<EmptyState
			title="Aucun scénario"
			message="La plateforme ne livre aucun scénario. Créez-en un ou importez un scénario existant pour commencer."
		>
			{#if isSuperadmin}
				<div class="flex flex-wrap items-center gap-2">
					<Button href="/scenarios/new" variant="primary">Créer un scénario</Button>
					<label for="import-file" class="btn-import">Importer un scénario</label>
				</div>
			{/if}
		</EmptyState>
	{:else if data.scenarios.length === 0}
		<EmptyState title="Aucun résultat" message="Aucun scénario ne correspond à ces filtres.">
			{#if hasFilters}
				<Button href={resetHref} variant="secondary" size="sm">Réinitialiser</Button>
			{/if}
		</EmptyState>
	{:else}
		<Panel flush>
			<ul class="divide-y divide-line md:hidden">
				{#each data.scenarios as s (s.id)}
					<li class="flex flex-col gap-2 px-4 py-3">
						<div class="flex items-start justify-between gap-3">
							<a
								href="/scenarios/{encodeURIComponent(s.key)}"
								class="min-w-0 font-medium [overflow-wrap:anywhere] text-ink hover:underline"
							>
								{s.title}
							</a>
							{#if s.archived}
								<Plate variant="neutral">Archivé</Plate>
							{:else if s.enabled}
								<Plate variant="signal">Activé</Plate>
							{:else}
								<Plate variant="neutral">Désactivé</Plate>
							{/if}
						</div>
						<span class="flex items-center gap-2">
							<span class="font-mono [overflow-wrap:anywhere] text-ink-dim">{s.key}</span>
							<CopyButton value={s.key} what="la clé" size="sm" />
						</span>
						<p class="rf-meta">
							{categoryLabel(s.category)} · {difficultyLabel(s.difficulty)} · {localeLabel(
								s.locale
							)}
						</p>
						{#if s.tags.length > 0}
							<p class="rf-meta [overflow-wrap:anywhere]">{s.tags.join(', ')}</p>
						{/if}
						<div class="flex flex-wrap gap-2">
							<Button
								href="/scenarios/{encodeURIComponent(s.key)}/export"
								download
								variant="secondary"
								size="sm"
							>
								Exporter
							</Button>
							{#if isSuperadmin}
								{@render rowAction(s)}
							{/if}
						</div>
					</li>
				{/each}
			</ul>
			<div class="hidden overflow-x-auto md:block">
				<table class="w-full text-left">
					<thead class="border-b border-line">
						<tr>
							<th class="rf-label px-4 py-2.5">Titre</th>
							<th class="rf-label px-4 py-2.5">Clé</th>
							<th class="rf-label px-4 py-2.5">Catégorie</th>
							<th class="rf-label px-4 py-2.5">Difficulté</th>
							<th class="rf-label px-4 py-2.5">Langue</th>
							<th class="rf-label px-4 py-2.5">Tags</th>
							<th class="rf-label px-4 py-2.5">État</th>
							<th class="rf-label px-4 py-2.5">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-line">
						{#each data.scenarios as s (s.id)}
							<tr class="rf-row">
								<td class="px-4 py-3">
									<a
										href="/scenarios/{encodeURIComponent(s.key)}"
										class="rf-row-link font-medium text-ink"
									>
										{s.title}
									</a>
								</td>
								<td class="px-4 py-3">
									<span class="flex items-center gap-2">
										<span class="font-mono whitespace-nowrap text-ink-dim">{s.key}</span>
										<CopyButton value={s.key} what="la clé" size="sm" />
									</span>
								</td>
								<td class="px-4 py-3 text-ink-dim">{categoryLabel(s.category)}</td>
								<td class="px-4 py-3 text-ink-dim">{difficultyLabel(s.difficulty)}</td>
								<td class="px-4 py-3 text-ink-dim">{localeLabel(s.locale)}</td>
								<td class="px-4 py-3 text-ink-dim">
									{s.tags.length > 0 ? s.tags.join(', ') : '—'}
								</td>
								<td class="px-4 py-3">
									{#if s.archived}
										<Plate variant="neutral">Archivé</Plate>
									{:else if s.enabled}
										<Plate variant="signal">Activé</Plate>
									{:else}
										<Plate variant="neutral">Désactivé</Plate>
									{/if}
								</td>
								<td class="px-4 py-3">
									<div class="flex flex-wrap gap-2">
										<Button
											href="/scenarios/{encodeURIComponent(s.key)}/export"
											download
											variant="secondary"
											size="sm"
										>
											Exporter
										</Button>
										{#if isSuperadmin}
											{@render rowAction(s)}
										{/if}
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</Panel>
	{/if}
</Page>

<style>
	.btn-import {
		display: inline-flex;
		align-items: center;
		min-height: 2.25rem;
		padding: 0 0.875rem;
		font-weight: 500;
		white-space: nowrap;
		border: 1px solid var(--color-line);
		border-radius: 0.375rem;
		background: var(--color-surface-2);
		color: var(--color-ink);
		cursor: pointer;
	}
	.btn-import:hover {
		background: var(--color-surface-1);
	}
	.btn-import[aria-disabled='true'] {
		opacity: 0.6;
		cursor: not-allowed;
	}
	#import-file:focus-visible + .btn-import {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
</style>
