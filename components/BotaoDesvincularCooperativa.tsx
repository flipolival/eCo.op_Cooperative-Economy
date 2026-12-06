'use client'

import { useState } from 'react'
import { useLocale } from '@/lib/i18n'
import { useRouter } from 'next/navigation'

type Props = {
  cooperativaId: string
}

// Botão "Desvincular-me desta Cooperativa": pede confirmação e, se a pessoa
// confirmar, deixa de ser membro e volta à lista "As minhas cooperativas".
export default function BotaoDesvincularCooperativa({ cooperativaId }: Props) {
  const router = useRouter()
  const { t } = useLocale()
  const [aProcessar, setAProcessar] = useState(false)
  const [erro, setErro] = useState('')

  async function desvincular() {
    if (!window.confirm(t('coopsair.confirmar'))) return
    setAProcessar(true)
    setErro('')
    try {
      const resposta = await fetch('/api/cooperativa/sair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cooperativaId }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) {
        setErro(dados.error || t('coopsair.erro'))
        setAProcessar(false)
        return
      }
      router.push('/perfil/cooperativa')
    } catch {
      setErro(t('coopsair.erro'))
      setAProcessar(false)
    }
  }

  return (
    <div style={{ marginTop: '1.5rem' }}>
      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={desvincular}
        disabled={aProcessar}
        style={{ width: '100%', background: '#fff', borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
      >
        {aProcessar ? t('coopsair.aProcessar') : t('coopsair.botao')}
      </button>
    </div>
  )
}
