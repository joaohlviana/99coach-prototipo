// Pagamentos (Stripe Connect, cobrança direta na conta do treinador, comissão de 5% como application fee).
// Modo real (produção) por decisão do dono em 13/11/2026. O ambiente da chave tem de ser o mesmo que o banco está usando:
// chave de teste com banco em modo real (ou o contrário) é recusada, para nunca misturar os dois.
// Ações (sempre com o usuário logado):
//   estado   -> situação da conta de recebimento do treinador
//   ativar   -> cria a conta do treinador no Stripe (se não existir) e devolve o link de cadastro do Stripe
//   checkout -> cria a página de pagamento do pedido aceito (o valor e a comissão vêm do banco, nunca do navegador)
//   renovacao -> o aluno desliga ou religa a renovação mensal do acompanhamento
//   reembolsar, garantia -> devolve o pagamento de um pedido (treinador; ou aluno em até 7 dias)
//   pro_estado, pro_assinar, pro_cancelar, pro_retomar -> assinatura Pro do treinador
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SITE = Deno.env.get("SITE_URL") ?? "https://www.99coach.com.br";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

function form(o: Record<string, unknown>, prefix = "", out: string[] = []): string[] {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === "object" ? form(x as Record<string, unknown>, `${key}[${i}]`, out) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(x))}`)));
    else if (typeof v === "object") form(v as Record<string, unknown>, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}
async function stripe(key: string, method: string, path: string, body?: Record<string, unknown>, opts: { account?: string; idem?: string } = {}) {
  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  if (opts.account) headers["Stripe-Account"] = opts.account;
  if (opts.idem) headers["Idempotency-Key"] = opts.idem;
  if (body) headers["Content-Type"] = "application/x-www-form-urlencoded";
  const r = await fetch(`https://api.stripe.com${path}`, { method, headers, body: body ? form(body).join("&") : undefined });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data: d as Record<string, any> };
}
const caps = (a: Record<string, any>) => a?.capabilities ?? {};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, motivo: "metodo" }, 405);
  const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ ok: false, motivo: "sem_sessao" }, 401);
  const body = await req.json().catch(() => ({}));
  const acao = String(body.acao ?? "");
  if (!key) return json({ ok: false, motivo: "pagamentos_nao_configurados" });
  const env = /^(sk|rk)_live_/.test(key) ? "live" : /^(sk|rk)_test_/.test(key) ? "sandbox" : "";
  if (!env) return json({ ok: false, motivo: "pagamentos_nao_configurados" });

  if (acao === "estado" || acao === "ativar") {
    const { data: t } = await db.rpc("srv_trainer_of", { p_user: user.id });
    if (!t?.trainer) return json({ ok: false, motivo: "sem_perfil_de_treinador" });
    if (t.env !== env) return json({ ok: false, motivo: "chave_de_outro_ambiente" });
    // conta criada em outro ambiente não serve: cria outra neste
    let account: string | null = t.account && t.accountEnv === env ? t.account : null;
    if (!account && acao === "estado") return json({ ok: true, real: env === "live", conta: false });
    if (!account) {
      const c = await stripe(key, "POST", "/v1/accounts", {
        country: "BR", email: user.email, business_profile: { name: t.name, product_description: "Treinamento físico e acompanhamento esportivo" },
        controller: { fees: { payer: "account" }, losses: { payments: "stripe" }, stripe_dashboard: { type: "full" } },
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { trainer: t.trainer },
      }, { idem: `conta:${env}:${t.trainer}` });
      if (!c.ok) return json({ ok: false, motivo: "stripe_recusou_conta", detalhe: c.data?.error?.code ?? c.status });
      account = c.data.id;
      // grava a conta assim que ela existe: se a consulta seguinte falhar, a próxima tentativa reaproveita esta conta
      await db.rpc("srv_set_payment_account", { p_trainer: t.trainer, p_account: account, p_charges: false, p_payouts: false, p_submitted: false, p_fees_payer: null, p_capabilities: {}, p_env: env });
    }
    const a = await stripe(key, "GET", `/v1/accounts/${account}`);
    if (!a.ok) return json({ ok: false, motivo: "conta_indisponivel" });
    await db.rpc("srv_set_payment_account", { p_trainer: t.trainer, p_account: account, p_charges: !!a.data.charges_enabled, p_payouts: !!a.data.payouts_enabled,
      p_submitted: !!a.data.details_submitted, p_fees_payer: a.data.controller?.fees?.payer ?? null, p_capabilities: caps(a.data), p_env: env });
    const estado = { ok: true, real: env === "live", conta: true, cobrancas: !!a.data.charges_enabled, repasses: !!a.data.payouts_enabled, cadastroEnviado: !!a.data.details_submitted,
      pendencias: (a.data.requirements?.currently_due ?? []).length, pix: caps(a.data).pix_payments === "active" };
    if (acao === "estado") return json(estado);
    const l = await stripe(key, "POST", "/v1/account_links", { account, type: "account_onboarding",
      refresh_url: `${SITE}/app#treinador-recebimentosreal`, return_url: `${SITE}/app#treinador-recebimentosreal` });
    if (!l.ok) return json({ ok: false, motivo: "link_indisponivel", detalhe: l.data?.error?.code ?? l.status });
    return json({ ...estado, url: l.data.url });
  }

  // a pessoa volta para o mesmo endereço em que estava (a sessão dela é daquele endereço); só endereços nossos
  const origem = req.headers.get("origin") ?? "";
  const base = /^https:\/\/(www\.)?99coach\.com(\.br)?$/.test(origem) || /^https:\/\/99coach-prototipo-39pr(-[a-z0-9-]+)?-joaohlvianas-projects\.vercel\.app$/.test(origem) ? origem : SITE;
  if (acao === "checkout") {
    const intent = String(body.intent ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(intent)) return json({ ok: false, motivo: "intencao_invalida" }, 400);
    const { data: c } = await db.rpc("srv_checkout_context", { p_intent: intent, p_buyer: user.id });
    if (!c) return json({ ok: false, motivo: "cobranca_nao_encontrada" }, 404);
    if (c.environment !== env) return json({ ok: false, motivo: "chave_de_outro_ambiente" });
    if (c.status !== "aguardando_pagamento" || c.orderStatus !== "aguardando_pagamento") return json({ ok: false, motivo: "cobranca_fechada", estado: c.orderStatus });
    if (!c.sellerAccount || !c.chargesEnabled) return json({ ok: false, motivo: "vendedor_sem_recebimento" });
    // uma cobrança tem uma única página de pagamento: nunca se cria a segunda (evita pagar duas vezes).
    // Página vencida fecha a cobrança pelo aviso do Stripe; o próximo "pagar" abre uma cobrança nova.
    if (c.session) {
      const s = await stripe(key, "GET", `/v1/checkout/sessions/${c.session}`, undefined, { account: c.sellerAccount });
      if (!s.ok) return json({ ok: false, motivo: "tente_de_novo" });
      if (s.data.status === "open" && s.data.url) return json({ ok: true, url: s.data.url });
      if (s.data.status === "complete") return json({ ok: false, motivo: "pagamento_em_confirmacao" });
      return json({ ok: false, motivo: "pagina_vencida" });
    }
    const methods = ((c.methods ?? []) as string[]).filter((m) => m === "card" || m === "boleto");
    // Pix só entra se o treinador ativou o Pix na conta dele do Stripe (a conta é dele; a plataforma só consegue conferir)
    const acc = await stripe(key, "GET", `/v1/accounts/${c.sellerAccount}`);
    const tipos = methods.length ? methods : ["card"];
    if (acc.ok && caps(acc.data).pix_payments === "active") tipos.push("pix");
    // acompanhamento mensal: assinatura no Stripe (renova todo mês até o aluno cancelar a renovação). Só cartão.
    // A página de pagamento vence com a reserva de vaga (30 minutos).
    const expira = Math.floor(Date.now() / 1000) + 31 * 60;
    if (c.recurring) {
      const sr = await stripe(key, "POST", "/v1/checkout/sessions", {
        mode: "subscription", client_reference_id: c.order, locale: "pt-BR", expires_at: expira,
        line_items: [{ quantity: 1, price_data: { currency: String(c.currency).toLowerCase(), unit_amount: c.amountCents, recurring: { interval: "month" }, product_data: { name: c.description } } }],
        payment_method_types: ["card"],
        subscription_data: { application_fee_percent: Number(c.feeBps) / 100, metadata: { intent, order: c.order } },
        metadata: { intent, order: c.order },
        success_url: c.direct ? `${base}/app#publico-comprado-${c.order}` : `${base}/app#aluno-hoje`, cancel_url: c.direct ? `${base}/app#publico-comprar-${c.slug}` : `${base}/app#aluno-hoje`,
      }, { account: c.sellerAccount, idem: `checkout-sub:${intent}` });
      if (!sr.ok || !sr.data.url) return json({ ok: false, motivo: "stripe_recusou_cobranca", detalhe: sr.data?.error?.code ?? sr.status });
      const att2 = await db.rpc("srv_attach_session", { p_intent: intent, p_session: sr.data.id });
      if (att2.error) return json({ ok: false, motivo: "nao_registrou_cobranca" }, 500);
      return json({ ok: true, url: sr.data.url, recorrente: true });
    }
    const s = await stripe(key, "POST", "/v1/checkout/sessions", {
      mode: "payment", client_reference_id: c.order, locale: "pt-BR", expires_at: expira,
      line_items: [{ quantity: 1, price_data: { currency: String(c.currency).toLowerCase(), unit_amount: c.amountCents, product_data: { name: c.description } } }],
      payment_method_types: tipos,
      payment_intent_data: { application_fee_amount: c.applicationFeeCents, metadata: { intent, order: c.order } },
      metadata: { intent, order: c.order },
      success_url: c.direct ? `${base}/app#publico-comprado-${c.order}` : `${base}/app#aluno-hoje`, cancel_url: c.direct ? `${base}/app#publico-comprar-${c.slug}` : `${base}/app#aluno-hoje`,
    }, { account: c.sellerAccount, idem: `checkout:${intent}` });
    if (!s.ok || !s.data.url) return json({ ok: false, motivo: "stripe_recusou_cobranca", detalhe: s.data?.error?.code ?? s.status });
    // sem registrar a sessão no pedido, o aviso de pagamento não seria reconhecido: melhor não cobrar
    const att = await db.rpc("srv_attach_session", { p_intent: intent, p_session: s.data.id });
    if (att.error) return json({ ok: false, motivo: "nao_registrou_cobranca" }, 500);
    return json({ ok: true, url: s.data.url });
  }
  // ---------- Renovação do acompanhamento: o aluno cancela ou religa a renovação (o acesso segue até o fim do período pago) ----------
  if (acao === "renovacao") {
    const id = String(body.assinatura ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, motivo: "assinatura_invalida" }, 400);
    const { data: x } = await db.rpc("srv_subscription_for", { p_id: id, p_user: user.id });
    if (!x || !x.sub) return json({ ok: false, motivo: "assinatura_nao_encontrada" }, 404);
    if (x.status === "encerrada") return json({ ok: false, motivo: "assinatura_encerrada" });
    const cancelar = body.cancelar !== false;
    const r = await stripe(key, "POST", `/v1/subscriptions/${x.sub}`, { cancel_at_period_end: cancelar }, { account: x.account });
    if (!r.ok) return json({ ok: false, motivo: "stripe_recusou" });
    await db.rpc("srv_set_cancel", { p_id: id, p_cancel: !!r.data.cancel_at_period_end });
    const end = r.data.current_period_end ?? r.data.items?.data?.[0]?.current_period_end ?? null;
    return json({ ok: true, cancelada: !!r.data.cancel_at_period_end, ate: end ? new Date(end * 1000).toISOString() : null });
  }
  // ---------- Reembolso ----------
  // reembolsar -> o treinador devolve o pagamento inteiro de um pedido seu
  // garantia   -> o aluno pede o dinheiro de volta em até 7 dias depois de pagar (garantia do plano), sem depender do treinador
  if (acao === "reembolsar" || acao === "garantia") {
    const pedido = String(body.pedido ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedido)) return json({ ok: false, motivo: "pedido_invalido" }, 400);
    const { data: o } = await db.from("orders").select("id, buyer_id, trainer_id, status, paid_at, charge_id, seller_account, environment, subscription_id").eq("id", pedido).maybeSingle();
    if (!o) return json({ ok: false, motivo: "pedido_nao_encontrado" }, 404);
    if (acao === "garantia") {
      if (o.buyer_id !== user.id) return json({ ok: false, motivo: "pedido_nao_encontrado" }, 404);
      if (!o.paid_at || Date.now() - new Date(o.paid_at).getTime() > 7 * 86400000) return json({ ok: false, motivo: "fora_da_garantia" });
    } else {
      const { data: t } = await db.rpc("srv_trainer_of", { p_user: user.id });
      if (!t?.trainer || t.trainer !== o.trainer_id) return json({ ok: false, motivo: "pedido_nao_encontrado" }, 404);
    }
    if (o.environment !== env) return json({ ok: false, motivo: "chave_de_outro_ambiente" });
    if (o.status === "estornado") return json({ ok: false, motivo: "ja_reembolsado" });
    if (o.status !== "pago" || !o.charge_id || !o.seller_account) return json({ ok: false, motivo: "sem_cobranca" });
    // a comissão da 99coach volta junto; a confirmação chega pelo aviso do Stripe, que atualiza o extrato
    const r = await stripe(key, "POST", "/v1/refunds", { charge: o.charge_id, refund_application_fee: true, reason: "requested_by_customer", metadata: { order: o.id, por: acao } },
      { account: o.seller_account, idem: `reembolso:${o.id}` });
    if (!r.ok) return json({ ok: false, motivo: r.data?.error?.code === "charge_already_refunded" ? "ja_reembolsado" : "stripe_recusou", detalhe: r.data?.error?.code ?? r.status });
    // plano mensal: devolver o dinheiro também desliga a assinatura, para não cobrar de novo no mês seguinte
    let assinatura = "";
    if (o.subscription_id) {
      const { data: cs } = await db.from("coaching_subscriptions").select("provider_sub, status").eq("id", o.subscription_id).maybeSingle();
      if (cs?.provider_sub && cs.status !== "encerrada") {
        let d = await stripe(key, "DELETE", `/v1/subscriptions/${cs.provider_sub}`, undefined, { account: o.seller_account });
        if (!d.ok && d.data?.error?.code !== "resource_missing") d = await stripe(key, "DELETE", `/v1/subscriptions/${cs.provider_sub}`, undefined, { account: o.seller_account });
        assinatura = d.ok || d.data?.error?.code === "resource_missing" ? "encerrada" : "pendente";
        if (assinatura === "pendente") console.error("assinatura não encerrada após reembolso", o.id);
      }
    }
    return json({ ok: true, situacao: r.data.status, assinatura });
  }

  // ---------- Assinatura Pro (cobrança da 99coach ao treinador; separada do que ele recebe dos alunos) ----------
  // pro_estado  -> situação da assinatura, conferida no Stripe e gravada no banco
  // pro_assinar -> página de pagamento da assinatura (mensal R$ 99 ou anual R$ 990), com 7 dias de teste na primeira vez
  // pro_cancelar / pro_retomar -> desliga ou religa a renovação; o Pro vale até o fim do período já pago
  if (acao.startsWith("pro_")) {
    const { data: t } = await db.rpc("srv_subscription_of", { p_user: user.id });
    if (!t?.trainer) return json({ ok: false, motivo: "sem_perfil_de_treinador" });
    if (t.env !== env) return json({ ok: false, motivo: "chave_de_outro_ambiente" });
    const mine = t.subEnv === env;
    let customer: string | null = mine ? t.customer : null;
    const sync = async (sub: Record<string, any> | null) => {
      if (!sub) return null;
      const it = sub.items?.data?.[0] ?? {};
      const end = sub.current_period_end ?? it.current_period_end ?? null;
      const { error } = await db.rpc("srv_set_subscription", { p_trainer: t.trainer, p_env: env, p_customer: customer, p_subscription: sub.id, p_status: sub.status,
        p_interval: it.price?.recurring?.interval ?? it.plan?.interval ?? null, p_trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        p_period_end: end ? new Date(end * 1000).toISOString() : null, p_cancel_at_end: !!sub.cancel_at_period_end });
      if (error) return null;
      return { ok: true, real: env === "live", plano: ["trialing", "active", "past_due"].includes(sub.status) ? "pro" : "essencial", status: sub.status,
        ciclo: it.price?.recurring?.interval ?? null, testeAte: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        periodoAte: end ? new Date(end * 1000).toISOString() : null, cancelaNoFim: !!sub.cancel_at_period_end };
    };
    // a assinatura mais recente deste cliente no Stripe é a verdade
    const atual = async () => {
      if (!customer) return null;
      const l = await stripe(key, "GET", `/v1/subscriptions?customer=${customer}&status=all&limit=3`);
      if (!l.ok) return undefined;
      const subs = (l.data.data ?? []) as Record<string, any>[];
      return subs.find((x) => ["trialing", "active", "past_due"].includes(x.status)) ?? subs[0] ?? null;
    };

    if (acao === "pro_estado") {
      const sub = await atual();
      if (sub === undefined) return json({ ok: false, motivo: "tente_de_novo" });
      if (!sub) return json({ ok: true, real: env === "live", plano: "essencial", status: null, jaTeveTeste: false });
      const r = await sync(sub);
      return r ? json(r) : json({ ok: false, motivo: "banco_recusou" }, 500);
    }

    if (acao === "pro_assinar") {
      const ciclo = body.ciclo === "year" ? "year" : "month";
      const sub = await atual();
      if (sub === undefined) return json({ ok: false, motivo: "tente_de_novo" });
      if (sub && ["trialing", "active", "past_due"].includes(sub.status)) { await sync(sub); return json({ ok: false, motivo: "ja_assinante" }); }
      if (!customer) {
        const c = await stripe(key, "POST", "/v1/customers", { email: user.email, name: t.name, metadata: { trainer: t.trainer } }, { idem: `cliente-pro:${env}:${t.trainer}` });
        if (!c.ok) return json({ ok: false, motivo: "stripe_recusou", detalhe: c.data?.error?.code ?? c.status });
        customer = c.data.id;
        const { error } = await db.rpc("srv_set_subscription", { p_trainer: t.trainer, p_env: env, p_customer: customer, p_subscription: null, p_status: null, p_interval: null, p_trial_end: null, p_period_end: null, p_cancel_at_end: false });
        if (error) return json({ ok: false, motivo: "banco_recusou" }, 500);
      }
      const s = await stripe(key, "POST", "/v1/checkout/sessions", {
        mode: "subscription", customer, locale: "pt-BR", client_reference_id: t.trainer,
        line_items: [{ quantity: 1, price_data: { currency: "brl", unit_amount: ciclo === "year" ? 99000 : 9900, recurring: { interval: ciclo }, product_data: { name: "99coach Pro" } } }],
        // teste de 7 dias só para quem nunca assinou
        subscription_data: { metadata: { trainer: t.trainer }, ...(sub ? {} : { trial_period_days: 7 }) },
        metadata: { trainer: t.trainer, produto: "pro" },
        success_url: `${SITE}/app#treinador-assinatura`, cancel_url: `${SITE}/app#treinador-assinatura`,
      });
      if (!s.ok || !s.data.url) return json({ ok: false, motivo: "stripe_recusou", detalhe: s.data?.error?.code ?? s.status });
      return json({ ok: true, url: s.data.url });
    }

    if (acao === "pro_cancelar" || acao === "pro_retomar") {
      const sub = await atual();
      if (sub === undefined) return json({ ok: false, motivo: "tente_de_novo" });
      if (!sub || !["trialing", "active", "past_due"].includes(sub.status)) return json({ ok: false, motivo: "sem_assinatura" });
      const u2 = await stripe(key, "POST", `/v1/subscriptions/${sub.id}`, { cancel_at_period_end: acao === "pro_cancelar" });
      if (!u2.ok) return json({ ok: false, motivo: "stripe_recusou", detalhe: u2.data?.error?.code ?? u2.status });
      const r = await sync(u2.data);
      return r ? json(r) : json({ ok: false, motivo: "banco_recusou" }, 500);
    }
  }

  return json({ ok: false, motivo: "acao_desconhecida" }, 400);
});
