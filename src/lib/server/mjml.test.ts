import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

describe('mjml wrapper', () => {
	// Needs a real Node process: vitest has its own module loader.
	it('loads while parse5 is being imported in parallel', async () => {
		const wrapper = new URL('./mjml.ts', import.meta.url).href;
		const script = `await Promise.all([import('${wrapper}'), import('parse5')]); console.log('ok');`;
		const { stdout } = await promisify(execFile)(process.execPath, [
			'--input-type=module',
			'-e',
			script
		]);
		expect(stdout.trim()).toBe('ok');
	});
});
