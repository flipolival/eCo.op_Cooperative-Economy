'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import type { PontoMapa } from '@/lib/supabase'
import DesenharRegiaoMapa from '@/components/DesenharRegiaoMapa'
import { useLocale } from '@/lib/i18n'
import RecortarFoto from '@/components/RecortarFoto'

export default function EditarPerfilPage() {
  const { t } = useLocale()
  return (
    <Suspense fallback={<p>{t('segmao.aCarregar')}</p>}>
      <EditarPerfilConteudo />
    </Suspense>
  )
}

function EditarPerfilConteudo() {
  const [cooperativasSugeridas, setCooperativasSugeridas] = useState<string[]>([])

  useEffect(() => {
    fetch('/api/cooperativas').then((r) => r.json()).then((d) => setCooperativasSugeridas(d.nomes || [])).catch(() => {})
  }, [])
  const { t } = useLocale()
  const [userId, setUserId] = useState<string | null>(null)
  const [nomeExibicao, setNomeExibicao] = useState('')
  const [localidade, setLocalidade] = useState('')
  const [tipo, setTipo] = useState('consumidor')
  const [tipoInicial, setTipoInicial] = useState('consumidor')
  const [nomeNegocio, setNomeNegocio] = useState('')
  const [telefone, setTelefone] = useState('')
  const [website, setWebsite] = useState('')
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [novaFoto, setNovaFoto] = useState<File | null>(null)
  const [previaFoto, setPreviaFoto] = useState<string | null>(null)
  const [ficheiroParaRecortar, setFicheiroParaRecortar] = useState<File | null>(null)
  const [regiao, setRegiao] = useState<PontoMapa[]>([])
  const [regiaoInicial, setRegiaoInicial] = useState<PontoMapa[] | null>(null)
  const [souCooperativa, setSouCooperativa] = useState(false)
  // Quem já é membro confirmado gere as cooperativas em "As minhas cooperativas" (pode ter várias).
  const [temCooperativaConfirmada, setTemCooperativaConfirmada] = useState(false)
  const [cooperativaNome, setCooperativaNome] = useState('')
  const [cooperativaNomeInicial, setCooperativaNomeInicial] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [aGuardar, setAGuardar] = useState(false)
  const [aEliminar, setAEliminar] = useState(false)
  const [passwordEliminar, setPasswordEliminar] = useState('')
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [produtorId, setProdutorId] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [novoEmail, setNovoEmail] = useState('')
  const [aGuardarEmail, setAGuardarEmail] = useState(false)
  const [mensagemEmail, setMensagemEmail] = useState<string | null>(null)
  const [erroEmail, setErroEmail] = useState<string | null>(null)
  const [novaPassword, setNovaPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [aGuardarPassword, setAGuardarPassword] = useState(false)
  const [mensagemPassword, setMensagemPassword] = useState<string | null>(null)
  const [erroPassword, setErroPassword] = useState<string | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  const tipoParam = searchParams.get('tipo')

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()

      if (!userData.user) {
        router.push('/login')
        return
      }

      setUserId(userData.user.id)
      setEmail(userData.user.email || '')
      setNovoEmail(userData.user.email || '')

      const { data: perfil } = await supabase
        .from('perfis')
        .select('*')
        .eq('user_id', userData.user.id)
        .maybeSingle()

      // O telefone privado vive numa tabela só legível pelo próprio.
      const { data: privados } = await supabase
        .from('perfis_privados')
        .select('telefone')
        .eq('user_id', userData.user.id)
        .maybeSingle()
      setTelefone(privados?.telefone || '')

      if (perfil) {
        setNomeExibicao(perfil.nome_exibicao)
        setLocalidade(perfil.localidade || '')
        setTipo(perfil.tipo)
        setTipoInicial(perfil.tipo)
        setFotoUrl(perfil.foto_url || null)
        setRegiaoInicial((perfil.regiao as PontoMapa[]) || null)
        setWebsite(perfil.website || '')
        setTemCooperativaConfirmada(!!perfil.cooperativa_confirmada)
        if (perfil.cooperativa_nome) {
          setSouCooperativa(true)
          setCooperativaNome(perfil.cooperativa_nome)
          setCooperativaNomeInicial(perfil.cooperativa_nome)
        }

        if (perfil.tipo === 'produtor') {
          const { data: produtor } = await supabase
            .from('produtores')
            .select('id, nome_negocio, localidade, telefone, regiao, foto_url')
            .eq('user_id', userData.user.id)
            .maybeSingle()
          if (produtor) {
            setProdutorId(produtor.id)
            setNomeNegocio(produtor.nome_negocio || '')
            setTelefone(produtor.telefone || '')
            if (produtor.localidade) setLocalidade(produtor.localidade)
            setRegiaoInicial((produtor.regiao as PontoMapa[]) || null)
            if (produtor.foto_url) setFotoUrl(produtor.foto_url)
          }
        }

        // Vindo de um link do tipo "?tipo=produtor" (ex: botão "Sou
        // produtor" da página inicial) — pré-seleciona o tipo de conta
        // pretendido, para poupar um clique.
        if (tipoParam && ['consumidor', 'produtor', 'negocio'].includes(tipoParam) && tipoParam !== perfil.tipo) {
          setTipo(tipoParam)
        }
      }
      setLoading(false)
    }
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) return

    setMensagem(null)
    setErro(null)

    const supabase = createClient()

    // Ao deixar de ser produtor/prestador, avisa se houver produtos
    // publicados ou encomendas por tratar — ao continuar, os produtos
    // são desativados automaticamente.
    if (tipoInicial === 'produtor' && tipo !== 'produtor' && produtorId) {
      const { count: produtosAtivos } = await supabase
        .from('produtos')
        .select('id', { count: 'exact', head: true })
        .eq('produtor_id', produtorId)
        .eq('ativo', true)

      const { count: encomendasPendentes } = await supabase
        .from('encomendas')
        .select('id', { count: 'exact', head: true })
        .eq('produtor_id', produtorId)
        .eq('estado', 'pendente')

      if ((produtosAtivos || 0) > 0 || (encomendasPendentes || 0) > 0) {
        const avisos = []
        if (produtosAtivos) avisos.push(`${produtosAtivos} produto(s) publicado(s)`)
        if (encomendasPendentes) avisos.push(`${encomendasPendentes} encomenda(s) por tratar`)
        const confirmar = window.confirm(
          `Tens ${avisos.join(' e ')}. Ao deixares de ser produtor / prestador, os teus produtos são desativados automaticamente e deixas de conseguir tratar encomendas pendentes. Queres mesmo continuar?`
        )
        if (!confirmar) return
      }
    }

    setAGuardar(true)

    // Se foi escolhida uma foto nova, faz o upload e substitui o URL guardado
    // (novaFoto já vem recortada pelo RecortarFoto).
    let novoFotoUrl = fotoUrl
    if (novaFoto) {
      const nomeFicheiro = `${userId}/${Date.now()}.jpg`

      const { error: erroUploadFoto } = await supabase.storage
        .from('avatares')
        .upload(nomeFicheiro, novaFoto)

      if (erroUploadFoto) {
        setErro(t('edp.erroEnviarFoto') + erroUploadFoto.message)
        setAGuardar(false)
        return
      }

      const { data: urlPublica } = supabase.storage.from('avatares').getPublicUrl(nomeFicheiro)
      novoFotoUrl = urlPublica.publicUrl
    }

    // upsert: cria o perfil se ainda não existir, ou atualiza se já existir
    const { error } = await supabase
      .from('perfis')
      .upsert(
        {
          user_id: userId,
          nome_exibicao: nomeExibicao,
          tipo,
          foto_url: novoFotoUrl,
          localidade: localidade.trim() || null,
          regiao: regiao.length >= 3 ? regiao : null,
          website: website.trim() || null,
        },
        { onConflict: 'user_id' }
      )

    if (error) {
      // O upload já foi feito: não deixar o ficheiro novo órfão.
      if (novaFoto) await removerFicheirosPorUrl(supabase, [novoFotoUrl])
      setErro(error.message)
      setAGuardar(false)
      return
    }

    // A foto anterior deixa de ser usada: apaga-a do storage e mantém a foto do
    // produtor (se existir) em sintonia, para não ficar a apontar para um ficheiro apagado.
    if (novaFoto && fotoUrl && fotoUrl !== novoFotoUrl) {
      await supabase.from('produtores').update({ foto_url: novoFotoUrl }).eq('user_id', userId)
      await removerFicheirosPorUrl(supabase, [fotoUrl], [novoFotoUrl])
    }

    const { error: erroTelefone } = await supabase
      .from('perfis_privados')
      .upsert({ user_id: userId, telefone: telefone.trim().slice(0, 30) || null, atualizado_em: new Date().toISOString() }, { onConflict: 'user_id' })
    if (erroTelefone) {
      setErro(erroTelefone.message)
      setAGuardar(false)
      return
    }

    // Deixou de ser produtor/prestador: desativa os produtos que tinha.
    if (tipoInicial === 'produtor' && tipo !== 'produtor' && produtorId) {
      await supabase.from('produtos').update({ ativo: false }).eq('produtor_id', produtorId).eq('ativo', true)
    }

    // Tornou-se (ou continua a ser) produtor/prestador: cria ou atualiza
    // a linha em "produtores" a partir da sessão atual — upsert em vez de
    // insert porque pode já existir uma linha de uma passagem anterior
    // por produtor/prestador.
    if (tipo === 'produtor') {
      const camposEditaveis = {
        nome: nomeExibicao.trim(),
        nome_negocio: nomeNegocio.trim() || null,
        localidade: localidade.trim() || null,
        regiao: regiao.length >= 3 ? regiao : regiaoInicial,
        telefone: telefone.trim() || null,
        foto_url: novoFotoUrl,
      }

      // Já é produtor: atualiza só os campos editáveis. Enviar user_id ou
      // aprovado (campos protegidos por trigger) faz o pedido falhar com
      // "Não tens permissão para alterar este campo do produtor".
      // Se ainda não tem linha (acabou de passar a produtor), cria-a.
      const { error: erroProdutor } = produtorId
        ? await supabase.from('produtores').update(camposEditaveis).eq('id', produtorId)
        : await supabase.from('produtores').upsert(
            {
              user_id: userId,
              ...camposEditaveis,
              // Por agora a mensalidade ainda não existe (fase de teste), por
              // isso fica aprovado/visível desde logo — no futuro, a aprovação
              // passa a ficar condicionada à confirmação do pagamento.
              aprovado: true,
            },
            { onConflict: 'user_id' }
          )

      if (erroProdutor) {
        setErro(erroProdutor.message)
        setAGuardar(false)
        return
      }

      // Início do período de teste de 60 dias — se a linha já existir
      // (já tinha sido produtor/prestador antes), o conflito é ignorado
      // propositadamente, sem reiniciar o período de teste.
      await supabase.from('mensalidades').upsert(
        { user_id: userId, tipo: 'produtor' },
        { onConflict: 'user_id', ignoreDuplicates: true }
      )
    }

    // Ao passar a negócio, garante o início do período de teste de 60
    // dias — se a linha já existir (já era negócio antes), o conflito é
    // ignorado propositadamente.
    if (tipo === 'negocio') {
      await supabase.from('mensalidades').upsert({ user_id: userId, tipo: 'negocio' }, { onConflict: 'user_id', ignoreDuplicates: true })
    }

    // Se a cooperativa mudou (indicada, removida, ou o nome foi alterado),
    // atualiza-a através da rota dedicada, que trata da confirmação.
    const novoNomeCooperativa = souCooperativa ? cooperativaNome.trim() : null
    if ((novoNomeCooperativa || '') !== (cooperativaNomeInicial || '')) {
      await fetch('/api/definir-cooperativa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cooperativaNome: novoNomeCooperativa }),
      }).catch(() => {})
    }

    setAGuardar(false)
    router.push('/perfil')
  }

  async function handleMudarEmail(e: React.FormEvent) {
    e.preventDefault()
    setMensagemEmail(null)
    setErroEmail(null)

    const novoEmailLimpo = novoEmail.trim().toLowerCase()
    if (!novoEmailLimpo || novoEmailLimpo === email.toLowerCase()) return

    setAGuardarEmail(true)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ email: novoEmailLimpo })
    setAGuardarEmail(false)

    if (error) {
      setErroEmail(error.message)
      return
    }

    setMensagemEmail(t('edp.emailConfirmacaoEnviada'))
  }

  async function handleMudarPassword(e: React.FormEvent) {
    e.preventDefault()
    setMensagemPassword(null)
    setErroPassword(null)

    if (novaPassword.length < 6) {
      setErroPassword(t('edp.passwordCurta'))
      return
    }
    if (novaPassword !== confirmarPassword) {
      setErroPassword(t('edp.passwordNaoCoincide'))
      return
    }

    setAGuardarPassword(true)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password: novaPassword })
    setAGuardarPassword(false)

    if (error) {
      setErroPassword(error.message)
      return
    }

    setNovaPassword('')
    setConfirmarPassword('')
    setMensagemPassword(t('edp.passwordAtualizada'))
  }

  async function handleEliminarConta() {
    if (!passwordEliminar) {
      setErro(t('edp.passwordParaEliminar'))
      return
    }
    const confirmar = window.confirm(
      t('edp.confirmarEliminarConta')
    )
    if (!confirmar) return

    setAEliminar(true)
    setErro(null)
    const supabase = createClient()
    const { data: sessionData } = await supabase.auth.getSession()

    if (!sessionData.session) {
      setErro(t('edp.sessaoExpirada'))
      setAEliminar(false)
      return
    }

    const resposta = await fetch('/api/excluir-conta', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionData.session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: passwordEliminar }),
    })
    const resultado = await resposta.json()

    if (!resposta.ok) {
      setErro(resultado.error || t('edp.erroEliminarConta'))
      setAEliminar(false)
      return
    }

    await supabase.auth.signOut()
    router.push('/')
  }

  function aoEscolherFoto(ficheiro: File | null) {
    if (ficheiro) setFicheiroParaRecortar(ficheiro)
  }

  function aoConfirmarRecorte(ficheiroFinal: File) {
    setNovaFoto(ficheiroFinal)
    setPreviaFoto(URL.createObjectURL(ficheiroFinal))
    setFicheiroParaRecortar(null)
  }

  if (loading) return <p>{t('edp.aCarregar')}</p>

  return (
    <section className="form-page">
      <h1>{t('edp.titulo')}</h1>
      <p>{t('edp.subtitulo')}</p>

      <form onSubmit={handleSubmit} className="form">
        {ficheiroParaRecortar && (
          <RecortarFoto
            ficheiro={ficheiroParaRecortar}
            onConfirmar={aoConfirmarRecorte}
            onCancelar={() => setFicheiroParaRecortar(null)}
          />
        )}
        {!ficheiroParaRecortar && (previaFoto || fotoUrl) && (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
            <img
              src={previaFoto || fotoUrl || ''}
              alt={t('edp.fotoPerfil')}
              style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: '50%' }}
            />
          </div>
        )}
        <label>
          {t('edp.fotoPerfil')}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => aoEscolherFoto(e.target.files?.[0] || null)}
          />
        </label>
        <label>
          {t('edp.nomeUtilizador')}
          <input
            value={nomeExibicao}
            onChange={(e) => setNomeExibicao(e.target.value)}
            required
          />
        </label>
        <label>
          {t('edp.localidade')}
          <input
            value={localidade}
            onChange={(e) => setLocalidade(e.target.value)}
            placeholder={t('produtos.localidadePlaceholder')}
          />
        </label>
        <label>
          {t('reg.tipoConta')}
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="consumidor">{t('reg.consumidorTipo')}</option>
            <option value="produtor">{t('reg.produtorTipo')}</option>
            <option value="negocio" disabled>{t('reg.negocioTipoBrevemente')}</option>
          </select>
        </label>
        {tipoInicial === 'produtor' && tipo === 'produtor' && (
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--texto-suave)' }}>
            <a href="/produtor/dashboard">{t('tprod.irParaPainel')}</a>
          </p>
        )}
        {tipo === 'produtor' && (
          <label>
            {t('regp.nomeNegocio')}
            <input value={nomeNegocio} onChange={(e) => setNomeNegocio(e.target.value)} />
          </label>
        )}
        <label>
          {t('regp.telefone')}
          <input value={telefone} onChange={(e) => setTelefone(e.target.value)} />
          {tipo === 'produtor' && <small style={{ color: 'var(--texto-suave)' }}>{t('edp.telefoneNegocioNota')}</small>}
        </label>
        {(tipo === 'produtor' || tipo === 'negocio') && (
          <div className="produtor-box">
            <p style={{ margin: 0, fontWeight: 700 }}>{t('mens.titulo')}</p>
            <p style={{ margin: '0.3rem 0 0' }}>{t('mens.teste')}</p>
          </div>
        )}
        <label>
          {t('edp.website')}
          <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." />
        </label>
        <label>
          {tipo === 'produtor' ? t('prod.regiaoAtuacao') : t('edp.minhaRegiao')}
          <DesenharRegiaoMapa valorInicial={regiaoInicial} onChange={setRegiao} />
        </label>
        {temCooperativaConfirmada ? (
          <p>
            {t('mcoop.geridasEmAsMinhas')} <a href="/perfil/cooperativa">{t('nav.minhasCooperativas')}</a>
          </p>
        ) : (
          <>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexDirection: 'row', fontWeight: 'normal' }}>
              <input type="checkbox" checked={souCooperativa} onChange={(e) => setSouCooperativa(e.target.checked)} style={{ width: 'auto' }} />
              {t('coop.souMembro')}
            </label>
            {souCooperativa && (
              <label>
                {t('coop.nomeCooperativa')}
                <input
                  type="text"
                  value={cooperativaNome}
                  onChange={(e) => setCooperativaNome(e.target.value)}
                  placeholder={t('coop.placeholderNome')}
                  required
                  list="lista-cooperativas"
                />
                <datalist id="lista-cooperativas">
                  {cooperativasSugeridas.map((nome) => (
                    <option key={nome} value={nome} />
                  ))}
                </datalist>
              </label>
            )}
          </>
        )}
        <div className="form-row">
          <button type="submit" className="btn btn-primary" disabled={aGuardar}>
            {aGuardar ? t('edp.aGuardar') : t('edp.guardarAlteracoes')}
          </button>
          <a href="/perfil" className="btn btn-secondary">{t('edp.cancelar')}</a>
        </div>
        {mensagem && <p className="form-mensagem">{mensagem}</p>}
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      </form>

      <form onSubmit={handleMudarEmail} className="form" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ margin: 0 }}>{t('edp.mudarEmail')}</h2>
        <label>
          {t('edp.email')}
          <input type="email" value={novoEmail} onChange={(e) => setNovoEmail(e.target.value)} required />
        </label>
        <button type="submit" className="btn btn-secondary" disabled={aGuardarEmail || novoEmail.trim().toLowerCase() === email.toLowerCase()}>
          {aGuardarEmail ? t('edp.aGuardar') : t('edp.guardarEmail')}
        </button>
        {mensagemEmail && <p className="form-mensagem">{mensagemEmail}</p>}
        {erroEmail && <p className="form-mensagem form-mensagem--erro">{erroEmail}</p>}
      </form>

      <form onSubmit={handleMudarPassword} className="form" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ margin: 0 }}>{t('edp.mudarPassword')}</h2>
        <label>
          {t('edp.novaPassword')}
          <input type="password" value={novaPassword} onChange={(e) => setNovaPassword(e.target.value)} minLength={6} placeholder={t('edp.deixarVazioPassword')} />
        </label>
        <label>
          {t('edp.confirmarPassword')}
          <input type="password" value={confirmarPassword} onChange={(e) => setConfirmarPassword(e.target.value)} minLength={6} />
        </label>
        <button type="submit" className="btn btn-secondary" disabled={aGuardarPassword || !novaPassword}>
          {aGuardarPassword ? t('edp.aGuardar') : t('edp.guardarPassword')}
        </button>
        {mensagemPassword && <p className="form-mensagem">{mensagemPassword}</p>}
        {erroPassword && <p className="form-mensagem form-mensagem--erro">{erroPassword}</p>}
      </form>

      <div className="produtor-box" style={{ marginTop: '1.5rem' }}>
        <p>{t('edp.eliminarContaAviso')}</p>
        <label>
          {t('edp.passwordParaEliminar')}
          <input
            type="password"
            autoComplete="current-password"
            value={passwordEliminar}
            onChange={(e) => setPasswordEliminar(e.target.value)}
          />
        </label>
        <button
          className="btn btn-secondary"
          style={{ borderColor: 'var(--cor-logo)', color: '#662d91' }}
          onClick={handleEliminarConta}
          disabled={aEliminar}
        >
          {aEliminar ? t('edp.aEliminar') : t('edp.eliminarConta')}
        </button>
      </div>
    </section>
  )
}
