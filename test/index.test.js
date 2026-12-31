'use strict'

const assert = require('node:assert/strict')
const { Readable } = require('node:stream')
const { text } = require('node:stream/consumers')
const { test } = require('node:test')

const { toHtml, toAnsi, toHtmlAsync, toAnsiAsync, MarkdownStream, createStream } = require('..')

test('toHtml renders the document flavor with heading ids', () => {
  assert.equal(toHtml('# Notes'), '<h1 id="notes">Notes</h1>\n')
  assert.equal(toHtml('# Notes', { headingIds: false }), '<h1>Notes</h1>\n')
})

test('toHtml renders CommonMark and GFM', () => {
  assert.equal(toHtml('# Notes', { flavor: 'commonmark' }), '<h1>Notes</h1>\n')
  assert.equal(toHtml('# Notes', { flavor: 'gfm', headingIds: true }), '<h1 id="notes">Notes</h1>\n')
  assert.equal(
    toHtml('- [x] Ship it', { flavor: 'gfm' }),
    '<ul>\n<li><input checked="" disabled="" type="checkbox"> Ship it</li>\n</ul>\n'
  )
  assert.equal(
    toHtml('| a | b |\n|---|:-:|\n| 1 | 2 |', { flavor: 'gfm' }),
    '<table>\n<thead>\n<tr>\n<th>a</th>\n<th align="center">b</th>\n</tr>\n</thead>\n' +
    '<tbody>\n<tr>\n<td>1</td>\n<td align="center">2</td>\n</tr>\n</tbody>\n</table>\n'
  )
})

test('toHtml escapes raw HTML and unsafe links unless told otherwise', () => {
  assert.equal(toHtml('<b>hi</b>', { flavor: 'commonmark' }), '<p>&lt;b&gt;hi&lt;/b&gt;</p>\n')
  assert.equal(toHtml('<b>hi</b>', { flavor: 'commonmark', unsafeHtml: true }), '<p><b>hi</b></p>\n')
  assert.ok(!toHtml('[x](javascript:alert(1))').includes('href'))
})

test('toHtml keeps non-ASCII text intact', () => {
  assert.equal(toHtml('héllo 👋 *wörld*', { flavor: 'commonmark' }), '<p>héllo 👋 <em>wörld</em></p>\n')
})

test('toAnsi styles text and wraps at the width', () => {
  assert.equal(toAnsi('**Ready**'), '\u001b[1mReady\u001b[22m\n')
  assert.equal(toAnsi('**Ready** ~a~', { flavor: 'gfm' }), '\u001b[1mReady\u001b[22m \u001b[9ma\u001b[29m\n')
  const words = Array(30).fill('word').join(' ')
  const lines = (width) => toAnsi(words, { width }).trimEnd().split('\n')
  assert.ok(lines(20).length > lines(80).length)
  assert.ok(lines(20).every((line) => line.length <= 20))
})

test('MarkdownStream holds back output a later chunk can change', () => {
  const stream = new MarkdownStream({ flavor: 'commonmark' })
  assert.equal(stream.write('Ready\n\n[guide]\n\n'), '<p>Ready</p>\n')
  assert.equal(stream.write('[guide]: /start'), '')
  assert.equal(stream.end(), '<p><a href="/start">guide</a></p>\n')
})

test('MarkdownStream matches the one-shot result for any chunking', () => {
  const source = '# Title\n\nSome *text* with `code` and a [link][l].\n\n- one\n- two 👋\n\n```js\nlet a = 1\n```\n\n[l]: https://example.com\n'
  const bytes = Buffer.from(source)
  for (const options of [{}, { flavor: 'gfm' }, { format: 'ansi', width: 40 }]) {
    const expected = options.format === 'ansi' ? toAnsi(source, options) : toHtml(source, options)
    for (const size of [1, 3, 7, 64]) {
      const stream = new MarkdownStream(options)
      let out = ''
      // Byte chunks split multi-byte characters; the stream must rejoin them.
      for (let i = 0; i < bytes.length; i += size) out += stream.write(bytes.subarray(i, i + size))
      out += stream.end()
      assert.equal(out, expected, `${JSON.stringify(options)} in chunks of ${size}`)
    }
  }
})

test('MarkdownStream renders a new document after end', () => {
  const stream = new MarkdownStream()
  assert.equal(stream.end('# A'), '<h1 id="a">A</h1>\n')
  assert.equal(stream.end('# A'), '<h1 id="a">A</h1>\n')
})

test('createStream is a Transform from Markdown to HTML', async () => {
  const input = Readable.from([Buffer.from('# He'), 'llo\n\nwor', Buffer.from('ld\n')])
  assert.equal(await text(input.pipe(createStream())), '<h1 id="hello">Hello</h1>\n<p>world</p>\n')
})

test('arguments are validated', () => {
  assert.throws(() => toHtml(42), { name: 'TypeError', message: 'markdown must be a string' })
  assert.throws(() => toHtml('', 'gfm'), { name: 'TypeError', message: 'options must be an object' })
  assert.throws(() => toHtml('', { flavor: 'github' }), { name: 'TypeError', message: /flavor must be one of/ })
  assert.throws(() => toHtml('', { unsafeHtml: 1 }), { name: 'TypeError', message: 'unsafeHtml must be a boolean' })
  assert.throws(() => toAnsi('', { width: 0 }), { name: 'TypeError', message: 'width must be a positive integer' })
  assert.throws(() => new MarkdownStream({ format: 'pdf' }), { name: 'TypeError', message: /format must be one of/ })
  assert.throws(() => new MarkdownStream().write(1), { name: 'TypeError', message: /chunk must be/ })
})

test('the asynchronous functions give the same results as the synchronous ones', async () => {
  const markdown = '# Title\n\nSome *text* with `code`, a [link](https://example.com) and caf\u00e9 \u{1f600}.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n'
  assert.equal(await toHtmlAsync(markdown), toHtml(markdown))
  for (const flavor of ['document', 'commonmark', 'gfm']) {
    const options = { flavor, unsafeHtml: true, headingIds: true }
    assert.equal(await toHtmlAsync(markdown, options), toHtml(markdown, options))
    assert.equal(await toAnsiAsync(markdown, { flavor, width: 40 }), toAnsi(markdown, { flavor, width: 40 }))
  }
  assert.equal(await toAnsiAsync(markdown), toAnsi(markdown))
})

test('asynchronous calls return before the work is done and can overlap', async () => {
  const documents = Array.from({ length: 32 }, (_, i) => `# Document ${i}\n\n` + `- item ${i}\n`.repeat(200))
  let ticks = 0
  const pending = Promise.all(documents.map((markdown) => toHtmlAsync(markdown)))
  setImmediate(() => ticks++)
  const results = await pending
  assert.equal(ticks, 1)
  results.forEach((html, i) => assert.equal(html, toHtml(documents[i])))
})

test('the asynchronous functions reject bad arguments', async () => {
  await assert.rejects(toHtmlAsync(1), { name: 'TypeError', message: 'markdown must be a string' })
  await assert.rejects(toHtmlAsync('x', { flavor: 'nope' }), TypeError)
  await assert.rejects(toAnsiAsync('x', { width: 0 }), { name: 'TypeError', message: 'width must be a positive integer' })
})
