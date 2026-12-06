'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

type Pesquisa = { termo: string; tipo: string; contagem: number; atualizado_em: string | null }

const TIPOS: { valor: string; nome: string }[] = [
  { valor: '', nome: 'Todos' },
  { valor: 'produtos', nome: 'Produtos' },
  { valor: 'servicos', nome: 'Serviços' },
  { valor: 'segunda-mao', nome: 'Segunda mão' },
]

// Página só para administradores: termos mais pesquisados no Mercado.
// Guarda-se a contagem total por termo, não a hora de cada pesquisa.
export default function AdminPesquisasPage() {
  const router = useRouter()
  const [ehAdmin, setEhAdmin] = useState<boolean | null>(null)
  const [pesquisas, setPesquisas] = useState<Pesquisa[]>([])
  const [tipo, setTipo] = useState('')
  const [loading, setLoading] = useState(true)

  const carregar = useCallback(async () => {
    const { data: userData } = await createClient().auth.getUser()
    if (!userData.user) {
      router.replace('/login?next=/admin/pesquisas')
      return
    }
    const resposta = await fetch('/api/admin/pesquisas-populares')
    if (!resposta.ok) {
      setEhAdmin(false)
      setLoading(false)
      return
    }
    const dados = await resposta.json()
    setEhAdmin(true)
    setPesquisas(dados.pesquisas || [])
    setLoading(false)
  }, [router])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
  }, [carregar])

  if (loading) return <p>A carregar...</p>
  if (!ehAdmin) return <p>Sem permissão.</p>

  const visiveis = pesquisas.filter((p) => !tipo || p.tipo === tipo)

  return (
    <div>
      <h1>Termos mais pesquisados</h1>
      <p style={{ color: 'var(--texto-suave)' }}>
        Total de pesquisas por termo em cada separador do Mercado. Não há a hora de cada pesquisa.
      </p>

      <label style={{ display: 'block', marginBottom: '1rem' }}>
        Separador
        <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {TIPOS.map((t) => (
            <option key={t.valor} value={t.valor}>{t.nome}</option>
          ))}
        </select>
      </label>

      {visiveis.length === 0 ? (
        <p>Ainda não há pesquisas registadas.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left' }}>
                <th>Termo</th>
                <th>Separador</th>
                <th style={{ textAlign: 'right' }}>Pesquisas</th>
                <th>Última vez</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => (
                <tr key={`${p.tipo}:${p.termo}`} style={{ borderTop: '1px solid var(--borda)' }}>
                  <td>{p.termo}</td>
                  <td>{TIPOS.find((t) => t.valor === p.tipo)?.nome || p.tipo}</td>
                  <td style={{ textAlign: 'right' }}>{p.contagem}</td>
                  <td>{p.atualizado_em ? new Date(p.atualizado_em).toLocaleDateString('pt-PT') : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
