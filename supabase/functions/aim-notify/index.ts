// =============================================================
// aim-notify — IM Genesis 관리자 이메일 알림 (Supabase Edge Function)
//   { type: "new",   id }  : 새 의뢰 접수 알림 (요청 1건당 1회)
//   { type: "daily" }      : 매일 아침 요약 (마감 지남/임박, 미배정, 계약 갱신, 미수금)
//   { type: "client", kind: "comment"|"item", id } : 고객 진행 페이지에서 댓글·자료가 올라옴 (58)
// 필요한 비밀값 (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY  (필수)   resend.com API 키
//   NOTIFY_TO       (선택)   받는 주소, 쉼표로 여러 개. 기본 admin@imamericagroup.com
//   NOTIFY_FROM     (선택)   보내는 주소. 기본 "IM Admin <onboarding@resend.dev>"
//                            (도메인 인증 전에는 Resend 가입 이메일로만 발송됨)
// =============================================================
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ADMIN = "https://im.imamericagroup.com/admin.html";
const TZ = "America/Chicago";
const CLOSED = ["완료", "취소", "보류"];

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { db: { schema: "aim" }, auth: { persistSession: false } },
);

function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
}
function addDays(d: string, n: number): string {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}
function money(n: unknown, cur?: string): string {
  const v = Number(n || 0);
  return cur === "USD" ? "$" + v.toLocaleString("en-US") : "₩" + v.toLocaleString("ko-KR");
}
// deno-lint-ignore no-explicit-any
function dueOf(r: any): string {
  const sd = r.stage_due || {};
  return (sd && sd[r.status]) || r.due_date || "";
}

async function claim(kind: string, ref: string): Promise<boolean> {
  const { error } = await sb.from("notify_log").insert({ kind, ref });
  return !error; // unique 충돌 = 이미 보냄
}
async function unclaim(kind: string, ref: string) {
  await sb.from("notify_log").delete().eq("kind", kind).eq("ref", ref);
}

async function send(subject: string, html: string, extraTo: string[] = []): Promise<{ ok: boolean; detail: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, detail: "RESEND_API_KEY 없음" };
  const to = [...new Set([...(Deno.env.get("NOTIFY_TO") || "admin@imamericagroup.com").split(","), ...extraTo].map((s) => s.trim()).filter(Boolean))];
  const from = Deno.env.get("NOTIFY_FROM") || "IM Admin <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
  });
  return { ok: res.ok, detail: res.ok ? "sent" : `${res.status} ${await res.text()}` };
}

function shell(title: string, body: string): string {
  return `<div style="font-family:-apple-system,Segoe UI,Apple SD Gothic Neo,Malgun Gothic,sans-serif;max-width:640px;margin:0 auto;color:#1b1b1d">
  <div style="background:#121212;color:#fff;border-radius:16px;padding:22px 24px">
    <span style="display:inline-block;border:3px solid #3fe3a0;color:#3fe3a0;border-radius:20px;padding:2px 9px;font-weight:800;font-size:12px">IM Genesis</span>
    <h2 style="margin:12px 0 0;font-size:20px">${esc(title)}</h2>
  </div>
  <div style="padding:18px 6px">${body}</div>
  <p style="color:#888;font-size:12px;padding:0 6px">IM Genesis 관리자 알림 · <a href="${ADMIN}" style="color:#b8327f">관리자 페이지 열기</a></p>
</div>`;
}
function row(k: string, v: unknown): string {
  return v ? `<tr><td style="padding:6px 10px;color:#777;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 10px">${esc(v)}</td></tr>` : "";
}
// deno-lint-ignore no-explicit-any
function list(title: string, items: any[], fmt: (x: any) => string): string {
  if (!items.length) return "";
  return `<h3 style="font-size:15px;margin:18px 0 8px">${esc(title)} <span style="color:#b8327f">${items.length}</span></h3>
    <ul style="margin:0;padding-left:18px;line-height:1.7">${items.map((x) => `<li>${fmt(x)}</li>`).join("")}</ul>`;
}

