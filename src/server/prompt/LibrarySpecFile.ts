import { readFile } from "node:fs/promises";
import path from "node:path";
import type { LibrarySpec, SystemPromptOptions } from "@openuidev/lang-core";

/** What `openui generate --spec` writes: the library spec plus the library's own prompt options. */
export type GeneratedSpec = LibrarySpec & { promptOptions?: SystemPromptOptions };

export class SpecUnavailableError extends Error {}

/**
 * Reads the generated spec on every call, so a regenerated file is picked up
 * without a restart. The file is small next to a model call.
 */
export class LibrarySpecFile {
  constructor(private readonly filePath: string = path.join(process.cwd(), "src", "generated", "spec.json")) {}

  async load(): Promise<GeneratedSpec> {
    let spec: unknown;
    try {
      spec = JSON.parse(await readFile(this.filePath, "utf8"));
    } catch {
      throw new SpecUnavailableError(`Cannot read the library spec at ${this.filePath}. Run "npm run generate".`);
    }
    const components = (spec as { components?: unknown } | null)?.components;
    if (!components || typeof components !== "object" || Object.keys(components).length === 0) {
      throw new SpecUnavailableError(`The library spec at ${this.filePath} lists no components.`);
    }
    return spec as GeneratedSpec;
  }
}
