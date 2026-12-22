/* HSE v16.0.6 — desktop downloads, modal stacking, global site-user manager */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const escx=s=>typeof esc==="function"?esc(String(s??"")):String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const wait=ms=>new Promise(r=>setTimeout(r,ms));

  /* Every dialog opened over a form/preview must remain above both layers. */
  function liftLayers(){
    const styleId="hse-v1606-layer-fix";
    if(!$(styleId)){
      const st=document.createElement("style");st.id=styleId;
      st.textContent=`
        #overlayRoot{position:relative;z-index:10020!important}
        #overlayRoot .overlay,#ov{z-index:10021!important}
        #overlayRoot .sheet,#ov .sheet{position:relative;z-index:10022!important}
        #pvRoot{z-index:10000!important}
        #pvRoot .pvOverlay,#pvRoot .overlay{z-index:10001!important}
        #confirmRoot,#confirmOv,.confirm-overlay{z-index:10040!important}
        body> .overlay{z-index:10021!important}
        .toast{z-index:10080!important}
      `;
      document.head.appendChild(st);
    }
    const root=$("overlayRoot");
    if(root&&root.innerHTML){root.style.setProperty("z-index","10020","important");const ov=root.querySelector(".overlay");if(ov)ov.style.setProperty("z-index","10021","important");const sh=root.querySelector(".sheet");if(sh)sh.style.setProperty("z-index","10022","important")}
  }
  liftLayers();
  new MutationObserver(liftLayers).observe(document.body,{childList:true,subtree:true});

  /* Use a real browser download on Windows desktop/WebView first.
     The old bridge returned success even when the file never appeared in Downloads. */
  window.pgSaveBlob=async function(blob,filename){
    if(!blob||!blob.size){try{toast("الملف فاضي — مفيش حاجة تتنزّل");}catch(e){}return false}
    const name=String(filename||"download.bin").replace(/[\\/:*?"<>|]/g,"-");
    try{
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=name;a.rel="noopener";a.style.cssText="position:fixed;left:-10000px;top:0";
      document.body.appendChild(a);a.click();
      setTimeout(()=>{try{URL.revokeObjectURL(url)}catch(e){}try{a.remove()}catch(e){}},60000);
      await wait(250);
      try{toast("بدأ تنزيل "+name)}catch(e){}
      return true;
    }catch(err){
      console.error("browser download failed",err);
      try{const dl=await window.dlPort?.();if(dl?.save){await dl.save({filename:name,data:blob});toast("تم إرسال الملف للتنزيل");return true}}catch(e){console.error(e)}
      try{toast("التنزيل فشل — اسمح بتنزيل الملفات من إعدادات التطبيق");}catch(e){}
      return false;
    }
  };

  /* ZIP: count actual PDFs, check archive size, and don't announce success on failure. */
  window.pgZipPrintable=async function(list,base){
    if(!Array.isArray(list)||!list.length){toast("محددتش نماذج");return}
    if(!window.JSZip){
      pgProg("بيحمّل أداة الضغط…");
      try{await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js")}catch(e){}
    }
    if(!window.JSZip){toast("أداة ZIP مش متاحة — جرّب ملفات منفصلة");return}
    const zip=new JSZip(),used=new Map();let ok=0,fail=0,n=0;
    for(const p of list){
      pgProg(`بيجهّز ${++n} من ${list.length} — ${String(p.label||"نموذج").slice(0,42)}`);
      try{
        const fs=await pgDocBlobs(p,list.length>1,used);
        if(!fs?.length){fail++;continue}
        for(const f of fs){if(f?.blob?.size){zip.file(f.name,f.blob);ok++}else fail++}
      }catch(e){console.error("ZIP item",p,e);fail++}
    }
    if(!ok){pgProg("فشل تجهيز النماذج — لم يتم إنشاء ملف");toast("لم يتم تجهيز أي نموذج");return}
    pgProg(`بيضغط ${ok} ملف…`);
    try{
      const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:5}});
      if(!blob||blob.size<22)throw new Error("ملف ZIP غير صالح أو فارغ");
      const saved=await window.pgSaveBlob(blob,(typeof pgSafe==="function"?pgSafe(base||"نماذج"):(base||"نماذج"))+".zip");
      pgProg(saved?`✔ تم تجهيز ${ok} ملف PDF داخل ZIP${fail?` · ${fail} نموذج لم يكتمل`:""} — راجع مجلد التنزيلات`:"لم يبدأ التنزيل — لم يتم تأكيد الحفظ");
    }catch(e){console.error("ZIP export failed",e);pgProg("فشل ضغط أو تنزيل الملف — جرّب ملفات منفصلة");toast("فشل إنشاء ملف ZIP")}
  };

  /* Global admin shortcut + per-site membership manager.
     Removing a user here removes only that site's membership, not the login account or history. */
  function globalAdmin(){try{return typeof isGlobalAdmin==="function"&&isGlobalAdmin()}catch(e){return false}}
  function mountAdminButton(){
    const host=$("projectName");if(!host||!globalAdmin())return;
    if($("globalSiteUsersBtn"))return;
    const b=document.createElement("button");b.id="globalSiteUsersBtn";b.type="button";
    b.className="chipbtn";b.style.cssText="margin-inline-start:8px;color:var(--accent);font-weight:800";
    b.textContent="👥 إدارة مستخدمي المواقع";b.title="إضافة المستخدمين للمواقع أو إزالة عضويتهم";
    b.onclick=()=>window.siteUsersAdminSheet();
    host.insertAdjacentElement("afterend",b);
  }
  window.siteUsersAdminSheet=async function(){
    if(!globalAdmin()){toast("إدارة المواقع متاحة للمدير العام فقط");return}
    openSheet("👥 إدارة مستخدمي المواقع",'<div id="siteUsersAdminBody"><p class="muted">بيحمّل المواقع والمستخدمين…</p></div>',null,null);
    await renderSiteUsersAdmin();
  };
  async function renderSiteUsersAdmin(){
    const box=$("siteUsersAdminBody");if(!box)return;
    let sites=[],members=[],err="";
    try{
      const r=await window.SBA?.listSites?.();sites=Array.isArray(r)?r:[];
      const m=await window.SB.from("member_sites").select("user_id,site");if(m.error)throw m.error;members=m.data||[];
    }catch(e){err=e?.message||String(e)}
    if(err){box.innerHTML='<p class="msg">تعذّر تحميل إدارة المواقع: '+escx(err)+'</p>';return}
    const profiles=(S.profiles||[]).filter(p=>!p.disabled);
    if(!sites.length){box.innerHTML='<p class="muted">لا توجد مواقع مفعّلة.</p>';return}
    const current=(typeof window.SBA?.site==="function"&&window.SBA.site())||sites[0].id;
    const opt=sites.map(s=>'<option value="'+escx(s.id)+'" '+(s.id===current?'selected':'')+'>'+escx(s.name||s.id)+'</option>').join("");
    box.innerHTML=`
      <div class="banner">اختار الموقع ثم أضف مستخدمًا موجودًا أو أزل عضويته. الإزالة هنا لا تحذف الحساب ولا السجلات التاريخية.</div>
      <div class="form">
        <div class="field full"><label for="suaSite">الموقع</label><select id="suaSite">${opt}</select></div>
        <div class="field"><label for="suaUser">إضافة مستخدم موجود</label><select id="suaUser"><option value="">اختار المستخدم</option>${profiles.map(p=>'<option value="'+escx(p.user_id||p.id)+'">'+escx(p.name||p.username||p.user_id)+' · '+escx(p.username||"")+'</option>').join("")}</select></div>
        <div class="field" style="justify-content:end"><button type="button" class="btn primary" id="suaAdd">＋ إضافة للموقع</button></div>
        <div class="field full"><button type="button" class="btn" id="suaCreate">＋ إنشاء حساب مستخدم جديد</button></div>
      </div>
      <div id="suaList" class="list" style="margin-top:12px"></div>`;
    const draw=()=>{
      const sid=$("suaSite")?.value||current,assigned=new Set(members.filter(x=>x.site===sid).map(x=>x.user_id));
      const rows=profiles.filter(p=>assigned.has(p.user_id||p.id));
      const list=$("suaList");if(!list)return;
      list.innerHTML='<div class="head"><b class="grow">مستخدمو الموقع ('+rows.length+')</b></div>'+
        (rows.length?rows.map(p=>'<div class="li"><div class="grow"><div class="t">'+escx(p.name||p.username||p.user_id)+'</div><div class="s" dir="ltr">'+escx(p.username||"")+' · '+escx(p.role||"")+'</div></div><button type="button" class="btn sm danger" data-remove="'+escx(p.user_id||p.id)+'">إزالة من الموقع</button></div>').join(""):'<p class="muted">لا يوجد مستخدمون مضافون لهذا الموقع.</p>');
      list.querySelectorAll("[data-remove]").forEach(btn=>btn.onclick=async()=>{
        const uid=btn.dataset.remove;
        const p=profiles.find(x=>(x.user_id||x.id)===uid);
        confirmSheet("إزالة مستخدم من الموقع","سيُمنع "+(p?.username||"هذا المستخدم")+" من دخول الموقع المحدد. لن يُحذف حسابه أو بياناته.",async()=>{
          const q=await window.SB.from("member_sites").delete().eq("user_id",uid).eq("site",sid);
          if(q.error){toast(q.error.message||"فشلت الإزالة");return false}
          members=members.filter(x=>!(x.user_id===uid&&x.site===sid));toast("تمت إزالة العضوية");draw();if(typeof loadSiteMem==="function")loadSiteMem();return true;
        },"إزالة العضوية");
      });
    };
    $("suaSite").onchange=draw;draw();
    $("suaAdd").onclick=async()=>{
      const uid=$("suaUser")?.value,sid=$("suaSite")?.value;if(!uid){toast("اختار مستخدمًا أولًا");return}
      if(members.some(x=>x.user_id===uid&&x.site===sid)){toast("المستخدم مضاف بالفعل");return}
      const q=await window.SB.from("member_sites").insert({user_id:uid,site:sid});
      if(q.error){toast(q.error.message||"فشلت الإضافة");return}
      members.push({user_id:uid,site:sid});toast("تمت إضافة المستخدم للموقع");draw();if(typeof loadSiteMem==="function")loadSiteMem();
    };
    $("suaCreate").onclick=()=>{if(typeof userForm==="function"){userForm();setTimeout(()=>{const root=$("overlayRoot");if(root){const f=root.querySelector("#shForm");if(f)f.addEventListener("submit",()=>setTimeout(()=>{if($("overlayRoot")&&!$("overlayRoot").querySelector("#shForm"))window.siteUsersAdminSheet()},1200),{once:true})}},0)}else toast("نموذج إنشاء المستخدم غير متاح")};
  }
  const timer=setInterval(()=>{mountAdminButton();if($("globalSiteUsersBtn"))clearInterval(timer)},1200);
  setTimeout(()=>clearInterval(timer),30000);
  try{const _apply=window.applyRole;if(typeof _apply==="function")window.applyRole=function(){const r=_apply.apply(this,arguments);setTimeout(mountAdminButton,0);return r}}catch(e){}
})();