async function onNew(id: number) {
  const { data: r, error } = await sb.from("requests").select("*").eq("id", id).maybeSingle();
  if (error || !r) return { skipped: "not found" };
  if (Date.now() - new Date(r.created_at).getTime() > 24 * 3600 * 1000) return { skipped: "old" };
  if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "RESEND_API_KEY 없음" };
  if (!(await claim("new", String(id)))) return { skipped: "already sent" };
  const files = Array.isArray(r.attachments) ? r.attachments.length : 0;
  const body = `<table style="border-collapse:collapse;font-size:14px;width:100%">
    ${row("유형", r.request_type)}${row("사업부", r.dba === "@IM" ? "IM Genesis" : r.dba)}${row("단체/사업체", r.org_name)}${row("담당자", r.contact_name)}
    ${row("전화", r.phone)}${row("이메일", r.email)}${row("분야", r.field)}${row("희망 시기", r.timeline)}${row("예산", r.budget)}
    ${row("첨부파일", files ? files + "개" : "")}${row("상세", r.details)}${row("기타 요청", r.etc)}</table>
    <p style="margin-top:18px"><a href="${ADMIN}?req=${r.id}" style="background:#b8327f;color:#fff;text-decoration:none;padding:11px 20px;border-radius:30px;font-weight:600">의뢰 열기 →</a></p>`;
  const out = await send(`[IM Genesis] 새 의뢰 · ${r.org_name || "(이름 없음)"} (${r.request_type || "홈페이지"})`, shell("새 의뢰가 들어왔어요", body));
  if (!out.ok) await unclaim("new", String(id));
  return out;
}

async function onDaily() {
  const d = today();
  if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "RESEND_API_KEY 없음" };
  if (!(await claim("daily", d))) return { skipped: "already sent today" };
  const { data: reqs } = await sb.from("requests").select("*").is("deleted_at", null);
  const { data: cts } = await sb.from("contracts").select("*").eq("active", true);
  const { data: money } = await sb.from("request_money").select("*");   // 금액은 별도 테이블 (37)
  const mm: Record<number, any> = {};
  (money || []).forEach((m: any) => (mm[m.request_id] = m));
  const rows = (reqs || []).map((r: any) => ({ ...r, ...(mm[r.id] || { amount: null, paid: false, currency: "KRW" }) }));
  const open = rows.filter((r) => !CLOSED.includes(r.status || ""));
  const over = open.filter((r) => dueOf(r) && dueOf(r) < d).sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
  const soon = open.filter((r) => dueOf(r) && dueOf(r) >= d && dueOf(r) <= addDays(d, 3));
  const unassigned = open.filter((r) => !r.assignee && (r.status || "접수·견적") === "접수·견적");
  const unpaid = rows.filter((r) => r.status === "완료" && Number(r.amount) > 0 && !r.paid);
  const limit = addDays(d, 30);
  const renew = (cts || []).filter((c) => (c.renew_date && c.renew_date <= limit) || (c.domain_expiry && c.domain_expiry <= limit));
  if (!over.length && !soon.length && !unassigned.length && !renew.length && !unpaid.length) {
    return { skipped: "nothing to report" };
  }
  const link = (r: { id: number; org_name?: string }) => `<a href="${ADMIN}?req=${r.id}" style="color:#1b1b1d">${esc(r.org_name || "(이름 없음)")}</a>`;
  const body =
    list("⚠️ 마감 지남", over, (r) => `${link(r)} · ${esc(r.status)} · ${esc(dueOf(r))}${r.assignee ? " · " + esc(r.assignee) : ""}`) +
    list("⏰ 3일 안에 마감", soon, (r) => `${link(r)} · ${esc(r.status)} · ${esc(dueOf(r))}${r.assignee ? " · " + esc(r.assignee) : ""}`) +
    list("🙋 담당자 미지정 새 의뢰", unassigned, (r) => `${link(r)} · ${esc(r.request_type || "")} · ${esc(String(r.created_at).slice(0, 10))}`) +
    list("🔁 30일 안 갱신 · 도메인 만료", renew, (c) => `${esc(c.org_name)} · ${esc(c.kind)}${c.renew_date ? " · 갱신 " + esc(c.renew_date) : ""}${c.domain_expiry ? " · 도메인 " + esc(c.domain) + " " + esc(c.domain_expiry) : ""}${c.fee ? " · " + money(c.fee, c.currency) + "/" + esc(c.cycle) : ""}`) +
    list("💰 완료됐지만 잔금 미입금", unpaid, (r) => `${link(r)} · ${money(r.amount, r.currency)}`);
  const out = await send(`[IM Genesis] 오늘의 요약 · ${d} (지남 ${over.length} · 임박 ${soon.length} · 갱신 ${renew.length})`, shell(`오늘의 요약 · ${d}`, body));
  if (!out.ok) await unclaim("daily", d);
  return out;
}

