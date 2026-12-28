import { fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { eq } from 'drizzle-orm';
import {
	DUMMY_PASSWORD_HASH,
	GENERIC_LOGIN_ERROR,
	SESSION_COOKIE,
	createSession,
	verifyPassword
} from '$lib/server/auth';
import { CHALLENGE_COOKIE, createLoginChallenge } from '$lib/server/account';
import { audit } from '$lib/server/audit';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { rateLimit } from '$lib/server/ratelimit';
import type { Actions, PageServerLoad } from './$types';

/** Fenêtre de limitation des connexions : 5 tentatives par tranche de 15 min. */
const LOGIN_LIMIT = 5;
const LOGIN_USER_LIMIT = 50;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.user) throw redirect(303, '/');
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		// Limitation du bourrage d'identifiants : par IP d'abord, avant même de lire le corps.
		// L'IP ne sert que de clé en mémoire et n'est JAMAIS persistée (nLPD).
		const ip = getClientAddress();
		if (!rateLimit(`login:ip:${ip}`, { limit: LOGIN_LIMIT, windowMs: LOGIN_WINDOW_MS }).ok)
			return fail(429, { error: GENERIC_LOGIN_ERROR });

		const data = await request.formData();
		const email = String(data.get('email') ?? '')
			.trim()
			.toLowerCase();
		const password = String(data.get('password') ?? '');

		// Puis par identifiant, toutes IP confondues, avec un seuil plus haut : sinon cinq
		// essais d'un inconnu suffiraient à bloquer le titulaire du compte.
		// En cas de dépassement, on renvoie la MÊME erreur générique : aucune
		// énumération de comptes (on ne révèle pas si l'identifiant existe).
		const byUser = rateLimit(`login:user:${email}`, {
			limit: LOGIN_USER_LIMIT,
			windowMs: LOGIN_WINDOW_MS
		});
		if (!byUser.ok) {
			return fail(429, { error: GENERIC_LOGIN_ERROR });
		}

		const user = db.select().from(users).where(eq(users.email, email)).get();

		// Anti-énumération : si l'utilisateur est inconnu, on vérifie quand même
		// le mot de passe contre une empreinte factice (temps de réponse constant)
		// puis on renvoie l'erreur générique.
		if (!user) {
			await verifyPassword(DUMMY_PASSWORD_HASH, password);
			// L'e-mail saisi n'est pas journalisé (saisie libre, parfois un mot de passe).
			audit(null, 'auth.login.failure', { details: { reason: 'unknown_user' } });
			return fail(400, { error: GENERIC_LOGIN_ERROR });
		}

		const ok = await verifyPassword(user.passwordHash, password);
		if (!ok) {
			audit(user, 'auth.login.failure', { details: { reason: 'bad_password' } });
			return fail(400, { error: GENERIC_LOGIN_ERROR });
		}

		// 2FA active : le mot de passe ne suffit pas, on passe à la seconde étape.
		if (user.totpEnabled) {
			const challenge = createLoginChallenge(user.id);
			cookies.set(CHALLENGE_COOKIE, challenge.token, {
				path: '/login',
				httpOnly: true,
				sameSite: 'strict',
				secure: !dev,
				expires: challenge.expiresAt
			});
			throw redirect(303, '/login/2fa');
		}

		const { token, expiresAt } = await createSession(user.id, {
			userAgent: request.headers.get('user-agent')
		});
		audit(user, 'auth.login.success', { details: { method: 'password' } });
		cookies.set(SESSION_COOKIE, token, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: !dev,
			expires: expiresAt
		});

		throw redirect(303, '/');
	}
};
