import { writeFileSync } from "node:fs";
import path from "node:path";

type Module = {
  nameForCondition?(): string | null;
  identifier(): string;
  size(): number;
  modules?: Iterable<Module>;
};
type Chunk = { files: Iterable<string> };
type Compiler = {
  context: string;
  name?: string;
  hooks: {
    done: {
      tap(
        name: string,
        callback: (value: {
          compilation: {
            chunks: Iterable<Chunk>;
            chunkGraph: { getChunkModulesIterable(chunk: Chunk): Iterable<Module> };
          };
        }) => void,
      ): void;
    };
  };
};

/** Leaf modules of a (possibly concatenated) module with their source size. */
function* leaves(module: Module): Generator<{ resource: string; size: number }> {
  if (module.modules) {
    for (const child of module.modules) yield* leaves(child);
    return;
  }
  const resource = module.nameForCondition?.() ?? module.identifier();
  yield { resource: resource.split("?")[0] ?? resource, size: module.size() };
}

/**
 * Records which source modules each emitted client chunk contains, for `tools/bundle-attribution.ts`.
 * Enabled only with `BUNDLE_ATTRIBUTION=1`; it writes `.next/bundle-modules.json` and changes no output.
 */
export class BundleAttributionPlugin {
  apply(compiler: Compiler) {
    compiler.hooks.done.tap("BundleAttributionPlugin", ({ compilation }) => {
      const chunks: Record<string, Record<string, number>> = {};
      for (const chunk of compilation.chunks) {
        const sizes: Record<string, number> = {};
        for (const module of compilation.chunkGraph.getChunkModulesIterable(chunk))
          for (const { resource, size } of leaves(module))
            sizes[resource] = (sizes[resource] ?? 0) + size;
        for (const file of chunk.files)
          if (file.endsWith(".js")) chunks[file] = { ...chunks[file], ...sizes };
      }
      writeFileSync(
        path.join(compiler.context, ".next", "bundle-modules.json"),
        `${JSON.stringify({ context: compiler.context, chunks })}\n`,
      );
    });
  }
}
