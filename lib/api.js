// Cliente do Apps Script da planilha (apps-script/repertorio.gs). O código vai no corpo, nunca na URL.

export const isScriptUrl = (s) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test((s ?? '').trim());

export function createApi({ url, codigo, fetchFn }) {
  async function call(acao, extra = {}) {
    let body;
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        redirect: 'follow',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita a pré-checagem de CORS
        body: JSON.stringify({ codigo, acao, ...extra }),
      });
      body = JSON.parse(await res.text());
    } catch {
      throw new Error('SEM_INTERNET');
    }
    if (body.ok) return body;
    const err = new Error(body.erro === 'Código inválido' ? 'CODIGO' : String(body.erro));
    if (body.atuais) err.atuais = body.atuais;
    if (body.coluna) err.coluna = body.coluna;
    throw err;
  }
  return {
    listar: () => call('listar'),
    salvar: ({ id, titulo, campos }) => call('salvar', { id, titulo, campos }),
    criar: ({ campos }) => call('criar', { campos }),
  };
}
