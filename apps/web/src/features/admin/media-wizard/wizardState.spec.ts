import assert from "node:assert/strict";
import { test } from "node:test";
import { restoreWizardDraft, stepIssues, wizardDefaults } from "./wizardState";

test("next validates the active step only", () => {
  const values = wizardDefaults("file-id");
  assert.deepEqual(stepIssues(0, values, 1), []);
  assert.deepEqual(stepIssues(1, values, 1), ["title", "slug"]);
  assert.deepEqual(stepIssues(2, values, 1), ["genres"]);
});

test("a saved draft restores its values and step", () => {
  const values = { ...wizardDefaults(), titleEn: "Restored title", slug: "restored-title" };
  const raw = JSON.stringify({ id: "a1848818-1b36-4d59-b848-399fb4b856a0", values, step: 2 });
  assert.deepEqual(restoreWizardDraft(raw), { id: "a1848818-1b36-4d59-b848-399fb4b856a0", values, step: 2 });
  assert.equal(restoreWizardDraft("broken"), null);
});
