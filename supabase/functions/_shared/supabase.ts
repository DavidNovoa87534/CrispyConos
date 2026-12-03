import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const legacyServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
function getServiceKey() {
  if (legacyServiceKey) return legacyServiceKey;
  if (!secretKeys) return '';
  try {
    const keys = JSON.parse(secretKeys) as Record<string, string>;
    return keys.default || Object.values(keys).find(value => typeof value === 'string' && value.startsWith('sb_secret_')) || '';
  } catch {
    return '';
  }
}
const serviceKey = getServiceKey();
if (!serviceKey) throw new Error('La Edge Function no recibió una clave de servicio de Supabase');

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
