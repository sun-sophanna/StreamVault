import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer from "nodemailer";

@Injectable()
export class EmailService {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  get configured(): boolean {
    return Boolean(this.config.get<string>("SMTP_HOST") && this.config.get<string>("SMTP_FROM"));
  }

  async sendLink(to: string, subject: string, path: string, token: string): Promise<void> {
    if (!this.configured) throw new ServiceUnavailableException("Email delivery is not configured");
    const url = new URL(path, this.config.get<string>("WEB_PUBLIC_URL") ?? this.config.getOrThrow<string>("CORS_ORIGIN"));
    url.searchParams.set("token", token);
    const user = this.config.get<string>("SMTP_USER");
    const password = this.config.get<string>("SMTP_PASSWORD");
    const transport = nodemailer.createTransport({
      host: this.config.getOrThrow<string>("SMTP_HOST"),
      port: this.config.get<number>("SMTP_PORT") ?? 587,
      secure: this.config.get<boolean>("SMTP_SECURE") ?? false,
      auth: user && password ? { user, pass: password } : undefined,
    });
    try {
      await transport.sendMail({
        from: this.config.getOrThrow<string>("SMTP_FROM"),
        to,
        subject,
        text: `${subject}\n\n${url.toString()}\n\nIf you did not request this, ignore this email.`,
      });
    } finally {
      transport.close();
    }
  }
}
