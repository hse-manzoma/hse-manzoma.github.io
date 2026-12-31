/* HSE — استيراد PDF مجمّع وتقسيمه إلى نماذج MSDS مستقلة */
(function(){
"use strict";
const $=id=>document.getElementById(id);
let dbApi=null,assets=null,PDFLib=null,pdfjs=null,JSZip=null,prepared=null;
const FORM_CODE="F-HSE-11-02";
const FORM_CATEGORY="MSDS — بيانات سلامة المواد";
const KNOWN_MSDS_NAMES=["بنزين","سولار","ثنر","ألواح فوم","سيكا ديور 30","أديبوند 65","إسبراي فوم","سيكا جراوت 114","كريستول إنترنال (KIM)","أسطوانات أكسجين مضغوطة","غاز بوتاجاز","ألوان الدهانات","أنتي كربونيشن","زيت موبيل 5W-40","زيت موبيل هيدروليك","سيكا ريب","تنر","معجون تشطيب — Finish Putty","بودرة السيليكا","زيت محركات فالفولين","طلاء هارد توب","معجون سيتوكس إتش","أنتي سول — Antisol","زيت محركات","زيت موبيل 68 هيدروليك","دهان مائي JOTUN Fenomastic 5422","برايمر","X-Form-WB"];
const esc=s=>typeof window.esc==="function"?window.esc(String(s??"")):String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function script(src){return new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("تعذّر تحميل مكتبة معالجة PDF"));document.head.appendChild(s)})}
async function deps(){
 if(!dbApi)dbApi=await window.claude.use("db");
 if(!assets)assets=await window.claude.use("assets");
 if(!window.PDFLib)await script("https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js");
 if(!window.pdfjsLib)await script("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
 if(!window.JSZip)await script("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
 PDFLib=window.PDFLib;pdfjs=window.pdfjsLib;JSZip=window.JSZip;
 pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}
function isAllowed(){try{return typeof myAccess==="function"&&myAccess()?.role==="admin"}catch(e){return false}}
async function openDeleteRecords(){
 if(!isAllowed()){toast("حذف السجلات متاح للأدمن فقط");return}
 try{
  await deps();
  const rows=await new Promise((resolve,reject)=>{let done=false,unsub;unsub=dbApi.collection("records").onSnapshot(s=>{if(done)return;done=true;unsub?.();resolve((s.docs||[]).map(d=>({id:d.id,...d.data()})))},reject);setTimeout(()=>{if(!done){done=true;unsub?.();reject(new Error("انتهت مهلة قراءة السجلات"))}},12000)});
  rows.sort((a,b)=>String(b.date||b.createdAt||"").localeCompare(String(a.date||a.createdAt||"")));
  if(!rows.length){toast("لا توجد سجلات");return}
  const label=r=>[r.form||"بدون كود",r.f?.materialName||r.f?.title||r.f?.name||r.f?.subject||"",r.date||""].filter(Boolean).join(" · ");
  openSheet("تحديد السجلات المراد حذفها",`
   <div class="banner">حدد السجلات المطلوبة فقط. لن يتم حذف أي سجل غير محدد. الحذف نهائي، وسيتم حذف مرفقات السجل المحدد بعد حذف السجل بنجاح.</div>
   <div class="field full"><label>بحث بالكود أو اسم السجل أو التاريخ</label><input id="hseDeleteSearch" type="search" placeholder="اكتب للبحث…"></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" class="btn sm" id="hseSelectVisible">تحديد الظاهر</button><button type="button" class="btn sm" id="hseClearSelected">إلغاء التحديد</button><b id="hseSelectedCount" class="muted" style="margin:auto 0">المحدد: 0</b></div>
   <div id="hseDeleteList" style="max-height:48vh;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px">
   ${rows.map((r,i)=>'<div class="li hse-delete-row" data-search="'+esc((label(r)+" "+r.id).toLowerCase())+'" style="display:flex;gap:9px;align-items:center;flex-wrap:wrap"><input type="checkbox" name="hseDeleteRecord" value="'+esc(r.id)+'" style="width:19px;height:19px;flex:0 0 19px"><span class="grow" style="min-width:150px"><b>'+esc(label(r)||("سجل "+(i+1)))+'</b><small class="muted" style="display:block;overflow-wrap:anywhere">'+esc(r.id)+'</small></span><button type="button" class="btn sm" data-record-view="'+esc(r.id)+'">👁 عرض</button><button type="button" class="btn sm primary" data-record-edit="'+esc(r.id)+'">✏ تعديل</button></div>').join("")}
   </div><div id="hseDeleteStatus" class="muted" style="margin-top:8px"></div>`,async(fd,form)=>{
    const ids=[...form.querySelectorAll('input[name="hseDeleteRecord"]:checked')].map(x=>x.value);
    if(!ids.length)return "حدد سجلًا واحدًا على الأقل";
    if(!confirm("تأكيد حذف "+ids.length+" سجل محدد؟ لا يمكن التراجع عن الحذف."))return "تم إلغاء الحذف";
    const btn=form.querySelector('button[type="submit"]');if(btn)btn.disabled=true;
    let removed=0,failed=0,files=0;
    for(const id of ids){
     const rec=rows.find(x=>x.id===id);if(!rec)continue;
     try{
      await dbApi.doc("records/"+id).delete();removed++;
      for(const a of (rec.att||[])){if(a?.a){try{await assets.delete(a.a);files++}catch(e){console.warn("record attachment cleanup",id,e)}}}
     }catch(e){failed++;console.error("record delete",id,e)}
    }
    toast("حذف "+removed+" سجل · مرفقات محذوفة "+files+" · تعذّر "+failed);
    return null;
   },"حذف المحدد");
  const form=$("shForm"),search=$("hseDeleteSearch"),list=$("hseDeleteList"),count=$("hseSelectedCount");
  const update=()=>{const chosen=list.querySelectorAll('input[name="hseDeleteRecord"]:checked').length;count.textContent="المحدد: "+chosen};
  const showRecord=(r)=>{
   const fields=Object.entries(r.f||{}).filter(([k,v])=>v!==undefined&&v!==null&&typeof v!=="object");
   const attachments=(r.att||[]).map((a,i)=>'<div class="li"><b>'+esc(a.name||("مرفق "+(i+1)))+'</b> <span class="muted">'+esc(a.type||"")+'</span></div>').join("");
   openSheet("معاينة السجل",'<div class="banner">بيانات السجل قبل الحذف</div><p><b>الكود:</b> '+esc(r.form||"—")+'</p><p><b>التاريخ:</b> '+esc(r.date||"—")+'</p>'+fields.map(([k,v])=>'<div class="li"><b>'+esc(k)+'</b>: '+esc(String(v))+'</div>').join("")+'<h3>المرفقات</h3>'+(attachments||'<p class="muted">لا توجد مرفقات</p>')+'<button type="button" class="btn primary" id="hsePreviewPdf">فتح ملف PDF الأصلي</button>',null,"إغلاق");
   const pdf=$("hsePreviewPdf");if(pdf)pdf.onclick=()=>{if(typeof window.printRecord==="function")window.printRecord(r.id);else toast("عارض PDF غير متاح")};
  };
  const editRecord=(r)=>{
   const fields=Object.entries(r.f||{}).filter(([k,v])=>v===null||["string","number","boolean"].includes(typeof v));
   const keyLabels={materialName:"اسم المادة",title:"العنوان",name:"الاسم",subject:"الموضوع",dept:"القسم",sourceName:"اسم الملف"};
   openSheet("تعديل بيانات السجل",'<div class="banner">عدّل البيانات المطلوبة ثم احفظ. لن يتم تغيير المرفقات أو الكود.</div><div class="field full"><label>التاريخ</label><input id="hseEditDate" type="date" value="'+esc(String(r.date||"").slice(0,10))+'"></div>'+fields.map(([k,v])=>'<div class="field full"><label>'+esc(keyLabels[k]||k)+'</label><input data-edit-key="'+esc(k)+'" value="'+esc(String(v??""))+'"></div>').join(""),async(fd,form)=>{
    const nextF={...(r.f||{})};form.querySelectorAll("[data-edit-key]").forEach(el=>{const k=el.dataset.editKey,old=nextF[k];nextF[k]=typeof old==="number"?(Number(el.value)||0):typeof old==="boolean"?el.value==="true":el.value});
    const date=form.querySelector("#hseEditDate")?.value||r.date;
    try{await dbApi.doc("records/"+r.id).set({...r,f:nextF,date});Object.assign(r,{f:nextF,date});toast("تم تحديث السجل");return null}catch(e){console.error(e);return "تعذر حفظ التعديل: "+(e.message||e)}
   },"حفظ التعديلات");
  };
  list.addEventListener("click",ev=>{
   const view=ev.target.closest("[data-record-view]"),edit=ev.target.closest("[data-record-edit]");
   if(view){ev.preventDefault();ev.stopPropagation();const r=rows.find(x=>x.id===view.dataset.recordView);if(r)showRecord(r)}
   if(edit){ev.preventDefault();ev.stopPropagation();const r=rows.find(x=>x.id===edit.dataset.recordEdit);if(r)editRecord(r)}
  });
  list.addEventListener("change",update);
  search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();list.querySelectorAll(".hse-delete-row").forEach(el=>el.hidden=!!q&&!el.dataset.search.includes(q))});
  $("hseSelectVisible").onclick=()=>{list.querySelectorAll(".hse-delete-row").forEach(el=>{if(!el.hidden)el.querySelector("input").checked=true});update()};
  $("hseClearSelected").onclick=()=>{list.querySelectorAll('input[name="hseDeleteRecord"]').forEach(el=>el.checked=false);update()};
 }catch(e){console.error(e);toast("تعذّر تحميل قائمة السجلات: "+(e.message||e))}
}
function mount(){
 if(!isAllowed()){document.getElementById("hseImportActions")?.remove();return}
 let h=[...document.querySelectorAll("h1,h2,h3")].find(x=>/السجلات.*النماذج|النماذج.*السجلات|السجلات والتقارير|النماذج والسجلات والمأموريات/.test(x.textContent||""));
 if(!h)h=[...document.querySelectorAll("h1,h2,h3")].find(x=>/النماذج والسجلات/.test(x.textContent||""));
 if(!h)return;
 let wrap=$("hseImportActions");
 if(!wrap){wrap=document.createElement("div");wrap.id="hseImportActions";wrap.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px;direction:rtl;width:100%;box-sizing:border-box";h.insertAdjacentElement("afterend",wrap)}
 /* زر موحد بدل زري الاستيراد والحذف: يحتل مكان زر الحذف الحالي ويعرض الإجراءين */
 if(!$("hseRecordsManageBtn")){
  const b=document.createElement("button");b.id="hseRecordsManageBtn";b.type="button";b.className="btn danger";
  b.style.cssText="direction:rtl;display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box;white-space:normal;min-height:46px;padding:12px 16px;font-size:clamp(14px,2.2vw,20px)";
  b.textContent="⚙ إدارة السجلات";
  b.onclick=()=>{
   const existing=$("hseRecordsManageMenu");if(existing){existing.remove();return}
   const menu=document.createElement("div");menu.id="hseRecordsManageMenu";
   menu.style.cssText="display:flex;gap:8px;flex-wrap:wrap;width:100%;box-sizing:border-box;margin-top:8px;direction:rtl";
   const imp=document.createElement("button");imp.type="button";imp.className="btn primary";imp.textContent="📤 استيراد PDF مجمّع";
   imp.style.cssText="flex:1 1 180px;min-width:0;min-height:46px;white-space:normal";
   imp.onclick=()=>{menu.remove();openImport()};
   const del=document.createElement("button");del.type="button";del.className="btn danger";del.textContent="🗑 حذف سجلات محددة";
   del.style.cssText="flex:1 1 180px;min-width:0;min-height:46px;white-space:normal";
   del.onclick=()=>{menu.remove();openDeleteRecords()};
   menu.append(imp,del);b.insertAdjacentElement("afterend",menu);
  };
  wrap.appendChild(b);
 }
}
function cleanName(s){return String(s||"").replace(/[\\/:*?"<>|]/g," ").replace(/\s+/g," ").trim().slice(0,110)}
async function pageText(pdf,n){
 try{const p=await pdf.getPage(n),tc=await p.getTextContent();return tc.items.map(x=>x.str||"").join(" ").replace(/\s+/g," ").trim()}catch(e){return ""}
}
function guessName(t,n){
 const s=cleanName(t);
 if(!s)return "مادة رقم "+String(n).padStart(2,"0");
 const skip=/^(msds|safety data sheet|بيانات سلامة المواد|صفحة|page|F-HSE)/i;
 const parts=s.split(/\s{2,}|(?=\s(?:اسم المادة|اسم المنتج|product name)\s*[:：])/i).map(cleanName).filter(x=>x.length>2&&!skip.test(x));
 return (parts[0]||s).slice(0,90)||("مادة رقم "+n);
}
async function openImport(){
 if(!isAllowed()){toast("الاستيراد متاح للأدمن وأخصائي السلامة فقط");return}
 try{await deps()}catch(e){toast(e.message||"تعذّر تجهيز الاستيراد");return}
 prepared=null;
 openSheet("استيراد نماذج PDF مجمّعة",`
 <div class="banner">كل صفحة تتحول إلى PDF مستقل داخل تصنيف واحد. التصنيف والسجل المستهدف ثابتان: <b>${FORM_CODE} — ${FORM_CATEGORY}</b>. راجع أسماء المواد وعدّلها قبل التأكيد.</div>
 <div class="field full"><label>ملف PDF المجمع</label><input id="hseImportFile" type="file" accept="application/pdf,.pdf,.zip,application/zip"></div>
 <div id="hseImportPreview" class="muted" style="margin-top:10px">اختار ملف PDF مجمع أو ZIP يحتوي على ملفات PDF منفصلة.</div>
 <div id="hseImportNames" style="max-height:42vh;overflow:auto;margin-top:8px"></div>
 <div id="hseImportProgress" class="muted" style="margin-top:10px"></div>
 <div class="field full"><button class="btn" type="button" id="hseImportedList">عرض النماذج المستوردة سابقًا</button><div id="hseImportedListBox"></div><button class="btn danger" type="button" id="hseDeleteOldMSDS" style="margin-top:10px">تحديد سجلات للحذف</button><div class="muted">حدد أي سجلات من أي نموذج؛ لن يُحذف إلا ما تختاره بنفسك.</div></div>`,null,"تأكيد الرفع والتحويل");
 const f=$("hseImportFile"),preview=$("hseImportPreview"),names=$("hseImportNames");
 f.onchange=async()=>{
  const file=f.files?.[0];prepared=null;names.innerHTML="";
  if(!file){preview.textContent="اختار ملف PDF أو ZIP.";return}
  try{
   let entries=[];
   if(/\.zip$/i.test(file.name)||file.type==="application/zip"||file.type==="application/x-zip-compressed"){
    const zip=await JSZip.loadAsync(file);
    const pdfEntries=Object.values(zip.files).filter(x=>!x.dir&&/\.pdf$/i.test(x.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:"base"}));
    if(!pdfEntries.length)throw new Error("ملف ZIP لا يحتوي على ملفات PDF");
    for(let i=0;i<pdfEntries.length;i++){
     preview.textContent="قراءة الملف "+(i+1)+" من "+pdfEntries.length+"…";
     const bytes=await pdfEntries[i].async("uint8array"),d=await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false});
     if(d.getPageCount()!==1)throw new Error(pdfEntries[i].name+" يجب أن يحتوي على صفحة واحدة فقط");
     entries.push({bytes,name:pdfEntries[i].name});
    }
   }else{
    if(file.type!=="application/pdf"&&!/\.pdf$/i.test(file.name))throw new Error("اختار PDF أو ZIP يحتوي على ملفات PDF");
    const bytes=new Uint8Array(await file.arrayBuffer()),doc=await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false});
    const task=pdfjs.getDocument({data:bytes.slice()}),pdf=await task.promise,total=doc.getPageCount();
    if(total!==pdf.numPages)throw new Error("عدد الصفحات غير متطابق");
    for(let i=0;i<total;i++){const one=await PDFLib.PDFDocument.create(),[page]=await one.copyPages(doc,[i]);one.addPage(page);entries.push({bytes:await one.save(),name:file.name+" — صفحة "+(i+1)})}
   }
   const pageNames=[];
   for(let i=0;i<entries.length;i++){
    preview.textContent="قراءة أسماء المواد "+(i+1)+" من "+entries.length+"…";
    let txt="";try{const task=pdfjs.getDocument({data:entries[i].bytes.slice()});const pdf=await task.promise;txt=await pageText(pdf,1)}catch(e){}
    const match=entries[i].name.match(/MSDS[_ -]?(\d{1,2})\.pdf$/i);
    const known=match?KNOWN_MSDS_NAMES[Number(match[1])-1]:null;
    pageNames.push(known||guessName(txt,i+1));
   }
   prepared={file,entries,total:entries.length,pageNames};
   preview.textContent="تمت قراءة "+entries.length+" ملف PDF. كل ملف سيُحفظ كسجل مستقل. راجع الأسماء قبل التأكيد.";
   names.innerHTML=pageNames.map((v,i)=>'<div class="field full" style="margin:6px 0"><label>اسم المادة — ملف '+(i+1)+' ('+esc(entries[i].name)+')</label><input data-page-name="'+i+'" value="'+esc(v)+'"></div>').join("");
  }catch(e){preview.textContent="تعذرت قراءة الملف: "+(e.message||e)+". تأكد من سلامة ملفات PDF وعدم حمايتها بكلمة مرور."}
 };
 $("shForm")?.addEventListener("submit",async ev=>{
  if(!f.files?.[0])return;
  ev.preventDefault();ev.stopImmediatePropagation();
  if(!prepared||prepared.file!==f.files[0]){toast("اختار ملف PDF أو ZIP سليم وانتظر اكتمال المعاينة");return}
  const pageNames=[...names.querySelectorAll("[data-page-name]")].map((x,i)=>cleanName(x.value)||("مادة رقم "+(i+1)));
  if(pageNames.length!==prepared.total){toast("راجع أسماء جميع الصفحات");return}
  const progress=$("hseImportProgress"),btn=$("shForm")?.querySelector('button[type="submit"]');
  if(btn)btn.disabled=true;
  let saved=0,failed=0,errors=[];
  try{
   const batch="msds-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);
   progress.textContent="بدأ الرفع والحفظ: 0 من "+prepared.total;
   for(let i=0;i<prepared.total;i++){
    try{
     const blob=new Blob([prepared.entries[i].bytes],{type:"application/pdf"});
     const up=await assets.upload(blob,{type:"application/pdf"});
     if(!up?.id)throw new Error("خدمة الملفات لم تُرجع معرّف الملف");
     const title=FORM_CODE+" — "+FORM_CATEGORY+" — "+pageNames[i];
     await dbApi.collection("records").add({
      form:FORM_CODE,date:new Date().toISOString().slice(0,10),
      f:{dept:"HSE",materialName:pageNames[i],importCategory:FORM_CATEGORY,sourceName:prepared.entries[i].name,pageNumber:i+1,totalPages:prepared.total},
      rows:[],att:[{a:up.id,kind:"signed",type:"application/pdf",at:Date.now(),name:title}],
      importBatch:batch,importedPdfPage:true,importedAt:new Date().toISOString(),
      createdAt:Date.now(),createdBy:window.SBA?.profile?.id||""
     });
     saved++;
    }catch(e){failed++;errors.push("صفحة "+(i+1)+": "+(e.message||e))}
    progress.textContent="تم حفظ "+saved+" من "+prepared.total+" — فشل "+failed;
   }
   progress.innerHTML=(failed===0?"<b>✔ اكتمل الحفظ بنجاح.</b>":"<b>اكتمل التنفيذ مع وجود أخطاء.</b>")+"<br>نجح: "+saved+" · فشل: "+failed+"<br>التصنيف: "+FORM_CODE+" — "+esc(FORM_CATEGORY)+(errors.length?'<div style="color:#d99;margin-top:6px">'+errors.map(esc).join("<br>")+"</div>":"");
   toast(failed?"تم حفظ "+saved+" مع فشل "+failed:"تم حفظ "+saved+" نموذج MSDS");
  }catch(e){console.error("MSDS PDF import",e);progress.textContent="فشل الاستيراد: "+(e.message||e);toast("الاستيراد لم يكتمل")}
  finally{if(btn)btn.disabled=false}
 },{capture:true});
 $("hseDeleteOldMSDS").onclick=()=>openDeleteRecords();
 $("hseImportedList").onclick=async()=>{
  const box=$("hseImportedListBox");box.textContent="جارٍ التحميل…";
  try{
   const snap=await new Promise((resolve,reject)=>{let done=false,unsub;unsub=dbApi.collection("records").onSnapshot(s=>{if(done)return;done=true;unsub?.();resolve((s.docs||[]).map(d=>({id:d.id,...d.data()})))},reject);setTimeout(()=>{if(!done){done=true;unsub?.();resolve([])}},5000)});
   const rows=snap.filter(x=>x.form===FORM_CODE&&x.importedPdfPage).sort((a,b)=>(b.importedAt||"").localeCompare(a.importedAt||""));
   box.innerHTML=rows.length?rows.map(x=>'<div class="li"><div class="grow"><b>'+esc(FORM_CODE+" — "+FORM_CATEGORY+" — "+(x.f?.materialName||"نموذج"))+'</b><div class="muted">صفحة '+esc(x.pageNumber||"")+' من '+esc(x.totalPages||"")+' · '+esc(x.sourceName||"")+'</div></div><a class="btn sm" href="'+esc("?go=rec&id="+x.id)+'" target="_blank" rel="noopener">افتح السجل</a></div>').join(""):'<p class="muted">لا توجد نماذج مستوردة لهذا التصنيف.</p>';
  }catch(e){box.textContent="تعذّر تحميل القائمة: "+(e.message||e)}
 };
}

