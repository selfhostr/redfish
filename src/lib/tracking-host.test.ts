import { describe, expect, test } from 'vitest';
import { isValidSubdomain, normalizeSubdomain, trackingLinkBase } from './tracking-host';

describe('normalizeSubdomain', () => {
	test('met en minuscules, enlève espaces et points de bord', () => {
		expect(normalizeSubdomain('  Office365 ')).toBe('office365');
		expect(normalizeSubdomain('.post.')).toBe('post');
		expect(normalizeSubdomain(null)).toBe('');
		expect(normalizeSubdomain(undefined)).toBe('');
	});
});

describe('isValidSubdomain', () => {
	test('vide = valide (aucun leurre)', () => {
		expect(isValidSubdomain('')).toBe(true);
		expect(isValidSubdomain('   ')).toBe(true);
		expect(isValidSubdomain(null)).toBe(true);
	});
	test('labels DNS simples et multiples', () => {
		expect(isValidSubdomain('office365')).toBe(true);
		expect(isValidSubdomain('post')).toBe(true);
		expect(isValidSubdomain('login.office365')).toBe(true);
		expect(isValidSubdomain('a-b-c')).toBe(true);
	});
	test('rejette labels invalides', () => {
		expect(isValidSubdomain('-office')).toBe(false);
		expect(isValidSubdomain('office-')).toBe(false);
		expect(isValidSubdomain('bad label')).toBe(false);
		expect(isValidSubdomain('under_score')).toBe(false);
		expect(isValidSubdomain('a..b')).toBe(false);
		expect(isValidSubdomain('é')).toBe(false);
	});
	test('rejette un label de plus de 63 caractères', () => {
		expect(isValidSubdomain('a'.repeat(63))).toBe(true);
		expect(isValidSubdomain('a'.repeat(64))).toBe(false);
	});
});

describe('trackingLinkBase', () => {
	test('sans sous-domaine : domaine inchangé', () => {
		expect(trackingLinkBase('verifie-mail.ch', '')).toBe('verifie-mail.ch');
		expect(trackingLinkBase('verifie-mail.ch', null)).toBe('verifie-mail.ch');
	});
	test('préfixe le sous-domaine', () => {
		expect(trackingLinkBase('verifie-mail.ch', 'office365')).toBe('office365.verifie-mail.ch');
		expect(trackingLinkBase('verifie-mail.ch', 'post')).toBe('post.verifie-mail.ch');
	});
	test('préserve le schéma', () => {
		expect(trackingLinkBase('https://verifie-mail.ch', 'office365')).toBe(
			'https://office365.verifie-mail.ch'
		);
		expect(trackingLinkBase('http://verifie-mail.ch', 'post')).toBe('http://post.verifie-mail.ch');
	});
	test('normalise le sous-domaine saisi', () => {
		expect(trackingLinkBase('verifie-mail.ch', '  Office365 ')).toBe('office365.verifie-mail.ch');
	});
});
