'use strict'

// Renders this repository's README with md-blood, marked and markdown-it.
// Run with `npm run bench` after `npm run build`.

const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const { marked } = require('marked')
const MarkdownIt = require('markdown-it')

const { toHtml } = require('..')

const source = readFileSync(join(__dirname, '..', 'README.md'), 'utf8').repeat(8)
const markdownIt = new MarkdownIt()

const contenders = {
  'md-blood': () => toHtml(source, { flavor: 'gfm' }),
  marked: () => marked.parse(source),
  'markdown-it': () => markdownIt.render(source)
}

function measure (fn) {
  for (let i = 0; i < 200; i++) fn()
  const iterations = 2000
  const start = process.hrtime.bigint()
  for (let i = 0; i < iterations; i++) fn()
  const seconds = Number(process.hrtime.bigint() - start) / 1e9
  return iterations / seconds
}

console.log(`input: ${Buffer.byteLength(source)} bytes`)
for (const [name, fn] of Object.entries(contenders)) {
  console.log(`${name.padEnd(12)} ${measure(fn).toFixed(0).padStart(7)} renders/s`)
}
