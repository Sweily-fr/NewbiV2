import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Champs de l'organisation que seul le serveur peut écrire : un client qui
// les envoie à /api/auth/organization/update ou /create ne doit pas pouvoir
// les poser (contournement de l'inscription, cf. pentest du 04/12/2026).
const SERVER_ONLY = ["onboardingCompleted", "siretVerifiedAt"];

const source = readFileSync(
  join(process.cwd(), "src/lib/auth-plugins.js"),
  "utf8",
);

function fieldBlock(name) {
  const match = source.match(
    new RegExp(`\\n\\s+${name}:\\s*\\{([^}]*)\\}`),
  );
  return match?.[1] ?? null;
}

describe("organisation : champs réservés au serveur", () => {
  it.each(SERVER_ONLY)("%s n'est pas modifiable par le client", (name) => {
    const block = fieldBlock(name);
    expect(block).not.toBeNull();
    expect(block).toMatch(/input:\s*false/);
    expect(block).not.toMatch(/input:\s*true/);
  });
});
