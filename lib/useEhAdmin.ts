'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

/**
 * true só se houver sessão e o perfil for de administrador (perfis.eh_admin).
 * Começa em false, por isso, enquanto se verifica (e para visitantes), quem usa
 * o hook mostra a versão pública. Serve para mostrar à parte dos administradores
 * novidades ainda em preparação; a segurança de uma página não depende disto
 * (as páginas verificam no servidor).
 */
export function useEhAdmin(): boolean {
  const [ehAdmin, setEhAdmin] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    let ativo = true

    async function verificar(userId: string | undefined) {
      if (!userId) {
        if (ativo) setEhAdmin(false)
        return
      }
      const { data } = await supabase.from('perfis').select('eh_admin').eq('user_id', userId).maybeSingle()
      if (ativo) setEhAdmin(!!data?.eh_admin)
    }

    supabase.auth.getUser().then(({ data }) => verificar(data.user?.id))

    const { data: subscription } = supabase.auth.onAuthStateChange((_evento, sessao) => {
      // Fora da função de retorno, para não bloquear o cliente de autenticação.
      setTimeout(() => verificar(sessao?.user?.id), 0)
    })

    return () => {
      ativo = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  return ehAdmin
}
