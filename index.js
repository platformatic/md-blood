'use strict'

const { Transform } = require('node:stream')

const binding = require('./binding.js')

const FLAVORS = ['document', 'commonmark', 'gfm']
const FORMATS = ['html', 'ansi']

function objectOf (options) {
  if (options === undefined) return {}
  if (options === null || typeof options !== 'object') {
    throw new TypeError('options must be an object')
  }
  return options
}

function oneOf (name, value, allowed, fallback) {
  if (value === undefined) return fallback
  if (!allowed.includes(value)) {
    throw new TypeError(`${name} must be one of ${allowed.map((v) => `'${v}'`).join(', ')}`)
  }
  return value
}

function booleanOf (name, value, fallback) {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`)
  return value
}

function widthOf (value) {
  if (value === undefined) return 80
  if (!Number.isInteger(value) || value < 1 || value > 0xffffffff) {
    throw new TypeError('width must be a positive integer')
  }
  return value
}

function textOf (name, value) {
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  return value
}

function htmlOptions (options) {
  const flavor = oneOf('flavor', options.flavor, FLAVORS, 'document')
  return {
    flavor,
    unsafeHtml: booleanOf('unsafeHtml', options.unsafeHtml, false),
    // Only the document flavor adds heading ids unless asked to.
    headingIds: booleanOf('headingIds', options.headingIds, flavor === 'document')
  }
}

function htmlWith (native, markdown, options) {
  textOf('markdown', markdown)
  const { flavor, unsafeHtml, headingIds } = htmlOptions(objectOf(options))
  return native(markdown, flavor, unsafeHtml, headingIds)
}

function ansiWith (native, markdown, options) {
  textOf('markdown', markdown)
  options = objectOf(options)
  const flavor = oneOf('flavor', options.flavor, FLAVORS, 'document')
  return native(markdown, widthOf(options.width), flavor)
}

const toHtml = (markdown, options) => htmlWith(binding.html, markdown, options)
const toAnsi = (markdown, options) => ansiWith(binding.ansi, markdown, options)

// The asynchronous forms reject where the synchronous ones throw.
const toHtmlAsync = async (markdown, options) => htmlWith(binding.html_async, markdown, options)
const toAnsiAsync = async (markdown, options) => ansiWith(binding.ansi_async, markdown, options)

class MarkdownStream {
  #native
  #decoder = new TextDecoder()

  constructor (options) {
    options = objectOf(options)
    const format = oneOf('format', options.format, FORMATS, 'html')
    if (format === 'ansi') {
      const flavor = oneOf('flavor', options.flavor, FLAVORS, 'document')
      this.#native = new binding.Stream(true, widthOf(options.width), flavor, false, false)
    } else {
      const { flavor, unsafeHtml, headingIds } = htmlOptions(options)
      this.#native = new binding.Stream(false, 0, flavor, unsafeHtml, headingIds)
    }
  }

  #text (chunk) {
    if (typeof chunk === 'string') {
      // Bytes held back from an earlier binary chunk come first.
      return this.#decoder.decode() + chunk
    }
    if (ArrayBuffer.isView(chunk) || chunk instanceof ArrayBuffer) {
      return this.#decoder.decode(chunk, { stream: true })
    }
    throw new TypeError('chunk must be a string, a TypedArray or an ArrayBuffer')
  }

  write (chunk) {
    const text = this.#text(chunk)
    return text.length === 0 ? '' : this.#native.write(text)
  }

  end (chunk) {
    const head = chunk === undefined ? '' : this.write(chunk)
    const tail = this.#decoder.decode()
    const rest = tail.length === 0 ? '' : this.#native.write(tail)
    return head + rest + this.#native.end()
  }
}

function createStream (options) {
  const renderer = new MarkdownStream(options)
  return new Transform({
    decodeStrings: false,
    encoding: 'utf8',
    transform (chunk, _encoding, callback) {
      try {
        callback(null, renderer.write(chunk))
      } catch (err) {
        callback(err)
      }
    },
    flush (callback) {
      try {
        callback(null, renderer.end())
      } catch (err) {
        callback(err)
      }
    }
  })
}

module.exports = { toHtml, toAnsi, toHtmlAsync, toAnsiAsync, MarkdownStream, createStream }
module.exports.default = module.exports
