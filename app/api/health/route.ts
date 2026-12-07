import { connection } from 'next/server';
import { getDb } from '@/app/lib/server/db';
import { getSupabaseIntegrationStatus } from '@/app/lib/server/supabase-status';
import { isSupabaseServerEnabled, sbRequest } from '@/app/lib/server/supabase-rest';

export async function GET() {
  await connection();
  try {
    const supabase = getSupabaseIntegrationStatus();

    if (isSupabaseServerEnabled()) {
      let tablesReady = true;
      try {
        await sbRequest('teachers?select=id&limit=1');
      } catch {
        tablesReady = false;
      }
      return Response.json({
        ok: true,
        database: {
          engine: 'supabase-postgresql',
          foreignKeysEnabled: true,
          tableCount: tablesReady ? 6 : 0,
          tablesReady,
        },
        supabase,
      });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table'")
      .get() as { count: number };
    return Response.json({
      ok: true,
      database: {
        engine: 'node:sqlite',
        foreignKeysEnabled: true,
        tableCount: Number(row.count),
        tablesReady: Number(row.count) >= 6,
      },
      supabase,
    });
  } catch (err) {
    console.error('[Health check error]', err);
    return Response.json({ ok: false, message: '데이터베이스 상태 확인 실패' }, { status: 500 });
  }
}
