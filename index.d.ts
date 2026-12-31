import type { Transform } from 'node:stream'

/**
 * `document`: HTML5 with heading ids, tables, task lists and `~~strike~~`.
 * `commonmark`: CommonMark 0.31.2.
 * `gfm`: GitHub Flavored Markdown (tables, task lists, strikethrough, autolinks, tag filter).
 */
export type Flavor = 'document' | 'commonmark' | 'gfm'

export interface HtmlOptions {
  /** Default: `'document'`. */
  flavor?: Flavor
  /** Pass raw HTML through instead of escaping it. Only for trusted input. Default: `false`. */
  unsafeHtml?: boolean
  /** Add a unique `id` to every heading. Default: `true` for `'document'`, `false` otherwise. */
  headingIds?: boolean
}

export interface AnsiOptions {
  /** Default: `'document'`. */
  flavor?: Flavor
  /** Terminal width in columns. Default: `80`. */
  width?: number
}

export type StreamOptions =
  | ({ format?: 'html' } & HtmlOptions)
  | ({ format: 'ansi' } & AnsiOptions)

/** Renders Markdown to an HTML fragment. */
export declare function toHtml(markdown: string, options?: HtmlOptions): string

/** Renders Markdown to text styled with ANSI escape sequences. */
export declare function toAnsi(markdown: string, options?: AnsiOptions): string

/** Like `toHtml`, on a thread of the libuv pool. Bad arguments reject the promise. */
export declare function toHtmlAsync(markdown: string, options?: HtmlOptions): Promise<string>

/** Like `toAnsi`, on a thread of the libuv pool. Bad arguments reject the promise. */
export declare function toAnsiAsync(markdown: string, options?: AnsiOptions): Promise<string>

/** Renders a document that arrives in chunks. */
export declare class MarkdownStream {
  constructor(options?: StreamOptions)
  /** Feeds a chunk and returns the output that can no longer change. */
  write(chunk: string | ArrayBufferView | ArrayBuffer): string
  /** Ends the document and returns the remaining output. The stream can then render another document. */
  end(chunk?: string | ArrayBufferView | ArrayBuffer): string
}

/** A `Transform` stream from Markdown to HTML or ANSI text. */
export declare function createStream(options?: StreamOptions): Transform
