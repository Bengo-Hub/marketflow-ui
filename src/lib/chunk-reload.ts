/**
 * An inline script for the root layout's <head>: when a /_next/static script fails to load (a
 * page from one build asking a pod of another build for its chunks, during a rollout or in a tab
 * left open across a release), the page reloads once to fetch the current build. It is inline
 * because the failing chunk can be the layout itself, so no React code would ever run
 * (ChunkLoadError on /book/codevertex, 2026-12-01). At most one reload per 30 seconds, so a
 * real outage never loops.
 */
export const CHUNK_RELOAD_SCRIPT = `(function(){
var K="mf_chunk_reload",GAP=30000;
function reload(){try{var n=Date.now(),l=+(sessionStorage.getItem(K)||0);if(n-l<GAP)return;sessionStorage.setItem(K,String(n));}catch(_){return;}location.reload();}
function isChunk(m){return /ChunkLoadError|Loading (CSS )?chunk [^ ]+ failed/i.test(String(m||""));}
window.addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&t.src&&t.src.indexOf("/_next/static/")!==-1){reload();return;}if(isChunk(e.message)||(e.error&&isChunk(e.error.name+" "+e.error.message)))reload();},true);
window.addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&isChunk((r.name||"")+" "+(r.message||"")))reload();});
})();`;
