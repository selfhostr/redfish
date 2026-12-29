import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { authorizationDocuments, authorizations } from '$lib/server/db/schema';

/** Taille maximale d'un mandat signé. BODY_SIZE_LIMIT doit rester au-dessus. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export type DocumentView = {
	id: string;
	authorizationId: string;
	filename: string;
	sizeBytes: number;
	sha256: string;
	createdAt: Date;
};

const viewColumns = {
	id: authorizationDocuments.id,
	authorizationId: authorizationDocuments.authorizationId,
	filename: authorizationDocuments.filename,
	sizeBytes: authorizationDocuments.sizeBytes,
	sha256: authorizationDocuments.sha256,
	createdAt: authorizationDocuments.createdAt
};

const ofCampaign = (campaignId: string) => eq(authorizations.campaignId, campaignId);

/** Joint un PDF à une autorisation de CETTE campagne (l'appelant vérifie l'accès au client). */
export function attachDocument(
	campaignId: string,
	authorizationId: string,
	file: { name: string; bytes: Buffer }
): DocumentView {
	const auth = db
		.select({ id: authorizations.id })
		.from(authorizations)
		.where(and(eq(authorizations.id, authorizationId), ofCampaign(campaignId)))
		.get();
	if (!auth) throw new Error('Autorisation introuvable pour cette campagne.');
	if (file.bytes.length === 0) throw new Error('Choisissez un fichier PDF.');
	if (file.bytes.length > MAX_DOCUMENT_BYTES) throw new Error('Fichier trop lourd (5 Mo maximum).');
	if (file.bytes.subarray(0, 5).toString('latin1') !== '%PDF-')
		throw new Error('Ce fichier n’est pas un PDF.');
	const base = file.name.replace(/[^\p{L}\p{N} ._()-]+/gu, '_').slice(0, 120) || 'mandat';
	return db
		.insert(authorizationDocuments)
		.values({
			authorizationId,
			filename: /\.pdf$/i.test(base) ? base : `${base}.pdf`,
			sizeBytes: file.bytes.length,
			sha256: createHash('sha256').update(file.bytes).digest('hex'),
			content: file.bytes
		})
		.returning(viewColumns)
		.get();
}

/** Documents d'une campagne, sans leur contenu. */
export function listDocuments(campaignId: string): DocumentView[] {
	return db
		.select(viewColumns)
		.from(authorizationDocuments)
		.innerJoin(authorizations, eq(authorizations.id, authorizationDocuments.authorizationId))
		.where(ofCampaign(campaignId))
		.orderBy(authorizationDocuments.createdAt)
		.all();
}

/**
 * Retire un document d'une campagne (vérifie qu'il lui appartient). Renvoie son
 * empreinte SHA-256 pour la journaliser, ou null si introuvable. L'appelant
 * vérifie l'accès au client et journalise le retrait.
 */
export function removeDocument(campaignId: string, documentId: string): string | null {
	const doc = db
		.select({ id: authorizationDocuments.id, sha256: authorizationDocuments.sha256 })
		.from(authorizationDocuments)
		.innerJoin(authorizations, eq(authorizations.id, authorizationDocuments.authorizationId))
		.where(and(ofCampaign(campaignId), eq(authorizationDocuments.id, documentId)))
		.get();
	if (!doc) return null;
	db.delete(authorizationDocuments).where(eq(authorizationDocuments.id, doc.id)).run();
	return doc.sha256;
}

export function getDocument(
	campaignId: string,
	documentId: string
): { filename: string; content: Buffer } | null {
	return (
		db
			.select({
				filename: authorizationDocuments.filename,
				content: authorizationDocuments.content
			})
			.from(authorizationDocuments)
			.innerJoin(authorizations, eq(authorizations.id, authorizationDocuments.authorizationId))
			.where(and(ofCampaign(campaignId), eq(authorizationDocuments.id, documentId)))
			.get() ?? null
	);
}
