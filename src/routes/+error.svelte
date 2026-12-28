<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';

	// Les pages /t/* sont vues par les destinataires d'une campagne : on n'y affiche
	// NI la marque redfish, ni de lien vers l'application, juste un message neutre.
	const isTracking = $derived(page.url.pathname.startsWith('/t/'));
	const status = $derived(page.status);
	const message = $derived(
		page.error?.message && page.error.message !== 'Internal Error'
			? page.error.message
			: status === 404
				? 'Page introuvable.'
				: 'Une erreur est survenue.'
	);
</script>

<svelte:head>
	<title>{status}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if isTracking}
	<main
		lang="fr"
		style="max-width:32rem;margin:4rem auto;padding:0 1rem;font-family:sans-serif;color:#1f2933"
	>
		<h1 style="font-size:1.25rem">Lien indisponible</h1>
		<p>Ce lien n'est plus valable.</p>
	</main>
{:else}
	<main
		class="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center"
	>
		<p class="font-mono text-4xl text-ink-dim">{status}</p>
		<h1 class="rf-title text-xl">{message}</h1>
		<a href="/" class="rf-link">Retour à l'accueil</a>
	</main>
{/if}