/* أدوات خاصة بكل سجل MSDS داخل شاشة السجل */
async function addMSDSRecordTools(id){
 const r=((typeof S!=="undefined"&&S.records)||[]).find(x=>x.id===id);
 const act=document.querySelector("#pvRoot #pvAct")||document.querySelector("#pvAct");
 if(!r||r.form!==FORM_CODE||!act||act.querySelector("[data-msds-tools]"))return;
 const box=document.createElement("div");box.dataset.msdsTools="1";box.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;direction:rtl";
 const dl=document.createElement("button");dl.type="button";dl.className="btn primary";dl.textContent="⬇ تحميل نموذج PDF";dl.onclick=()=>window.printRecord?.(id);
 const up=document.createElement("button");up.type="button";up.className="btn";up.textContent="📎 إضافة PDF للسجل";
 const del=document.createElement("button");del.type="button";del.className="btn danger";del.textContent="🗑 حذف هذا السجل";
 box.append(dl,up,del);act.prepend(box);
 up.onclick=async()=>{
  if(!isAllowed()){toast("رفع المرفقات متاح للأدمن وأخصائي السلامة");return}
  const inp=document.createElement("input");inp.type="file";inp.accept="application/pdf,.pdf";inp.onchange=async()=>{
   const file=inp.files?.[0];if(!file)return;if(file.type!=="application/pdf"&&!/\.pdf$/i.test(file.name)){toast("اختار ملف PDF فقط");return}
   try{await deps();up.disabled=true;up.textContent="جارٍ رفع PDF…";
    const asset=await assets.upload(file,{type:"application/pdf"});if(!asset?.id)throw new Error("لم يتم استلام معرّف الملف");
    const cur=(window.S?.records||[]).find(x=>x.id===id)||r;
    const next={...cur,att:[...(cur.att||[]),{a:asset.id,kind:"signed",type:"application/pdf",at:Date.now(),name:file.name}]};
    await dbApi.doc("records/"+id).set(next);
    toast("تم إرفاق PDF بالسجل");box.remove();setTimeout(()=>window.printRecord?.(id),250);
   }catch(e){console.error(e);toast("فشل رفع PDF: "+(e.message||e))}
   finally{up.disabled=false;up.textContent="📎 إضافة PDF للسجل"}
  };inp.click();
 };
 del.onclick=async()=>{
  if(!isAllowed()){toast("حذف السجلات متاح للأدمن وأخصائي السلامة");return}
  if(!confirm("حذف سجل MSDS هذا وجميع مرفقاته؟ لا يمكن التراجع."))return;
  try{await deps();del.disabled=true;const cur=(window.S?.records||[]).find(x=>x.id===id)||r;
   for(const a of (cur.att||[])){if(a?.a){try{await assets.delete(a.a)}catch(e){console.warn(e)}}}
   await dbApi.doc("records/"+id).delete();toast("تم حذف السجل ومرفقاته");document.querySelector("#pvRoot .x, #pvRoot [data-close]")?.click();
  }catch(e){console.error(e);toast("تعذّر حذف السجل: "+(e.message||e));del.disabled=false}
 };
}
function installMSDSTools(){
 const orig=window.printRecord;if(typeof orig==="function"&&!orig.__msdsWrapped){
  const wrapped=async function(id){
   const rec=(window.S?.records||[]).find(x=>x.id===id);
   /* Imported pages must display the original attached PDF, not the blank form template. */
   if(rec?.form===FORM_CODE&&rec.importedPdfPage){
    try{
     const att=(rec.att||[]).find(x=>x?.a&&(/pdf/i.test(x.type||"")||/\.pdf$/i.test(x.name||"")));
     if(!att)throw new Error("ملف PDF الأصلي غير مرتبط بهذا السجل");
     const signed=window.SBA?.signed;
     if(typeof signed!=="function")throw new Error("خدمة عرض الملفات غير متاحة");
     const url=await signed(att.a);
     await deps();
     document.getElementById("hseOriginalPdfViewer")?.remove();
     const root=document.createElement("div");root.id="hseOriginalPdfViewer";
     root.style.cssText="position:fixed;inset:0;z-index:100000;background:#111;display:flex;flex-direction:column;padding:10px;gap:8px;direction:rtl";
     const bar=document.createElement("div");bar.style.cssText="display:flex;gap:8px;align-items:center;justify-content:space-between;color:white;flex-wrap:wrap;flex:0 0 auto";
     const label=document.createElement("b");label.textContent=rec.f?.materialName||"ملف PDF الأصلي";
     const close=document.createElement("button");close.className="btn danger";close.textContent="إغلاق";close.onclick=()=>root.remove();
     const open=document.createElement("a");open.className="btn primary";open.textContent="فتح / تحميل PDF الأصلي";open.href=url;open.target="_blank";open.rel="noopener";
     bar.append(label,open,close);
     const status=document.createElement("div");status.style.cssText="color:#ddd;padding:8px;text-align:center";status.textContent="جارٍ تحميل ملف PDF…";
     const pages=document.createElement("div");pages.style.cssText="flex:1;min-height:0;overflow:auto;background:#292929;border-radius:8px;padding:10px;display:flex;flex-direction:column;align-items:center;gap:12px";
     root.append(bar,status,pages);document.body.appendChild(root);
     try{
      const task=pdfjs.getDocument({url,withCredentials:false});
      const pdf=await task.promise;
      status.textContent="عدد الصفحات: "+pdf.numPages;
      for(let n=1;n<=pdf.numPages;n++){
       const page=await pdf.getPage(n),viewport=page.getViewport({scale:1.4});
       const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
       canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
       canvas.style.cssText="display:block;width:100%;height:auto;max-width:900px;background:white;box-shadow:0 2px 12px #0008";
       pages.appendChild(canvas);
       await page.render({canvasContext:ctx,viewport}).promise;
      }
     }catch(renderError){
      console.error("PDF.js render failed",renderError);
      status.textContent="تعذّر العرض داخل التطبيق. استخدم زر فتح / تحميل PDF الأصلي لعرضه خارج التطبيق.";
      const fallback=document.createElement("a");fallback.href=url;fallback.target="_blank";fallback.rel="noopener";fallback.className="btn primary";fallback.textContent="فتح الملف في المتصفح";pages.appendChild(fallback);
     }
     return;
    }catch(e){console.error("MSDS original PDF viewer",e);toast("تعذّر عرض الملف الأصلي: "+(e.message||e));return}
   }
   const v=await orig.apply(this,arguments);setTimeout(()=>addMSDSRecordTools(id),350);return v
  };
  wrapped.__msdsWrapped=true;window.printRecord=wrapped;
 }
}
const timer=setInterval(()=>{mount();installMSDSTools();if($("hseImportPagesBtn")){}},1200);setTimeout(()=>clearInterval(timer),60000);
})();

// Retry GitHub Pages deployment after Actions runner recovery.
