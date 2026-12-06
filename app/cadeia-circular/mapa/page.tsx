'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { geocodificarLocalidade } from '@/lib/geografia'
import type { MaterialCircular, PontoMapa } from '@/lib/supabase'
import { useLocale, tAtual } from '@/lib/i18n'
import { indexarPorUserId } from '@/lib/relacoes'
import type { LeafletObjeto, JanelaComLeaflet } from '@/lib/leaflet'

function carregarLeaflet(): Promise<LeafletObjeto> {
  return new Promise((resolve, reject) => {
    const janela = window as JanelaComLeaflet
    if (janela.L) {
      resolve(janela.L)
      return
    }

    const css = document.createElement('link')
    css.rel = 'stylesheet'
    css.href = '/leaflet/leaflet.css'
    document.head.appendChild(css)

    const script = document.createElement('script')
    script.src = '/leaflet/leaflet.js'
    script.async = true
    script.onload = () => resolve(janela.L)
    script.onerror = () => reject(new Error(tAtual('dir.mapaErro')))
    document.head.appendChild(script)
  })
}

const NOMES_ETAPA: Record<string, string> = {
  materia_prima: 'Matéria-prima',
  transformacao: 'Transformação',
  reutilizacao: 'Resíduos',
}

const CORES_ETAPA: Record<string, string> = {
  materia_prima: '#8a6d3b',
  transformacao: '#4d5f4f',
  reutilizacao: '#662d91',
}

// Centro aproximado de um polígono (média simples dos vértices) — usado
// como localização representativa de cada publicação no mapa de rotas.
function centroide(pontos: PontoMapa[]): [number, number] {
  const lat = pontos.reduce((soma, p) => soma + p.lat, 0) / pontos.length
  const lng = pontos.reduce((soma, p) => soma + p.lng, 0) / pontos.length
  return [lat, lng]
}

