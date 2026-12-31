import "dotenv/config";
import prompts from "prompts";
import { TelegramClient } from "teleproto";
import { StringSession } from "teleproto/sessions";

async function main(): Promise<void> {
  const apiId = Number(process.env.TELEGRAM_API_ID);
  const apiHash = process.env.TELEGRAM_API_HASH;
  if (!Number.isSafeInteger(apiId) || apiId <= 0 || !apiHash) {
    throw new Error(
      "Set TELEGRAM_API_ID and TELEGRAM_API_HASH before logging in",
    );
  }
  const ask = async (
    message: string,
    type: "text" | "password",
  ): Promise<string> => {
    const answer = await prompts({ type, name: "value", message });
    if (typeof answer.value !== "string" || !answer.value)
      throw new Error("Login cancelled");
    return answer.value;
  };
  const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
    connectionRetries: 5,
  });
  try {
    await client.start({
      phoneNumber: () => ask("Phone number (international format)", "text"),
      phoneCode: () => ask("Telegram login code", "text"),
      password: () => ask("Two-step verification password", "password"),
      onError: () => {
        process.stderr.write("Telegram login failed; please try again.\n");
      },
    });
    process.stdout.write(`${client.session.save()}\n`);
  } finally {
    await client.disconnect();
  }
}

void main().catch(() => {
  process.stderr.write("Telegram login could not complete.\n");
  process.exitCode = 1;
});
