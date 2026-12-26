// For a minute or so after a deploy, Cloudflare locations switch to the new version at
// different moments, and each version only holds its own build's files. A page from the new
// version can ask a location still on the old one for a script it has never seen; that
// location answers with the 404 page, and the browser refuses it ("MIME type text/html").
// See https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/
//
// ASSET_RELOAD_SCRIPT runs inline in <head>: when one of the site's own scripts or
// stylesheets fails to load, it reloads the page once, which fetches a matching set.
// The time of the last reload is kept for this tab, so a real outage cannot loop; without
// storage it does nothing for the same reason.

export const ASSET_RELOAD_KEY = 'cinderpass:asset-reload';
const RELOAD_GAP_MS = 60_000;

// Self-contained: it cannot import anything, and storage may throw (private browsing).
export const ASSET_RELOAD_SCRIPT = `(function(){var done=false,prefix=window.location.origin+'/_next/static/';
window.addEventListener('error',function(e){var t=e&&e.target;if(done||!t)return;
var url=t.tagName==='SCRIPT'?t.src:t.tagName==='LINK'?t.href:'';
if(typeof url!=='string'||url.indexOf(prefix)!==0)return;
try{var last=Number(window.sessionStorage.getItem(${JSON.stringify(ASSET_RELOAD_KEY)}))||0,now=Date.now();
if(now-last<${RELOAD_GAP_MS})return;window.sessionStorage.setItem(${JSON.stringify(ASSET_RELOAD_KEY)},String(now))}catch(x){return}
done=true;window.location.reload()},true)})();`;
