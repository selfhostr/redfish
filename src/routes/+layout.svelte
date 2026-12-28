<script lang="ts">
	// Pas de feuille de style ici : elle s'appliquerait aussi aux pages vues par les
	// destinataires (/t/...), dont le gabarit apporte la sienne.
	let { children } = $props();
</script>

{@render children()}
