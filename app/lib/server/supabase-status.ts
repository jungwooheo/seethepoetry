export interface SupabaseStatusInfo {
  mode: 'supabase-remote' | 'sqlite-rls-local';
  hasPublicUrl: boolean;
  hasAnonKey: boolean;
  hasServiceRoleKeyConfigured: boolean; // boolean만 반환, 실제 키 값은 절대 반환 금지
  tablesConfigured: string[];
  rlsPolicyFile: string;
}

export function getSupabaseIntegrationStatus(): SupabaseStatusInfo {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  const hasRemote = Boolean(url && !url.includes('dummy') && anon && !anon.includes('dummy'));

  return {
    mode: hasRemote ? 'supabase-remote' : 'sqlite-rls-local',
    hasPublicUrl: Boolean(url && !url.includes('dummy')),
    hasAnonKey: Boolean(anon && !anon.includes('dummy')),
    hasServiceRoleKeyConfigured: Boolean(serviceRole),
    tablesConfigured: ['teachers', 'poems', 'classes', 'activities', 'students', 'responses'],
    rlsPolicyFile: 'supabase/migrations/001_schema_and_rls.sql',
  };
}
