import { writeFileSync } from "node:fs";
import path from "node:path";

interface BuildModule {
  identifier(): string;
  modules?: Iterable<BuildModule>;
}
interface BuildChunk {
  files: Iterable<string>;
  groupsIterable: Iterable<ChunkGroup>;
  canBeInitial(): boolean;
}
interface ChunkGroup {
  chunks: Iterable<BuildChunk>;
  childrenIterable: Iterable<ChunkGroup>;
}
interface Compilation {
  chunks: Iterable<BuildChunk>;
  chunkGraph: { getChunkModulesIterable(chunk: BuildChunk): Iterable<BuildModule> };
}
interface Compiler {
  context: string;
  hooks: {
    // biome-ignore lint/suspicious/noExplicitAny: webpack Stats is only read for its compilation
    done: { tap(name: string, callback: (stats: any) => void): void };
  };
}

function containsThree(module: BuildModule): boolean {
  if (/[/\\]node_modules[/\\]three[/\\]/.test(module.identifier())) return true;
  return module.modules ? [...module.modules].some(containsThree) : false;
}

function containsEntry(module: BuildModule, pattern: RegExp): boolean {
  if (pattern.test(module.identifier())) return true;
  return module.modules
    ? [...module.modules].some((child) => containsEntry(child, pattern))
    : false;
}

// Follow chunk groups, including extracted vendors, instead of guessing minified filenames.
export class SceneBudgetPlugin {
  apply(compiler: Compiler) {
    compiler.hooks.done.tap(
      "SceneBudgetPlugin",
      ({ compilation }: { compilation: Compilation }) => {
        const findRoots = (pattern: RegExp) =>
          [...compilation.chunks].filter((chunk) =>
            [...compilation.chunkGraph.getChunkModulesIterable(chunk)].some((module) =>
              containsEntry(module, pattern),
            ),
          );
        const heroRoots = findRoots(/[/\\]hero[/\\]adapters[/\\]scene-runtime\.ts(?:[?|]|$)/);
        const solarRoots = findRoots(/[/\\]solar-system-engine\.ts(?:[?|]|$)/);
        const roots = [...new Set([...heroRoots, ...solarRoots])];
        const threeChunks = [...compilation.chunks].filter((chunk) =>
          [...compilation.chunkGraph.getChunkModulesIterable(chunk)].some(containsThree),
        );
        const threeFiles = [...new Set(threeChunks.flatMap((chunk) => [...chunk.files]))]
          .filter((file) => file.endsWith(".js"))
          .sort();
        const groups = new Set(roots.flatMap((chunk) => [...chunk.groupsIterable]));
        const chunks = new Set(roots);
        for (const group of groups) {
          for (const chunk of group.chunks) chunks.add(chunk);
          for (const child of group.childrenIterable) groups.add(child);
        }
        const files = [...new Set([...chunks].flatMap((chunk) => [...chunk.files]))]
          .filter((file) => file.endsWith(".js"))
          .sort();
        writeFileSync(
          path.join(compiler.context, ".next", "scene-budget.json"),
          `${JSON.stringify(
            {
              entry: "src/features/hero/adapters/scene-runtime.ts",
              entries: [
                "src/features/hero/adapters/scene-runtime.ts",
                "src/features/solar-system/adapters/solar-system-engine.ts",
              ],
              roots: roots.length,
              initial: [...chunks].some((chunk) => chunk.canBeInitial()),
              files,
              threeFiles,
              heroEntryFiles: [...new Set(heroRoots.flatMap((chunk) => [...chunk.files]))]
                .filter((file) => file.endsWith(".js"))
                .sort(),
              solarEntryFiles: [...new Set(solarRoots.flatMap((chunk) => [...chunk.files]))]
                .filter((file) => file.endsWith(".js"))
                .sort(),
            },
            null,
            2,
          )}\n`,
        );
      },
    );
  }
}
