'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/lib/i18n'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { createClient } from '@/lib/supabase'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'

export type TabelaAnuncio = 'boletos_servicos' | 'biblioteca_itens' | 'materiais_circulares' | 'jeira_projetos' | 'produtos'

/**
 * Controlo de administrador nas páginas de detalhe dos anúncios (Mercado, Banco
 * de Serviços, Biblioteca, Roteiro, Ajudadas): substituir as fotos de um anúncio
 * de outro utilizador. Não mostra nada a quem não é administrador.
 * `aoGuardar` recebe a lista final de fotos, para as páginas que guardam o
 * anúncio em estado local atualizarem o que mostram.
 */
export default function FotosAnuncioAdmin({
  tabela,
  id,
  titulo,
  fotos,
  aoGuardar,
}: {
  tabela: TabelaAnuncio
  id: string
  titulo: string
  fotos: string[]
  aoGuardar?: (fotos: string[]) => void
}) {
  const router = useRouter()
  const { t } = useLocale()
  const [ehAdmin, setEhAdmin] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [fotosExistentes, setFotosExistentes] = useState<string[]>(fotos)
  const [ficheirosNovos, setFicheirosNovos] = useState<File[]>([])
  const [aGuardar, setAGuardar] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    fetch('/api/admin/sou-admin')
      .then((r) => (r.ok ? r.json() : { admin: false }))
      .then((d) => setEhAdmin(!!d.admin))
      .catch(() => setEhAdmin(false))
  }, [])

  function abrir() {
    setFotosExistentes(fotos)
    setFicheirosNovos([])
    setMensagem('')
    setErro('')
    setAberto(true)
  }

  async function guardar() {
    setAGuardar(true)
    setMensagem('')
    setErro('')
    try {
      // As fotos novas vão direto do browser para o Storage (sem o limite de tamanho do servidor).
      let novas: string[] = []
      if (ficheirosNovos.length > 0) {
        const { data: dadosUser } = await createClient().auth.getUser()
        if (!dadosUser.user) {
          setErro(t('fotosadmin.erro'))
          setAGuardar(false)
          return
        }
        const envio = await enviarFotosPublicacao(ficheirosNovos, dadosUser.user.id)
        if ('erro' in envio) {
          setErro(envio.erro)
          setAGuardar(false)
          return
        }
        novas = envio.urls
      }

      const resposta = await fetch('/api/admin/alterar-fotos-anuncio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tabela, id, manter: fotosExistentes, novas }),
      })
      const dados = await resposta.json().catch(() => ({}))
      if (!resposta.ok) {
        setErro(`${dados.error || t('fotosadmin.erro')} (${resposta.status})`)
      } else {
        const finais: string[] = Array.isArray(dados.fotos) ? dados.fotos : []
        setFotosExistentes(finais)
        setFicheirosNovos([])
        setMensagem(t('fotosadmin.guardada'))
        setAberto(false)
        aoGuardar?.(finais)
        router.refresh()
      }
    } catch (e) {
      setErro(`${t('fotosadmin.erro')} ${e instanceof Error ? e.message : ''}`.trim())
    }
    setAGuardar(false)
  }

  if (!ehAdmin) return null

  return (
    <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--borda)' }}>
      {!aberto && (
        <button type="button" className="btn btn-secondary" onClick={abrir}>
          {t('fotosadmin.abrir')}
        </button>
      )}
      {aberto && (
        <div>
          <GestorFotosPublicacao
            fotosExistentes={fotosExistentes}
            onRemoverExistente={(url) => setFotosExistentes((atuais) => atuais.filter((u) => u !== url))}
            ficheirosNovos={ficheirosNovos}
            onChangeFicheirosNovos={setFicheirosNovos}
            pesquisaWeb={{ termoInicial: titulo }}
          />
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem' }}>
            <button type="button" className="btn btn-primary" disabled={aGuardar} onClick={guardar}>
              {aGuardar ? t('fotosadmin.aGuardar') : t('fotosadmin.guardar')}
            </button>
            <button type="button" className="btn btn-secondary" disabled={aGuardar} onClick={() => setAberto(false)}>
              {t('fotosadmin.cancelar')}
            </button>
          </div>
        </div>
      )}
      {mensagem && <p role="status" style={{ margin: '0.5rem 0 0' }}>{mensagem}</p>}
      {erro && <p role="alert" style={{ margin: '0.5rem 0 0', color: 'crimson' }}>{erro}</p>}
    </div>
  )
}
