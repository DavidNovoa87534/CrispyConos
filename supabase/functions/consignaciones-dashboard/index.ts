import { corsHeaders, json } from '../_shared/cors.ts';
import { admin, requireOperator } from '../_shared/supabase.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    await requireOperator(req);
    const { search = '', from = '', to = '' } = await req.json().catch(() => ({}));

    // Este query solo alimenta la tabla. Los filtros nunca afectan las métricas.
    let historyQuery = admin
      .from('consignaciones')
      .select('*')
      .order('operation_at', { ascending: false, nullsFirst: false })
      .limit(300);
    if (search) historyQuery = historyQuery.or(`sender_name.ilike.%${search}%,bank_reference.ilike.%${search}%`);
    if (from) historyQuery = historyQuery.gte('operation_at', `${from}T00:00:00-05:00`);
    if (to) historyQuery = historyQuery.lte('operation_at', `${to}T23:59:59.999-05:00`);

    const [historyResult, statsResult, syncResult] = await Promise.all([
      historyQuery,
      admin.rpc('get_consignaciones_stats'),
      admin.from('consignaciones_sync_state').select('*').eq('id', true).single(),
    ]);
    if (historyResult.error) throw historyResult.error;
    if (statsResult.error) throw statsResult.error;
    if (syncResult.error && syncResult.error.code !== 'PGRST116') throw syncResult.error;

    const totals = statsResult.data?.[0] || {
      total_today: 0,
      total_month: 0,
      transfer_count: 0,
      latest_amount: null,
    };
    const sync = syncResult.data;

    return json({
      ok: true,
      transactions: historyResult.data || [],
      stats: {
        today: Number(totals.total_today || 0),
        month: Number(totals.total_month || 0),
        count: Number(totals.transfer_count || 0),
        latest: totals.latest_amount === null ? null : Number(totals.latest_amount),
      },
      sync: {
        status: sync?.last_error ? 'ERROR' : 'CONECTADO',
        lastSync: sync?.last_sync_at || null,
        lastError: sync?.last_error || null,
      },
    });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : 'Error del servicio' }, 401);
  }
});
