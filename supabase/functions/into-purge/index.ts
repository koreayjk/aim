// =============================================================
// into-purge — 캠프 여권 사본 자동 파기 (Supabase Edge Function)
//   매일 pg_cron(into-purge-files)이 호출합니다.
//   aim.into_purge_due() 가 고른 신청서의 여권 파일을 비공개 저장소(into-docs)에서 지우고
//   aim.into_purge_mark() 로 신청서·학생 기록에 파기 사실을 남깁니다.
//   지울 대상은 DB가 정하므로 누가 호출해도 기한이 지난 파일만 지워집니다.
// =============================================================
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { db: { schema: "aim" }, auth: { persistSession: false } },
);

Deno.serve(async () => {
  const { data, error } = await sb.rpc("into_purge_due");
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  const done: string[] = [], failed: string[] = [];
  for (const r of (data ?? []) as { id: string; paths: string[]; reason: string }[]) {
    const paths = (r.paths ?? []).filter((p) => /^(apply|esta)\//.test(p));
    if (paths.length) {
      const rm = await sb.storage.from("into-docs").remove(paths);
      if (rm.error) { failed.push(r.id); continue; }
    }
    const mk = await sb.rpc("into_purge_mark", { p_id: r.id, p_reason: r.reason });
    if (mk.error) failed.push(r.id); else done.push(r.id);
  }
  return Response.json({ ok: failed.length === 0, purged: done.length, failed: failed.length });
});
