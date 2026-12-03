import { corsHeaders, json } from '../_shared/cors.ts';
import { admin, requireOperator } from '../_shared/supabase.ts';

const gmailBase = 'https://gmail.googleapis.com/gmail/v1/users/me';
const allowedSenders = () => (Deno.env.get('BANCOLOMBIA_ALLOWED_SENDERS') || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
const b64 = (value = '') => new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const header = (headers: Array<{name:string;value:string}> = [], wanted: string) => headers.find(x => x.name.toLowerCase() === wanted)?.value || '';
function content(part: any): string { return part?.body?.data ? b64(part.body.data) : (part?.parts || []).map(content).join('\n'); }
type IncomingPayment = { senderName:string; amount:number; accountLast4:string; paymentKey:string; operationAt:string; reference:string|null };
function parseBancolombiaIncomingPayment(raw: string): IncomingPayment | null {
  const text = raw.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
  const accountName = (Deno.env.get('CRISPY_ACCOUNT_NAME') || 'CRISPY CONOS').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Se exige la frase de dinero RECIBIDO, el titular configurado, cuenta, llave, fecha y hora.
  // Correos enviados, rechazados o informativos no cumplen este patrón y se descartan.
  const pattern = new RegExp(`Bancolombia:\\s*${accountName}\\s*,\\s*recibiste un pago de\\s+(.+?)\\s+por\\s+\\$\\s*([0-9,]+(?:\\.[0-9]{2})?)\\s+en tu cuenta\\s*\\*?([0-9]{4,})\\s+conectad[oa]\\s+a la llave\\s+([0-9]+)\\s+el\\s+(\\d{2})/(\\d{2})/(\\d{4})\\s+a las\\s+(\\d{1,2}):(\\d{2})`, 'i');
  const match = text.match(pattern); if (!match) return null;
  const [, senderName, amountText, accountLast4, paymentKey, day, month, year, hour, minute] = match;
  const amount = Number(amountText.replace(/,/g, ''));
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const operationAt = new Date(`${year}-${month}-${day}T${hour.padStart(2,'0')}:${minute}:00-05:00`);
  if (Number.isNaN(operationAt.getTime())) return null;
  const reference = text.match(/(?:referencia|transacci[oó]n|n[uú]mero)\s*[:#-]?\s*([A-Z0-9-]{5,})/i)?.[1] || null;
  return { senderName:senderName.trim(), amount, accountLast4, paymentKey, operationAt:operationAt.toISOString(), reference };
}
async function accessToken() {
  const secretName = Deno.env.get('GMAIL_REFRESH_TOKEN_VAULT_NAME') || 'gmail_refresh_token';
  const { data: refreshToken, error } = await admin.rpc('get_gmail_refresh_token', { vault_secret_name: secretName });
  if (error || !refreshToken) throw new Error('No se encontró el token de Gmail en Supabase Vault');
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID') || '';
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';
  if (!clientId || !clientSecret) throw new Error('Faltan las credenciales OAuth existentes de Google en los secretos de Supabase');
  const body = new URLSearchParams({ client_id:clientId, client_secret:clientSecret, refresh_token:refreshToken, grant_type:'refresh_token' });
  const response = await fetch('https://oauth2.googleapis.com/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body });
  const data = await response.json(); if (!response.ok || !data.access_token) throw new Error('No fue posible renovar el acceso a Gmail');
  return data.access_token as string;
}
async function gmail(path: string, token: string) { const response = await fetch(`${gmailBase}${path}`, { headers:{Authorization:`Bearer ${token}`} }); const data = await response.json(); if (!response.ok) throw new Error(data.error?.message || 'Error consultando Gmail'); return data; }

async function requireOperatorOrCron(req: Request) {
  const cronSecret = Deno.env.get('CRON_SYNC_SECRET');
  if (cronSecret && req.headers.get('x-cron-secret') === cronSecret) return;
  await requireOperator(req);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers:corsHeaders });
  try {
    await requireOperatorOrCron(req);
    const allowed = allowedSenders(); if (!allowed.length) throw new Error('Falta configurar BANCOLOMBIA_ALLOWED_SENDERS en los secretos de la Function');
    const { data: state, error: stateError } = await admin.from('consignaciones_sync_state').select('last_sync_at').eq('id',true).single();
    if (stateError && stateError.code !== 'PGRST116') throw stateError;
    const after = Math.floor((state?.last_sync_at ? new Date(state.last_sync_at).getTime() : Date.now() - 1000*60*60*24*30) / 1000) - 300;
    const token = await accessToken(); const listed = await gmail(`/messages?q=${encodeURIComponent(`in:inbox after:${after}`)}&maxResults=100`, token);
    let inserted = 0;
    for (const item of listed.messages || []) {
      const message = await gmail(`/messages/${item.id}?format=full`, token);
      if ((message.labelIds || []).includes('SENT')) continue;
      const from = header(message.payload?.headers, 'from').toLowerCase();
      if (!allowed.some(address => from.includes(address))) continue;
      const text = `${header(message.payload?.headers,'subject')}\n${content(message.payload)}`;
      const payment = parseBancolombiaIncomingPayment(text); if (!payment) continue;
      const { error } = await admin.from('consignaciones').insert({ gmail_message_id:message.id, gmail_thread_id:message.threadId, bank_reference:payment.reference, sender_name:payment.senderName, amount_cop:payment.amount, recipient_account_last4:payment.accountLast4, payment_key:payment.paymentKey, operation_at:payment.operationAt, received_at:payment.operationAt, gmail_internal_date:new Date(Number(message.internalDate)).toISOString(), raw_from:from });
      if (!error) inserted++; else if (error.code !== '23505') throw error;
    }
    const { error: updateError } = await admin.from('consignaciones_sync_state').update({ last_sync_at:new Date().toISOString(), last_error:null, last_gmail_history_id:listed.historyId || null, updated_at:new Date().toISOString() }).eq('id',true);
    if (updateError) throw updateError;
    return json({ ok:true, inserted, syncedAt:new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error sincronizando consignaciones';
    await admin.from('consignaciones_sync_state').update({ last_error:message, updated_at:new Date().toISOString() }).eq('id',true);
    return json({ ok:false, error:message }, 400);
  }
});
