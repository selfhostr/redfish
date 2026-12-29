// domutils 4.1 fixes the published advisories of 3.x but no longer re-exports these helpers from
// domhandler, and css-select 5 and 6 (used by mjml through cheerio) still read them from domutils.
// Remove this package once cheerio depends on domutils 4 itself.
export * from 'domutils-upstream';
export { hasChildren, isCDATA, isComment, isDocument, isTag, isText } from 'domhandler';

export function findOneChild(test, nodes) {
	return nodes.find(test);
}
