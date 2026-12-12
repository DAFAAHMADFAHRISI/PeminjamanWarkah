import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid or expired token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action, payload } = body;

    let result: unknown = null;

    switch (action) {
      case 'submit_request': {
        const { data, error } = await supabase.rpc('submit_loan_request', {
          p_document_ids: payload.documentIds,
          p_purpose: payload.purpose,
          p_necessity: payload.necessity,
          p_planned_return_date: payload.plannedReturnDate,
          p_additional_notes: payload.additionalNotes ?? null,
        });
        if (error) throw error;
        result = { request_id: data };
        break;
      }
      case 'approve_request': {
        const { data, error } = await supabase.rpc('approve_loan_request', {
          p_request_id: payload.requestId,
        });
        if (error) throw error;
        result = { transaction_id: data };
        break;
      }
      case 'reject_request': {
        const { error } = await supabase.rpc('reject_loan_request', {
          p_request_id: payload.requestId,
          p_reason: payload.reason,
        });
        if (error) throw error;
        result = { success: true };
        break;
      }
      case 'handover_transaction': {
        const { data, error } = await supabase.rpc('handover_loan_transaction', {
          p_transaction_id: payload.transactionId,
          p_notes: payload.notes ?? null,
        });
        if (error) throw error;
        result = { receipt_id: data };
        break;
      }
      case 'return_documents': {
        const { error } = await supabase.rpc('process_document_return', {
          p_transaction_id: payload.transactionId,
          p_returns: payload.returns,
        });
        if (error) throw error;
        result = { success: true };
        break;
      }
      default:
        return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
