import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider } from "react-i18next";
import { WizardStepper } from "./WizardStepper";
import { wizardDefaults } from "./wizardState";
import type { MediaDraft } from "./useMediaDraft";

test("stepper locks details until video selection", async () => {
  const i18n = i18next.createInstance();
  await i18n.init({ lng: "en", resources: { en: { admin: { wizard: { stepsLabel: "Steps", flow: {
    video: "Video", details: "Details", classification: "Classification", images: "Images", people: "People", review: "Review",
  } } } } } });
  const draft = { step: 0, values: wizardDefaults(), videoCount: 0, stepErrors: [], goToStep: async () => true } as unknown as MediaDraft;
  const html = renderToStaticMarkup(createElement(I18nextProvider, { i18n, children: createElement(WizardStepper, { draft }) }));
  assert.equal((html.match(/disabled=""/gu) ?? []).length, 5);
  assert.match(html, /aria-current="step"/u);
});
