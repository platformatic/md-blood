# md-blood

Markdown to HTML and ANSI rendering for Node.js. It wraps [`md`](https://github.com/anomalyco/blood/tree/dev/pkg/md), the Markdown reader of the [Blood](https://github.com/anomalyco/blood) language, as a native addon built with [napi-blood](https://github.com/platformatic/napi-blood).

- CommonMark 0.31.2 and GitHub Flavored Markdown (tables, task lists, strikethrough, autolinks).
- HTML output that escapes raw HTML and refuses unsafe link targets by default.
- Terminal output styled with ANSI escape sequences and wrapped to a width.
- Streaming: feed a document in chunks and get output as soon as it is final.

> **Status:** experimental. Blood is pre-alpha.

## Install

```sh
npm install md-blood
```

Prebuilt binaries are provided for Linux x64 (glibc) and macOS arm64. On other platforms, [build from source](#build-from-source).

## Usage

```js
const { toHtml, toAnsi } = require('md-blood')

toHtml('# Notes')
// '<h1 id="notes">Notes</h1>\n'

toHtml('- [x] Ship it', { flavor: 'gfm' })
// '<ul>\n<li><input checked="" disabled="" type="checkbox"> Ship it</li>\n</ul>\n'

process.stdout.write(toAnsi('**Ready** to go', { width: 100 }))
```

ES modules work too: `import { toHtml } from 'md-blood'`.

## API

### `toHtml(markdown, [options])`

Renders a string of Markdown to an HTML fragment.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `flavor` | `'document'`, `'commonmark'`, `'gfm'` | `'document'` | The dialect, see below. |
| `unsafeHtml` | `boolean` | `false` | Pass raw HTML through instead of escaping it. Only for input you trust. |
| `headingIds` | `boolean` | `true` for `'document'`, otherwise `false` | Add a unique `id` to every heading. |

| Flavor | Output |
| --- | --- |
| `'document'` | HTML5 with heading ids, compact void tags, tables, task lists and `~~strike~~`. |
| `'commonmark'` | CommonMark 0.31.2 with its reference HTML serialization. |
| `'gfm'` | GitHub Flavored Markdown: pipe tables with alignment, task lists, one- or two-tilde strikethrough, extended autolinks and tag filtering. Footnotes are not supported. |

Every flavor escapes raw HTML unless `unsafeHtml` is set. Link and image targets may be relative URLs, fragments, `http:`, `https:` or `mailto:`; any other target is dropped and its label kept as text. With `unsafeHtml`, the `'commonmark'` and `'gfm'` flavors also allow arbitrary URL schemes.

### `toAnsi(markdown, [options])`

Renders Markdown to text for a terminal.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `flavor` | `'document'`, `'commonmark'`, `'gfm'` | `'document'` | The dialect. |
| `width` | positive integer | `80` | Width in columns to wrap at. |

Escape sequences and control characters in the input are stripped before the renderer adds its own styles.

### `toHtmlAsync(markdown, [options])` and `toAnsiAsync(markdown, [options])`

These take the same arguments as `toHtml` and `toAnsi`, and return a `Promise` for the same string. The document is rendered on a thread of the libuv pool, so the event loop keeps running.

```js
const { toHtmlAsync } = require('md-blood')

const html = await toHtmlAsync(markdown, { flavor: 'gfm' })
```

Bad arguments reject the promise. The pool has four threads by default; set `UV_THREADPOOL_SIZE` before Node.js starts to change it.

### `new MarkdownStream([options])`

Renders a document that arrives in chunks. `options` are those of `toHtml`, or `{ format: 'ansi' }` plus those of `toAnsi`.

- `write(chunk)` feeds a string, `Buffer`, `TypedArray` or `ArrayBuffer` and returns the output that can no longer change. Binary chunks may split a UTF-8 character.
- `end([chunk])` finishes the document and returns the rest. The instance can then render another document.

Markdown lets later text change earlier output: a link reference definition at the end of a document turns `[guide]` in the first paragraph into a link. The stream holds back only the blocks that could still change.

```js
const { MarkdownStream } = require('md-blood')

const stream = new MarkdownStream({ flavor: 'commonmark' })
stream.write('Ready\n\n[guide]\n\n') // '<p>Ready</p>\n'
stream.write('[guide]: /start')      // ''
stream.end()                         // '<p><a href="/start">guide</a></p>\n'
```

Concatenating the results gives exactly what `toHtml` or `toAnsi` returns for the whole document.

### `createStream([options])`

Returns a Node.js `Transform` stream that wraps a `MarkdownStream`:

```js
const { createReadStream } = require('node:fs')
const { pipeline } = require('node:stream/promises')
const { createStream } = require('md-blood')

await pipeline(createReadStream('README.md'), createStream({ flavor: 'gfm' }), process.stdout)
```

## Limits

- The number of live `MarkdownStream` instances is bounded only by memory. An instance is released when it is garbage collected.
- The whole input and output of a call cross the JavaScript boundary as copies.
- There are no prebuilt binaries for Windows, Linux arm64, musl or Intel Macs.

## Build from source

You need Node.js 22.13 or later, a C compiler, and the Blood toolchain:

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh --version 0.0.26
export PATH="$HOME/.blood/bin:$PATH"

npm install
blood pkg fetch
npm run build
npm test
```

`blood pkg fetch` downloads the `md` package pinned in `package.lock`. `npm run build` compiles `src/lib.blood` to `md-blood.<platform>.node` and generates `binding.js`, the loader that `index.js` wraps.

## Benchmark

`npm run bench` renders this README, repeated eight times, with md-blood, [marked](https://github.com/markedjs/marked) and [markdown-it](https://github.com/markdown-it/markdown-it). The libraries differ in dialect details and features, so treat the result as an indication.

## How it works

- `src/lib.blood` exports two functions and one class with napi-blood's derives, the functions also in an asynchronous form. `md` is pure Blood with no capabilities and no C code.
- `src/napi_generated.blood` is the Node-API registration, generated by `napi-blood build`. It is committed; do not edit it.
- `napi/` is the napi-blood runtime, vendored by `napi-blood new`.
- `index.js` validates options and adds the `Transform` stream.

## Releasing

See [RELEASING.md](RELEASING.md).

## License

MIT
