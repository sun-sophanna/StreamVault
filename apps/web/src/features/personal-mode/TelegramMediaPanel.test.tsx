import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import translations from "../../locales/en/personal.json";
import { TelegramConnectionPanel } from "./TelegramMediaPanel";

vi.mock("teleproto", () => ({
  TelegramClient: class {
    async start(params: { onError: (error: Error) => Promise<boolean> }) {
      await params.onError(new Error("API_ID_INVALID"));
      throw new Error("AUTH_USER_CANCEL");
    }
    async destroy() { return; }
  },
}));
vi.mock("teleproto/sessions", () => ({ StringSession: class { save() { return "test-session"; } } }));

const i18n = createInstance();
beforeAll(async () => {
  await i18n.init({ lng: "en", resources: { en: { personal: translations } }, ns: ["personal"], defaultNS: "personal" });
});

describe("TelegramConnectionPanel", () => {
  it("shows the underlying Telegram error instead of AUTH_USER_CANCEL", async () => {
    render(<I18nextProvider i18n={i18n}><TelegramConnectionPanel client={null} onClientChange={vi.fn()} /></I18nextProvider>);
    const user = userEvent.setup();
    await user.type(screen.getByRole("spinbutton", { name: "Telegram API ID" }), "12345");
    await user.type(screen.getByLabelText("Telegram API hash"), "test-hash");
    await user.click(screen.getByRole("button", { name: "Connect Telegram" }));
    expect((await screen.findByRole("alert")).textContent).toBe("API_ID_INVALID");
  });
});
