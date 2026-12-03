import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const legacyServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
const serviceKey = legacyServiceKey || (secretKeys ? JSON.parse(secretKeys).default : '');

export const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

export async function requireOperator(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new Error('No autorizado');
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) throw new Error('Sesión inválida');
  const { data: operator } = await admin.from('crispy_operators').select('enabled').eq('user_id', user.id).maybeSingle();
  if (!operator?.enabled) throw new Error('Usuario no autorizado para Consignaciones');
  return user;
}
