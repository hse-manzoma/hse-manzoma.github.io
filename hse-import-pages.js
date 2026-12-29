/* HSE — استيراد ملف PDF مجمّع وتقسيمه إلى صفحات مستقلة */
(function(){
"use strict";
const $=id=>document.getElementById(id);
let dbApi=null,assets=null,PDFLib=null;
const esc=s=>typeof window.esc==="function"?window.esc(String(s??"")):String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function deps(){
  if(!dbApi){const x=await window.claude.use("db");dbApi=x;}
  if(!assets){assets=await window.claude.use("assets");}
  if(!window.PDFLib){await new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js";s.onload=ok;s.onerror=()=>no(new Error("تعذّر تحميل أداة تقسيم PDF"));document.head.appendChild(s)});}
  PDFLib=window.PDFLib;
}
function isAllowed(){
  try{return typeof isAdmin==="function"&&isAdmin() || ["admin","hse"].includes(String(window.SBA?.profile?.role||"").toLowerCase()) || (typeof can==="function"&&can("export.bulk"))}catch(e){return false}
}
function mount(){
  if($("hseImportPagesBtn"))return;
  const hs=[...document.querySelectorAll("h1,h2,h3")];
  const h=hs.find(x=>/السجلات.*النماذج|النماذج.*السجلات|السجلات والتقارير/.test(x.textContent||""));
  if(!h)return;
  const b=document.createElement("button");b.id="hseImportPagesBtn";b.type="button";b.className="btn primary";
  b.style.cssText="margin:8px 0;direction:rtl";b.textContent="📤 استيراد PDF مجمّع وتقسيمه لنماذج فردية";
  b.onclick=openImport;h.insertAdjacentElement("afterend",b);
}
async function openImport(){
 if(!isAllowed()){toast("الاستيراد متاح للأدمن وأخصائي السلامة فقط");return}
 try{await deps()}catch(e){toast(e.message||"تعذّر تجهيز الاستيراد");return}
 openSheet("استيراد نماذج PDF مجمّعة",`
 <div class="banner">كل صفحة في الملف هتتحول إلى PDF مستقل. راجع العدد والأسماء قبل الحفظ. الملفات هتتحفظ في قسم «النماذج المستوردة» ولن تغيّر السجلات الحالية.</div>
 <div class="field full"><label>ملف PDF المجمع</label><input id="hseImportFile" type="file" accept="application/pdf,.pdf"></div>
 <div id="hseImportPreview" class="muted" style="margin-top:10px">اختار ملف PDF لعرض عدد الصفحات.</div>
 <div id="hseImportProgress" class="muted" style="margin-top:10px"></div>
 <div class="field full" style="margin-top:12px"><label>بادئة أسماء النماذج (اختياري)</label><input id="hseImportPrefix" placeholder="مثال: نماذج التفتيش ديسمبر 2026"></div>
 <div class="field full"><button class="btn" type="button" id="hseImportedList">عرض النماذج المستوردة سابقًا</button><div id="hseImportedListBox"></div></div>`,null,"إغلاق");
 const f=$("hseImportFile"),preview=$("hseImportPreview");
 f.onchange=async()=>{const file=f.files?.[0];if(!file){preview.textContent="اختار ملف PDF لعرض عدد الصفحات.";return}
  if(file.type!=="application/pdf"&&!/\.pdf$/i.test(file.name)){preview.textContent="الملف لازم يكون PDF.";return}
  try{const bytes=await file.arrayBuffer(),doc=await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false});preview.textContent="عدد الصفحات: "+doc.getPageCount()+" — كل صفحة هتتحفظ كنموذج مستقل."}
  catch(e){preview.textContent="مش قادر أقرأ الملف. تأكد إنه PDF سليم وغير محمي بكلمة مرور."}};
 $("shForm")?.addEventListener("submit",async ev=>{
  if(!f.files?.[0])return;
  ev.preventDefault();ev.stopImmediatePropagation();
  const file=f.files[0],prefix=$("hseImportPrefix")?.value?.trim()||file.name.replace(/\.pdf$/i,"");
  const progress=$("hseImportProgress"),btn=$("shForm")?.querySelector('button[type="submit"]');
  if(btn)btn.disabled=true;progress.textContent="جارٍ تقسيم الملف…";
  try{
   const source=await PDFLib.PDFDocument.load(await file.arrayBuffer()),total=source.getPageCount();
   if(!total)throw new Error("ملف PDF لا يحتوي على صفحات");
   const batch="import-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);
   let saved=0;
   for(let i=0;i<total;i++){
    progress.textContent=`جارٍ تجهيز الصفحة ${i+1} من ${total}…`;
    const one=await PDFLib.PDFDocument.create(),[page]=await one.copyPages(source,[i]);one.addPage(page);
    const bytes=await one.save(),blob=new Blob([bytes],{type:"application/pdf"});
    const up=await assets.upload(blob,{type:"application/pdf"});
    const title=prefix+" — صفحة "+String(i+1).padStart(3,"0");
    await dbApi.collection("imported_forms").add({
      title,form:"imported_pdf_page",date:new Date().toISOString().slice(0,10),
      attachment:up.id,attachmentUrl:up.url,contentType:"application/pdf",sizeBytes:blob.size,
      importBatch:batch,sourceName:file.name,pageNumber:i+1,totalPages:total,
      importedAt:new Date().toISOString(),importedBy:window.SBA?.profile?.username||""
    });
    saved++;
   }
   progress.textContent="✔ تم حفظ "+saved+" نموذجًا فرديًا. افتح «عرض النماذج المستوردة سابقًا» لمراجعتها.";
   toast("تم استيراد "+saved+" صفحة كنماذج فردية");
  }catch(e){console.error("PDF page import",e);progress.textContent="توقف الاستيراد: "+(e.message||e)+" — راجع النماذج المحفوظة قبل إعادة المحاولة لتجنب التكرار.";toast("الاستيراد لم يكتمل")}
  finally{if(btn)btn.disabled=false}
 },{capture:true});
 $("hseImportedList").onclick=async()=>{
  const box=$("hseImportedListBox");box.textContent="جارٍ التحميل…";
  try{
   const snap=await new Promise((resolve,reject)=>{let done=false;const unsub=dbApi.collection("imported_forms").onSnapshot(s=>{if(done)return;done=true;unsub?.();resolve((s.docs||[]).map(d=>({id:d.id,...d.data()})))},reject);setTimeout(()=>{if(!done){done=true;unsub?.();resolve([])}},5000)});
   const rows=snap.sort((a,b)=>(b.importedAt||"").localeCompare(a.importedAt||""));
   box.innerHTML=rows.length?rows.map(x=>'<div class="li"><div class="grow"><b>'+esc(x.title||"نموذج")+'</b><div class="muted">صفحة '+esc(x.pageNumber||"")+' من '+esc(x.totalPages||"")+' · '+esc(x.sourceName||"")+'</div></div><a class="btn sm" href="'+esc(x.attachmentUrl||"")+'" target="_blank" rel="noopener">فتح PDF</a></div>').join(""):'<p class="muted">لا توجد نماذج مستوردة.</p>';
  }catch(e){box.textContent="تعذّر تحميل القائمة: "+(e.message||e)}
 };
}
const timer=setInterval(()=>{mount();if($("hseImportPagesBtn"))clearInterval(timer)},1200);
setTimeout(()=>clearInterval(timer),60000);
})();
