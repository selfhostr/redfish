// Import mjml from here, never from 'mjml' directly.
//
// mjml is CommonJS and require()s parse5, which is ES module only since 8.0. Node
// throws ERR_REQUIRE_ESM_RACE_CONDITION if that require() runs while an import() of
// parse5 is still loading, which happens when server chunks are imported in parallel
// (vite build, "Analysing routes"). The static import below comes first, so parse5 is
// fully loaded before mjml is evaluated.
import 'parse5';
import mjml2html from 'mjml';

export default mjml2html;