// 고객 진행 페이지 활동 → 직원에게만 (고객에게는 알림 없음, 카톡으로 안내)
async function onClient(kind: string, id: number) {
  if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "RESEND_API_KEY 없음" };
  let reqId = 0, title = "", text = "", stage = "", files = 0, who = "고객", sub = "";
  if (kind === "comment") {
    const { data: c } = await sb.from("client_comments").select("*").eq("id", id).maybeSingle();
    if (!c || c.author !== "client") return { skipped: "not a client comment" };
    reqId = c.request_id; title = "고객 댓글"; text = c.body; stage = c.stage || ""; who = c.name || "고객";
    files = Array.isArray(c.files) ? c.files.length : 0;
  } else if (kind === "item") {
    const { data: i } = await sb.from("client_items").select("*").eq("id", id).maybeSingle();
    if (!i || !i.submitted_at) return { skipped: "not submitted" };
    reqId = i.request_id; title = `자료 제출 · ${i.title}`; text = i.answer || ""; stage = i.stage || "";
    files = Array.isArray(i.files) ? i.files.length : 0; sub = String(i.submitted_at);
  } else return { skipped: "unknown kind" };
  const ref = `${kind}:${id}${sub ? ":" + sub : ""}`;   // 같은 항목을 다시 제출하면 (제출 시각이 바뀌어) 새 알림
  if (!(await claim("client", ref))) return { skipped: "already sent" };
  const { data: r } = await sb.from("requests").select("id,org_name,assignee,request_type").eq("id", reqId).maybeSingle();
  if (!r) return { skipped: "request not found" };
  const extra: string[] = [];
  if (r.assignee) {
    const { data: st } = await sb.from("staff").select("email").eq("name", r.assignee).maybeSingle();
    if (st && st.email) extra.push(st.email);
  }
  const body = `<table style="border-collapse:collapse;font-size:14px;width:100%">
    ${row("프로젝트", r.org_name)}${row("단계", stage)}${row("보낸 사람", who)}${row("내용", text)}${row("첨부", files ? files + "개" : "")}</table>
    <p style="margin-top:18px"><a href="${ADMIN}?req=${r.id}" style="background:#2C4C8C;color:#fff;text-decoration:none;padding:11px 20px;border-radius:30px;font-weight:600">프로젝트 열기 →</a></p>`;
  const out = await send(`[IM Genesis] ${title} · ${r.org_name || "(이름 없음)"}`, shell(`${r.org_name || "프로젝트"} — ${title}`, body), extra);
  if (!out.ok) await unclaim("client", ref);
  return out;
}

Deno.serve(async (req: Request) => {
  try {
    const body = await req.json().catch(() => ({}));
    let out: unknown;
    if (body.type === "new" && Number(body.id)) out = await onNew(Number(body.id));
    else if (body.type === "daily") out = await onDaily();
    else if (body.type === "client" && Number(body.id)) out = await onClient(String(body.kind || ""), Number(body.id));
    else out = { error: "unknown type" };
    console.log(JSON.stringify({ type: body.type, id: body.id, out }));
    return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
