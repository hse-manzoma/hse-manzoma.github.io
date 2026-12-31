/* network-first service worker + daily push reminders */
const C="hse-v16-0-13";
/* الملفات اللي لازم تكون متخزنة عشان المنظومة تفتح وانت مفيش نت */
const SHELL=["./","index.html","supa.js","forms.json","forms2.json","forms-index.json","manifest.json","icon-180.png","icon-192.png","icon-512.png","icon.svg","brand-sanad-mark.svg","brand-sanad.svg","rep-logo.png"];
const CDN=["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js",
           "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"];
/* 16.0.7 · 2026-12-29: تحديث رقم الإصدار وتحديث كاش التطبيق المثبت.
   8.9.256: إصدار جديد مع تحديث كاش التطبيق.
   8.9.255: تحديث الكاش لإظهار استكمال نص ملاحظات F-HSE-07-03 في التطبيق المثبت.
   8.9.254: تحديث كاش بعد إصلاح إسناد KPI للمبلّغ والمشرف ومشرف أول السلامة. مانخزّنش صفحة ناقصة. لو التحميل اتقطع في النص، الكاش بيفضل شايل نص ملف
   والمنظومة ماتفتحش تاني. بنتأكد إن الـHTML كامل (فيه </html> في آخره) قبل ما نخزنه. */
function isHtmlUrl(u){return /(^|\/)$|\.html?($|\?)/.test(String(u).split("#")[0])}
async function putSafe(c,req,res){
  try{
    const key=typeof req==="string"?req:req.url;
    if(isHtmlUrl(key)){
      const t=await res.clone().text();
      if(t.length<400000||!/<\/html>/i.test(t.slice(-3000)))return false;
    }
    await c.put(req,res);return true;
  }catch(x){return false}
}
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil((async()=>{
  const c=await caches.open(C);
  await Promise.all(SHELL.map(async u=>{try{const r=await fetch(u,{cache:"reload"});if(r.ok)await putSafe(c,u,r)}catch(x){}}));
  /* مكتبة Supabase جاية من سيرفر تاني، فبنجيبها no-cors ونخزنها عشان تشتغل أوفلاين */
  await Promise.all(CDN.map(async u=>{try{const r=await fetch(u,{mode:"no-cors"});await c.put(u,r)}catch(x){}}));
})())});
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith("hse-")&&k!==C).map(k=>caches.delete(k)));
  /* تنضيف أي صفحة ناقصة اتخزنت بإصدار قديم */
  try{const c=await caches.open(C);for(const req of await c.keys()){
    if(!isHtmlUrl(req.url))continue;
    const r=await c.match(req);if(!r){continue}
    const t=await r.clone().text();
    if(t.length<400000||!/<\/html>/i.test(t.slice(-3000)))await c.delete(req);
  }}catch(x){}
  await self.clients.claim()})()));
self.addEventListener("fetch",e=>{const r=e.request;const u=new URL(r.url);if(r.method!=="GET")return;
  /* سيرفر تاني (مكتبات CDN والخطوط): الكاش الأول عشان تفتح أوفلاين فوراً */
  if(u.origin!==location.origin){
    if(!/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.(googleapis|gstatic)\.com/.test(u.host))return;
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp)).catch(()=>{});return res})));
    return;
  }
  /* النماذج الرسمية وخلفياتها: اعرض النسخة المخزنة فوراً وحدّثها بالخلفية */
  if(/\/(?:forms-index\.json|form-specs\/[^/]+\.json|f-[^/]+\.(?:jpg|png)|forms\/[^/]+\.(?:jpg|png))$/i.test(u.pathname)){
    const update=caches.open(C).then(c=>fetch(r).then(async res=>{if(res.ok)await c.put(r,res.clone());return res}).catch(()=>null));
    e.waitUntil(update.then(()=>{}));
    e.respondWith(caches.match(r).then(hit=>hit||update).then(res=>res||Response.error()));
    return;
  }
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>putSafe(c,r,cp)).catch(()=>{})}return res}).catch(()=>caches.match(r).then(m=>m||caches.match("index.html").then(x=>x||caches.match("./")))))});
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(x){d={title:"منظومة السلامة",body:e.data&&e.data.text()}}
  e.waitUntil((async()=>{
    await self.registration.showNotification(d.title||"منظومة السلامة",{body:d.body||"",icon:"icon-192.png",badge:"icon-192.png",tag:d.tag||("hse-"+Date.now()),dir:"rtl",lang:"ar",data:{url:d.url||"./"},renotify:true,requireInteraction:true,silent:false,timestamp:Date.now(),vibrate:[500,120,500,120,500,120,900],actions:[{action:"open",title:"فتح"}]});
    try{const n=(await self.registration.getNotifications()).length;if(self.navigator.setAppBadge)await self.navigator.setAppBadge(n)}catch(x){}
  })())});
self.addEventListener("notificationclick",e=>{e.notification.close();const url=new URL(e.notification.data&&e.notification.data.url||"./",self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(L=>{for(const c of L){if(c.url.startsWith(self.registration.scope)){c.navigate(url).catch(()=>{});return c.focus()}}return self.clients.openWindow(url)}))});
