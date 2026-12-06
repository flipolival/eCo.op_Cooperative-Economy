import { test } from 'node:test'
import assert from 'node:assert/strict'
import { limparTermoImagens, urlImagemWebPermitida } from '../../lib/imagensWeb.ts'

test('urlImagemWebPermitida aceita só imagens https do Pexels', () => {
  assert.ok(urlImagemWebPermitida('https://images.pexels.com/photos/1/pexels-photo-1.jpeg?auto=compress'))
})

test('urlImagemWebPermitida rejeita hosts e truques com o URL', () => {
  assert.equal(urlImagemWebPermitida('http://images.pexels.com/photos/1.jpeg'), null)
  assert.equal(urlImagemWebPermitida('https://169.254.169.254/latest/meta-data'), null)
  assert.equal(urlImagemWebPermitida('https://localhost/x.jpg'), null)
  assert.equal(urlImagemWebPermitida('https://images.pexels.com.evil.com/x.jpg'), null)
  assert.equal(urlImagemWebPermitida('https://images.pexels.com@evil.com/x.jpg'), null)
  assert.equal(urlImagemWebPermitida('https://user:pw@images.pexels.com/x.jpg'), null)
  assert.equal(urlImagemWebPermitida('https://images.pexels.com:8443/x.jpg'), null)
  assert.equal(urlImagemWebPermitida('https://www.pexels.com/photo/1'), null)
  assert.equal(urlImagemWebPermitida('file:///etc/passwd'), null)
  assert.equal(urlImagemWebPermitida('https://images.pexels.com/' + 'a'.repeat(3000)), null)
  assert.equal(urlImagemWebPermitida(undefined), null)
  assert.equal(urlImagemWebPermitida(''), null)
})

test('limparTermoImagens normaliza espaços e limita o tamanho', () => {
  assert.equal(limparTermoImagens('  cesto   de  vime '), 'cesto de vime')
  assert.equal(limparTermoImagens('a'), null)
  assert.equal(limparTermoImagens('a'.repeat(81)), null)
  assert.equal(limparTermoImagens(null), null)
})