export default function MapaRotasCadeiaCircularPage() {
  const { t } = useLocale()
  const NOMES_ETAPA_T: Record<string, string> = { materia_prima: t('roteiro.materiaPrima'), transformacao: t('roteiro.transformacao'), reutilizacao: t('roteiro.reutilizacao') }
  const mapaRef = useRef<HTMLDivElement>(null)
  const mapaInstancia = useRef<LeafletObjeto>(null)

  const [materiais, setMateriais] = useState<MaterialCircular[]>([])
  const [loading, setLoading] = useState(true)
  const [aLocalizar, setALocalizar] = useState(false)
  const [semLocalizacao, setSemLocalizacao] = useState(0)
  const [filtroEtapa, setFiltroEtapa] = useState('')
  const [origensPorMaterial, setOrigensPorMaterial] = useState<Record<string, string[]>>({})

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data } = await supabase
        .from('materiais_circulares')
        .select('*')
        .eq('ativo', true)
        .order('criado_em', { ascending: false })

      const lista = (data as unknown as MaterialCircular[]) || []
      const ids = [...new Set(lista.map((m) => m.user_id))]
      if (ids.length > 0) {
        const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', ids)
        const mapaPerfis = indexarPorUserId(perfis)
        for (const m of lista) {
          m.perfis = mapaPerfis.get(m.user_id)
        }
      }

      // Todas as origens de cada material (a RLS já só devolve as visíveis).
      const { data: ligacoes } = await supabase.from('materiais_circulares_origens').select('material_id, origem_id')
      const porMaterial: Record<string, string[]> = {}
      for (const l of (ligacoes || []) as { material_id: string; origem_id: string }[]) {
        ;(porMaterial[l.material_id] ||= []).push(l.origem_id)
      }
      setOrigensPorMaterial(porMaterial)

      setMateriais(lista)
      setLoading(false)
    }
    carregar()
  }, [])

  useEffect(() => {
    if (loading || !mapaRef.current) return

    let cancelado = false

    async function montar() {
      const L = await carregarLeaflet()
      if (cancelado || !mapaRef.current) return

      if (!mapaInstancia.current) {
        mapaInstancia.current = L.map(mapaRef.current).setView([39.6, -8.0], 6.3)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; colaboradores do OpenStreetMap',
          maxZoom: 18,
        }).addTo(mapaInstancia.current)
      } else {
        mapaInstancia.current.eachLayer((camada: LeafletObjeto) => {
          if (camada instanceof L.TileLayer) return
          mapaInstancia.current.removeLayer(camada)
        })
      }

      const materiaisFiltrados = filtroEtapa ? materiais.filter((m) => m.etapa === filtroEtapa) : materiais

      // Localização de cada publicação: usa o centro da região desenhada
      // se existir; senão, geocodifica a localidade escrita como recurso.
      setALocalizar(true)
      const posicaoPorId = new Map<string, [number, number]>()
      const semPosicao: MaterialCircular[] = []
      const cacheGeocodificacao = new Map<string, { lat: number; lon: number } | null>()

      for (const m of materiaisFiltrados) {
        if (m.regiao && m.regiao.length >= 3) {
          posicaoPorId.set(m.id, centroide(m.regiao as PontoMapa[]))
          continue
        }

        if (m.localidade) {
          let coordenadas = cacheGeocodificacao.get(m.localidade)
          if (coordenadas === undefined) {
            coordenadas = await geocodificarLocalidade(`${m.localidade}, Portugal`)
            cacheGeocodificacao.set(m.localidade, coordenadas)
            await new Promise((r) => setTimeout(r, 1000))
          }
          if (cancelado) return
          if (coordenadas) {
            posicaoPorId.set(m.id, [coordenadas.lat, coordenadas.lon])
            continue
          }
        }

        semPosicao.push(m)
      }

      if (cancelado) return
      setALocalizar(false)
      setSemLocalizacao(semPosicao.length)

      const camadas: LeafletObjeto[] = []

      for (const m of materiaisFiltrados) {
        const pos = posicaoPorId.get(m.id)
        if (!pos) continue

        const cor = CORES_ETAPA[m.etapa] || '#666'

        const marcador = L.circleMarker(pos, {
          radius: 8,
          color: cor,
          fillColor: cor,
          fillOpacity: 0.85,
        }).addTo(mapaInstancia.current)

        marcador.bindPopup(
          `<strong>${NOMES_ETAPA_T[m.etapa] || m.etapa}</strong><br/>${m.titulo}<br/>` +
            `${t('mrc.por')}: ${m.perfis?.nome_exibicao || t('mrc.utilizador')}<br/>` +
            `<a href="/cadeia-circular/${m.id}">${t('mrc.verPublicacao')}</a>`
        )
        camadas.push(marcador)

        // Se este material continua uma publicação anterior, desenha uma
        // linha entre as duas — a "rota" que o material percorreu.
        // Publicações antigas só têm origem_id; as novas têm a lista completa.
        const origensDoMaterial = origensPorMaterial[m.id] ?? (m.origem_id ? [m.origem_id] : [])
        for (const origemId of origensDoMaterial) {
          const posOrigem = posicaoPorId.get(origemId)
          if (!posOrigem) continue
          const linha = L.polyline([posOrigem, pos], {
            color: cor,
            weight: 3,
            opacity: 0.7,
            dashArray: '6 6',
          }).addTo(mapaInstancia.current)
          camadas.push(linha)
        }
      }

      if (camadas.length > 0) {
        const grupo = L.featureGroup(camadas)
        mapaInstancia.current.fitBounds(grupo.getBounds().pad(0.2))
      }
    }

    montar()

    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, materiais, filtroEtapa])

  return (
    <section className="produtos-page">
      <div className="forum-header">
        <h1>{t('mrc.titulo')}</h1>
      </div>

      <p style={{ marginTop: 0 }}>
        {t('mrc.subtitulo')}
      </p>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', margin: '0.5rem 0 1rem' }}>
        <button
          className="btn btn-secondary"
          style={!filtroEtapa ? { background: 'var(--verde-oliva)', color: 'white' } : undefined}
          onClick={() => setFiltroEtapa('')}
        >
          {t('mrc.todasEtapas')}
        </button>
        {Object.entries(NOMES_ETAPA_T).map(([valor, nome]) => (
          <button
            key={valor}
            className="btn btn-secondary"
            style={filtroEtapa === valor ? { background: CORES_ETAPA[valor], color: 'white', borderColor: CORES_ETAPA[valor] } : undefined}
            onClick={() => setFiltroEtapa(valor)}
          >
            <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: filtroEtapa === valor ? 'white' : CORES_ETAPA[valor], display: 'inline-block', marginRight: '0.4rem' }} />
            {nome}
          </button>
        ))}
      </div>

      {loading ? (
        <p>{t('mrc.aCarregar')}</p>
      ) : (
        <>
          {aLocalizar && <p className="form-mensagem">{t('mrc.aLocalizar')}</p>}
          <div ref={mapaRef} style={{ width: '100%', height: '520px', borderRadius: '12px', overflow: 'hidden' }} />
          {!aLocalizar && semLocalizacao > 0 && (
            <p className="empty-state" style={{ marginTop: '1rem' }}>
              {semLocalizacao} {semLocalizacao === 1 ? t('mrc.semLocalizacao1') : t('mrc.semLocalizacaoN')} {t('mrc.semRegiaoNemLocalidade')}
            </p>
          )}
        </>
      )}
    </section>
  )
}
