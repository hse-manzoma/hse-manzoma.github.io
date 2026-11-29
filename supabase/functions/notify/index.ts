// Supabase Edge Function: notify  (Web Push بدرجة استعجال عالية + TTL)
// ⚠️ قبل ما ترفعها: انسخ الـ function الحالية (Dashboard → Edge Functions → notify → Code) واحفظها كنسخة احتياطية،
// وقارن إن كل action عندك (مثلاً التذكيرات اليومية) موجودة هنا.
// Secrets المطلوبة (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (مثلاً mailto:you@example.com), CRON_SECRET
// SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY و SUPABASE_ANON_KEY بتتحقن تلقائياً.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const PUB = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com", PUB, Deno.env.get("VAPID_PRIVATE_KEY") ?? "");

const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);
const safeUrl = (u: unknown) => { const s = String(u ?? ""); return /^(\?|\/|#)/.test(s) ? s.slice(0, 300) : "./"; };

async function sendTo(subs: any[], p: { title: string; body: string; url: string; urgency?: string; ttl?: number; tag?: string }) {
  const payload = JSON.stringify({ title: clip(p.title, 120), body: clip(p.body, 300), url: safeUrl(p.url), tag: p.tag, urgent: true });
  const opts = {
    TTL: Math.min(Math.max(Number(p.ttl) || 86400, 60), 2419200),         // لحد 28 يوم
    urgency: (["very-low", "low", "normal", "high"].includes(String(p.urgency)) ? p.urgency : "high") as any, // high = يصحّي الجهاز (FCM priority high)
    topic: p.tag ? clip(p.tag, 32).replace(/[^A-Za-z0-9_-]/g, "") || undefined : undefined,
  };
  let sent = 0, gone: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification(s.sub, payload, opts); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(s.endpoint); else console.error("push fail", e?.statusCode, e?.body); }
  }));
  if (gone.length) await admin.from("push_subs").delete().in("endpoint", gone);
  return { sent, removed: gone.length, total: subs.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const action = b?.action;

  if (action === "pubkey") return json({ pub: PUB });

  // النصوص الافتراضية للتنبيهات اليومية — نفس اللي في المنظومة
  const DREM: Record<string, [string, string]> = {
    morning:   ["صباح الخير 🌅", "سجّل حضورك وافتح جولة السلامة."],
    break:     ["☕ وقت البريك — روح ريّح وصلّي", "خد راحتك وصلّي، ورجّع نفسك."],
    end:       ["🕒 يومك قرب يخلص", "اقفل التصاريح المفتوحة وسجّل الانصراف."],
  };
  // أسماء قديمة
  const ALIAS: Record<string, string> = { noon: "break", afternoon: "end" };
  // 8.9.190: لو الأدمن عدّل النص من المنظومة (settings.dailyRem) بناخد تعديله
  async function dremText(slotRaw: string) {
    const slot = ALIAS[slotRaw] ?? slotRaw;
    let t = DREM[slot] ?? DREM.morning;
    let on = true, fri = false;
    try {
      const { data } = await admin.from("docs").select("data").eq("col", "settings").eq("id", "main").limit(1);
      const d = (data?.[0] as any)?.data?.dailyRem?.[slot];
      if (d) {
        if (d.title) t = [String(d.title), String(d.body ?? t[1])];
        else if (d.body) t = [t[0], String(d.body)];
        if (d.on === false) on = false;
        if (d.fri === true) fri = true;
      }
    } catch (_e) { /* الافتراضي */ }
    return { slot, title: t[0], body: t[1], on, fri };
  }

  // 8.9.191: السر بيتولد ويتخزن في قاعدة البيانات (cron_cfg) — فمفيش سر بيتكتب باليد.
  // لسه بيقبل CRON_SECRET كـ env لو حد مظبطه بالطريقة القديمة.
  async function cronOk(req: Request) {
    const got = req.headers.get("x-cron-secret") ?? "";
    if (!got) return false;
    const env = Deno.env.get("CRON_SECRET");
    if (env && got === env) return true;
    try {
      const { data } = await admin.from("cron_cfg").select("v").eq("k", "cron_secret").limit(1);
      const db = (data?.[0] as any)?.v;
      return !!db && got === db;
    } catch (_e) { return false; }
  }

  // مجدول (cron) — بسر
  if (action === "remind") {
    if (!(await cronOk(req))) return json({ error: "forbidden" }, 403);
    const m = await dremText(String(b.slot ?? "morning"));
    if (!m.on) return json({ sent: 0, skipped: "off" });
    const wd = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "short" }).format(new Date());
    if (wd === "Fri" && !m.fri) return json({ sent: 0, skipped: "friday" });
    const { data } = await admin.from("push_subs").select("endpoint,sub");
    return json(await sendTo(data ?? [], { title: m.title, body: m.body, url: "./", ttl: 3600, urgency: "high", tag: "daily-" + clip(m.slot, 10) }));
  }

  // المنظومة بتسأل عن نص السلوت وهي مفتوحة
  if (action === "msg") {
    const m = await dremText(String(b.slot ?? "morning"));
    return json({ title: m.title, body: m.body, url: "./" });
  }

  // باقي الـ actions محتاجة مستخدم مسجّل دخول
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!).auth.getUser(jwt);
  const uid = u?.user?.id;
  if (!uid) return json({ error: "unauthorized" }, 401);

  const { data: prof } = await admin.from("profiles").select("disabled").eq("user_id", uid).maybeSingle();
  if (!prof || prof.disabled) return json({ error: "forbidden" }, 403);

  if (action === "test") {
    const { data } = await admin.from("push_subs").select("endpoint,sub").eq("user_id", uid);
    return json(await sendTo(data ?? [], { title: "تجربة التنبيه 🔔", body: "لو وصلك ده والجهاز نايم، الإعداد سليم", url: "./", tag: "test" }));
  }

  if (action === "send") {
    const to: string[] = Array.isArray(b.to) ? b.to.filter((x: unknown) => typeof x === "string").slice(0, 200) : [];
    if (!to.length) return json({ sent: 0, total: 0 });
    const { data } = await admin.from("push_subs").select("endpoint,sub").in("user_id", to);
    return json(await sendTo(data ?? [], { title: b.title, body: b.body, url: b.url, urgency: b.urgency, ttl: b.ttl, tag: b.tag }));
  }
  return json({ error: "unknown_action" }, 400);
});
