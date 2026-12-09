/* ============================================================
MC Management - keeping the page on the device
------------------------------------------------------------
One job: the page itself opens with no signal. The books are
not this file's business; the page looks after those.

Newest first, always. With a signal the page comes off the
server exactly as it did before, and the copy here is
replaced. With no signal, the last copy comes up.

"Newest first" has to be asked for. A plain fetch() inside a
service worker is answered out of the browser's own cache,
which on this host holds a page for ten minutes - so a new
build put up this morning was not reaching anybody who had
the old one, and the old one was being filed again on every
open. Every request out of here now carries no-cache, which
makes the browser ask the server whether what it holds is
still current. The server answers 304 when it is, so nothing
is downloaded twice.

The page is also taken down the moment this is installed,
rather than waiting for somebody to open it a second time.
Without that the only copy on the device was the browser's
own, which it keeps for ten minutes and then throws away - so
"opens with no signal" was true for ten minutes after a visit
and false afterwards, which is the worst way for it to be
wrong.

Nothing of the club's goes through here: anything that is not
served from this same address - the database above all - is
left alone entirely.
============================================================ */
var CACHE = "mc-management-shell-v2";
var SHELL = ["./", "app.html", "index.html"];

self.addEventListener("install", function(e){
e.waitUntil(
caches.open(CACHE).then(function(c){
return Promise.all(SHELL.map(function(u){
return fetch(new Request(u, {cache:"reload"})).then(function(r){
return (r && r.ok)? c.put(u, r) : null;
}).catch(function(){ return null; });
}));
}).then(function(){ return self.skipWaiting(); })
);
});

self.addEventListener("activate", function(e){
e.waitUntil(
caches.keys().then(function(keys){
return Promise.all(keys.map(function(k){
return k===CACHE? null : caches.delete(k); }));
}).then(function(){ return self.clients.claim(); })
);
});

function askTheServer(req){
try{
if(req.mode === "navigate")
return new Request(req.url,
{cache:"no-cache", credentials:"same-origin", redirect:"follow"});
return new Request(req, {cache:"no-cache"});
}catch(err){ return req; }
}

self.addEventListener("fetch", function(e){
var req = e.request;
if(req.method !== "GET") return;
var url;
try{ url = new URL(req.url); }catch(err){ return; }
if(url.origin !== self.location.origin) return;

e.respondWith(
fetch(askTheServer(req)).then(function(res){
if(res && res.ok && res.type === "basic"){
var copy = res.clone();
caches.open(CACHE).then(function(c){ c.put(req, copy); }).catch(function(){});
}
return res;
}).catch(function(){
return caches.match(req).then(function(hit){
if(hit) return hit;
if(req.mode === "navigate")
return caches.match("index.html")
.then(function(h){ return h || caches.match("./"); });
return new Response("", {status:504, statusText:"No signal"});
});
})
);
});
