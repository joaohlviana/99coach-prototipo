// Gera a miniatura (até 400 px, JPEG) de cada foto do bucket trainer-photos e grava em mini/<mesmo caminho>.
// As listas do site mostram a miniatura; o perfil continua com a foto original.
// Quem chama é o agendador deste banco (pg_cron + pg_net), com o segredo no cabeçalho x-mini-token
// (guardado em private.mini_cfg). Cada chamada faz poucas fotos; o corpo { "salto": n } pula n fotos da fila,
// para várias chamadas trabalharem ao mesmo tempo sem repetir.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { decode, Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const BUCKET = "trainer-photos";
// poucas fotos por chamada: a função tem limite de processamento, e uma foto pesada derruba a chamada inteira
const LADO = 400, QUALIDADE = 72, POR_CHAMADA = 3, PRAZO_MS = 12_000, MAX_BYTES = 3_000_000;

// orientação gravada pela câmera (EXIF): 1 normal, 3 de cabeça para baixo, 6 e 8 deitada. Sem isso a miniatura sai deitada.
export function orientacao(b: Uint8Array): number {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return 1;
    const marca = b[i + 1], tam = (b[i + 2] << 8) | b[i + 3];
    if (marca === 0xda || marca === 0xd9 || tam < 2) return 1;
    if (marca === 0xe1 && tam >= 16 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {
      const t = i + 10, fim = Math.min(b.length, i + 2 + tam);
      if (t + 8 > fim) return 1;
      const le = b[t] === 0x49;
      const u16 = (p: number) => (le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]);
      const u32 = (p: number) => (le ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0 : ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0);
      const ifd = t + u32(t + 4);
      if (ifd + 2 > fim) return 1;
      const n = u16(ifd);
      for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (e + 12 > fim) return 1; if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; } }
      return 1;
    }
    i += 2 + tam;
  }
  return 1;
}

export async function miniatura(buf: Uint8Array): Promise<{ jpg: Uint8Array; w: number; h: number }> {
  const img = await decode(buf);
  if (!(img instanceof Image)) throw new Error("formato sem suporte (animação)");
  const o = orientacao(buf);
  const f = LADO / Math.max(img.width, img.height);
  if (f < 1) img.resize(Math.max(1, Math.round(img.width * f)), Math.max(1, Math.round(img.height * f)));
  const fim = o === 3 || o === 4 ? img.rotate(180) : o === 6 || o === 5 ? quarto(img, true) : o === 8 || o === 7 ? quarto(img, false) : img;
  return { jpg: await fim.encodeJPEG(QUALIDADE), w: fim.width, h: fim.height };
}

// gira um quarto de volta copiando ponto a ponto (o rotate() da biblioteca não devolve a imagem exata em 90°)
function quarto(src: Image, horario: boolean): Image {
  const w = src.width, h = src.height, out = new Image(h, w), a = src.bitmap, b = out.bitmap;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = horario ? h - 1 - y : y, ny = horario ? x : w - 1 - x, i = (y * w + x) * 4, j = (ny * h + nx) * 4;
    b[j] = a[i]; b[j + 1] = a[i + 1]; b[j + 2] = a[i + 2]; b[j + 3] = a[i + 3];
  }
  return out;
}

Deno.serve(async (req: Request) => {
  const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const ok = await sb.rpc("mini_token_ok", { p_token: req.headers.get("x-mini-token") ?? "" });
  if (ok.error || ok.data !== true) return json({ erro: "não autorizado" }, 401);

  const t0 = Date.now();
  // várias chamadas rodam ao mesmo tempo: cada uma pula um trecho diferente da fila para não repetir foto
  let salto = 0; try { salto = Math.max(0, Math.min(500, Number((await req.json())?.salto) || 0)); } catch { salto = 0; }
  const { data, error } = await sb.rpc("mini_pendentes", { p_limit: POR_CHAMADA, p_salto: salto });
  if (error) return json({ erro: error.message }, 500);
  const nomes = (data ?? []) as string[];
  let feitas = 0, falhas = 0, antes = 0, depois = 0;
  for (const nome of nomes) {
    if (Date.now() - t0 > PRAZO_MS) break;
    try {
      const d = await sb.storage.from(BUCKET).download(nome);
      if (d.error || !d.data) throw new Error(d.error?.message ?? "sem arquivo");
      const buf = new Uint8Array(await d.data.arrayBuffer());
      if (buf.byteLength < 200 || buf.byteLength > MAX_BYTES) throw new Error("tamanho fora do limite: " + buf.byteLength);
      const m = await miniatura(buf);
      const up = await sb.storage.from(BUCKET).upload("mini/" + nome, m.jpg, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
      if (up.error) throw new Error(up.error.message);
      feitas++; antes += buf.byteLength; depois += m.jpg.byteLength;
    } catch (e) {
      falhas++;
      await sb.rpc("mini_falhou", { p_name: nome, p_erro: String((e as Error)?.message ?? e).slice(0, 200) });
    }
  }
  return json({ pedidas: nomes.length, feitas, falhas, bytes_antes: antes, bytes_depois: depois, ms: Date.now() - t0 });
});
