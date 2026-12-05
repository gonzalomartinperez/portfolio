import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const IMAGE_BYTE_BUDGET = 60_000;

// Scene textures have their own byte budget (tests/unit/scene-budget.test.ts) and are resized
// by the scene policy (PF-M3-2), so the per-file image budget does not apply to them.
const budgetExempt = /^public\/images\/solar-system\//;

const rasterAllowlist = [
  // Favicons and app icons retain PNG for platform compatibility.
  /^public\/avatar\/face-[^/]+\.png$/i,
  // Open Graph consumers require PNG or JPEG rather than WebP.
  /^public\/social\/[^/]+\.png$/i,
  // Third-party marks stay as delivered; this directory has no byte budget.
  /^public\/brands\/[^/]+\.png$/i,
  // Owner-selected originals served byte-exact, without recompression
  // (docs/assets/company-marks.md and docs/assets/credential-marks.md).
  /^public\/images\/companies\/(rampy-original|teamcubation-original|cooperativa-obrera-100|independent)\.jpg$/,
  /^public\/images\/institutions\/(uns|kognite)\.jpg$/,
];

// Approved public documents are served as issued and hash-pinned in content/public-documents.json.
const issuedDocuments = new Set(["public/certificates/professional-power-skills-2026.png"]);

export type ImageFile = { path: string; bytes: number };

export function auditImages(files: readonly ImageFile[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    if (
      /\.(png|jpe?g)$/i.test(file.path) &&
      !rasterAllowlist.some((rule) => rule.test(file.path)) &&
      !issuedDocuments.has(file.path)
    ) {
      problems.push(`${file.path}: raster is not allowlisted; convert it to WebP.`);
    }
    if (
      /^public\/(images|certificates)\//.test(file.path) &&
      !budgetExempt.test(file.path) &&
      !issuedDocuments.has(file.path) &&
      /\.(png|jpe?g|webp|avif|gif|svg|ico|bmp|tiff?)$/i.test(file.path) &&
      file.bytes > IMAGE_BYTE_BUDGET
    ) {
      problems.push(
        `${file.path}: ${file.bytes} bytes exceeds the ${IMAGE_BYTE_BUDGET}-byte image budget.`,
      );
    }
  }
  return problems;
}

export function publicImageFiles(
  root = fileURLToPath(new URL("../", import.meta.url)),
): ImageFile[] {
  return readdirSync(path.join(root, "public"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const absolute = path.join(entry.parentPath, entry.name);
      return {
        path: path.relative(root, absolute).split(path.sep).join("/"),
        bytes: statSync(absolute).size,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** Runs the audit and reports through the given sinks; returns the process exit code. */
export function runImageAudit(
  files: ImageFile[],
  log: (message: string) => void = console.log,
  error: (message: string) => void = console.error,
): number {
  const problems = auditImages(files);
  if (problems.length) {
    error(`Image audit failed (${problems.length} problems):\n${problems.join("\n")}`);
    return 1;
  }
  log("Image audit passed.");
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = runImageAudit(publicImageFiles());
}
