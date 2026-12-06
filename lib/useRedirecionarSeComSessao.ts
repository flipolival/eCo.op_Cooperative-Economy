'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { caminhoSeguro } from '@/lib/proximo'

/**
 * Para páginas só úteis a quem NÃO tem sessão (entrar, criar conta): se já
 * houver sessão, segue para o destino (?next= seguro, ou `padrao`) SEM deixar
 * esta página no histórico.
 *
 * Sem isto, depois de entrar e abrir uma página, o botão "voltar" regressava ao
 * formulário de login e parecia que a sessão tinha terminado. Também corre
 * quando o browser restaura a página da cache ao voltar (evento "pageshow"),
 * caso em que o componente não é montado de novo.
 *
 * Não redireciona se o endereço trouxer ?erro= (ex: link de confirmação inválido).
 */
export function useRedirecionarSeComSessao(padrao = '/forum') {
  const router = useRouter()

  useEffect(() => {
    let cancelado = false

    async function verificar() {
      const parametros = new URLSearchParams(window.location.search)
      if (parametros.has('erro')) return
      const destino = caminhoSeguro(parametros.get('next')) || padrao
      // getSession lê a sessão guardada no browser (sem pedido à rede), por isso
      // uma falha de ligação não é confundida com "sem sessão".
      const { data } = await createClient().auth.getSession()
      if (!cancelado && data.session) router.replace(destino)
    }

    verificar()

    function aoMostrar(e: PageTransitionEvent) {
      if (e.persisted) verificar()
    }
    window.addEventListener('pageshow', aoMostrar)
    return () => {
      cancelado = true
      window.removeEventListener('pageshow', aoMostrar)
    }
  }, [padrao, router])
}
