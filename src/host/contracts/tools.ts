/**
 * Structural contract for the DSH tool registry, declared locally.
 *
 * The service is mounted by `dsh-base` (`ctx.tools`) and is present in the
 * installed 0.4.0-rc.2 runtime, but `@deepseek-ai/dsh-tools` is not a dependency
 * of this package, so its declaration is not in this program. This file
 * restates only the subset the plugin calls, exactly like
 * `src/client/contracts/shortcuts.ts` does for the shortcut service:
 * `register()`'s shape, the definition/output contract, and the calling-agent
 * fields scope enforcement reads.
 *
 * Authoritative shapes in the installed 0.4.0-rc.2 declarations:
 * - `@deepseek-ai/dsh-tools/lib/types/index.d.ts` — `ToolsService.register`
 *   takes one `ToolDefinition` and returns the exact disposer. The runtime
 *   routes registrations through roots and per-agent scopes; this plugin still
 *   registers globally and enforces its own consent and scope in the handler
 *   (W12).
 * - `@deepseek-ai/dsh-tools/lib/types/contracts.d.ts` — `ToolDefinition`,
 *   `ToolOutputDefinition`, `ToolRunContext`, `ToolExecutionInput`.
 * - `@deepseek-ai/dsh-tools/lib/types/schema.d.ts` — `defineTool` options,
 *   which compile to this same `ToolDefinition`.
 * - `@deepseek-ai/dsh-tools/lib/types/json-schema.d.ts` — the enforced schema
 *   subset (`JsonSchemaNode`).
 *
 * Replaced by the real imports the day the package is added as a dependency.
 *
 * workaround: W16 — see `docs/workaround-ledger.md`.
 */
import type { Context } from '@deepseek-ai/cordis'

/**
 * One text content block.
 *
 * `@deepseek-ai/dsh-llm` `TextBlock` is exactly `{ type: 'text'; text: string }`
 * (0.4.0-rc.2 `dsh-llm/lib/types/types.d.ts`).
 */
export interface ToolTextBlock {
  readonly type: 'text'
  readonly text: string
}

/** Content block subset this plugin emits from `output.render`. */
export type ToolContentBlock = ToolTextBlock

/**
 * One raw JSON Schema node in the runtime's enforced subset.
 *
 * The subset is deliberately closed (0.4.0-rc.2 `dsh-tools`
 * `lib/types/json-schema.d.ts`): a single `type`, `oneOf`, object
 * `properties`/`required`/boolean `additionalProperties`, array `items`,
 * scalar `enum`/`const`, plus `description`/`title`/`default`/`examples`
 * annotations. This local restatement declares only the keywords the plugin
 * uses, omitting the `default`/`examples` annotations. Numeric bounds such as
 * `minimum`/`maximum` are unsupported — the tool descriptions state the ranges
 * and `execute` enforces them.
 */
export interface ToolJsonSchema {
  readonly type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null'
  readonly oneOf?: readonly ToolJsonSchema[]
  readonly properties?: Readonly<Record<string, ToolJsonSchema>>
  readonly required?: readonly string[]
  readonly additionalProperties?: boolean
  readonly items?: ToolJsonSchema
  readonly enum?: readonly (string | number | boolean | null)[]
  readonly const?: string | number | boolean | null
  readonly description?: string
  readonly title?: string
}

/**
 * The calling Agent fields a tool body may read.
 *
 * `Agent` in 0.4.0-rc.2 exposes `id`
 * (`@deepseek-ai/dsh-agent/lib/types/types.d.ts`); the live runtime augments it
 * with `session` (`lib/types/runtime-types.d.ts`). `Session` carries `id` and
 * `header` (`@deepseek-ai/dsh-session/lib/types/session.d.ts`), and
 * `header.cwd` is the session's validated workspace path
 * (`@deepseek-ai/dsh-session/lib/types/types.d.ts`). All fields are optional
 * here because a tool must behave safely when the executor supplies no caller
 * identity.
 */
export interface ToolCallingAgent {
  /** Session-backed agent identity (the Session id). */
  readonly id?: string
  /** The live Session this agent drives. */
  readonly session?: {
    readonly id?: string
    readonly header?: { readonly cwd?: string }
  }
}

/**
 * Execution context handed to {@link ToolDefinition.execute}.
 *
 * The full 0.4.0-rc.2 `ToolRunContext` extends `ToolExecution` (call identity,
 * arguments, signal, `deferContext()`, `concludeTurn()`). These read tools use
 * only the calling agent; the rest is intentionally not restated.
 */
export interface ToolRunContext {
  /** The Agent on whose behalf the call runs (set by the agent loop). */
  readonly agent?: ToolCallingAgent
  /** Caller cancellation; unused by synchronous store reads. */
  readonly signal?: AbortSignal
}

/** One registered tool's output contract (`ToolOutputDefinition`). */
export interface ToolOutputDefinition {
  /** Raw JSON Schema enforced against every successful canonical value. */
  readonly schema: ToolJsonSchema
  /**
   * Pure projection from validated arguments and canonical value to
   * model-facing content. Must be total and side-effect free.
   * @param args - validated model arguments.
   * @param value - canonical value produced by {@link ToolDefinition.execute}.
   * @returns the model-facing content blocks.
   */
  render(args: unknown, value: unknown): ToolContentBlock[]
  /**
   * Pure replayable presentation projection persisted as `tool/result.meta`
   * and read by the Web `tool.call.toolview` card. Optional in the runtime;
   * when declared it MUST return lossless JSON (the 0.4.0-rc.2 pipeline rejects
   * a non-lossless projection), so the plugin always returns an object here.
   * @param args - validated model arguments.
   * @param value - canonical value produced by {@link ToolDefinition.execute}.
   * @returns the UI metadata payload.
   */
  presentationMeta?(args: unknown, value: unknown): unknown
}

/**
 * One registry-ready tool (`ToolDefinition`), minus the fields this plugin
 * does not use. The 0.4.0-rc.2 definition also carries execution and
 * presentation fields (`projectContent`, `finalizeContent`, `presentCall`,
 * `presentResult`, `timeoutMs`) plus `guidance`, `host`, `origin`, and
 * `resolveHost`.
 */
export interface ToolDefinition {
  /** Unique model-facing tool name, lowercase `snake_case`. */
  readonly name: string
  /** Model-facing description; owns per-tool semantics. */
  readonly description: string
  /** Raw JSON Schema for the implicit open parameter object. */
  readonly parameters: ToolJsonSchema
  /** Canonical output declaration. */
  readonly output: ToolOutputDefinition
  /**
   * Pure overlap classifier; the read tools are always safe to run together.
   * @param args - validated model arguments.
   * @returns whether the call may join a parallel group.
   */
  isConcurrencySafe?(args: unknown): boolean
  /**
   * Run one accepted call and return its canonical JSON value.
   * @param args - model arguments, validated by the tool itself.
   * @param exec - execution identity (only `agent` is read).
   * @returns the canonical value declared by `output.schema`.
   */
  execute(args: unknown, exec: ToolRunContext): Promise<unknown>
}

/**
 * The registry methods this plugin calls.
 *
 * `register()` takes one definition and returns the exact disposer that
 * unregisters the tool (0.4.0-rc.2 `ToolsService.register`).
 */
export interface ToolService {
  /**
   * Register a tool in the calling scope (globally for this plugin).
   * @param definition - schema, output contract and execution.
   * @returns the exact disposer that unregisters the tool.
   */
  register(definition: ToolDefinition): () => void
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Agent tool registry mounted by the `dsh-base` composition. */
    tools: ToolService
  }
}
