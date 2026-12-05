import { describe, expect, test } from "vitest";
import { isGithubUrl } from "../../src/shared/navigation/is-github-url.ts";

describe("isGithubUrl", () => {
  test.each([
    "https://github.com/gonzalomartinperez/portfolio",
    "https://www.github.com/gonzalomartinperez",
    "https://GitHub.com/x",
  ])("accepts %s", (href) => {
    expect(isGithubUrl(href)).toBe(true);
  });

  test.each([
    "https://github.com.evil.example/x",
    "https://github.com@evil.example/x",
    "https://evilgithub.com/x",
    "https://evil.example/github.com",
    "http://github.com/x",
    "javascript:alert(1)",
    "//github.com/x",
    "github.com/x",
    "",
  ])("rejects %s", (href) => {
    expect(isGithubUrl(href)).toBe(false);
  });
});
