import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, concatMap, from } from "rxjs";
import { AuditService } from "./audit.service";
import { AuthenticatedRequest } from "../auth/auth.types";

interface AuditRequest extends AuthenticatedRequest {
  method: string;
  originalUrl: string;
  route?: { path?: string };
  params: Record<string, string>;
  body?: Record<string, unknown>;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuditRequest>();
    if (request.method === "GET") return next.handle();
    return next
      .handle()
      .pipe(concatMap((result: unknown) => from(this.record(request, result))));
  }

  private async record(
    request: AuditRequest,
    result: unknown,
  ): Promise<unknown> {
    const route = request.route?.path ?? "unknown";
    const parts = (request.originalUrl.split("?")[0] ?? "")
      .split("/")
      .filter(Boolean);
    const segment =
      parts[0] === "admin" ? (parts[2] ?? "media") : (parts[0] ?? "unknown");
    const targetId = request.params.id ?? this.resultId(result);
    const body = request.body ?? {};
    const details: Record<string, unknown> = { route };
    for (const key of [
      "name",
      "folderId",
      "ids",
      "isPublished",
      "genreIds",
      "locale",
      "number",
    ]) {
      if (body[key] !== undefined) details[key] = body[key];
    }
    const action =
      request.method === "PATCH" && segment === "files"
        ? body.name !== undefined && body.folderId !== undefined
          ? "file.rename_move"
          : body.name !== undefined
            ? "file.rename"
            : "file.move"
        : parts[0] === "files" && parts[1] === "bulk"
          ? `file.bulk_${parts[2]}`
          : `${segment}.${request.method.toLowerCase()}`;
    await this.audit.record(
      request.user.id,
      action,
      segment,
      targetId,
      details,
    );
    return result;
  }

  private resultId(result: unknown): string | null {
    if (
      result &&
      typeof result === "object" &&
      "id" in result &&
      typeof result.id === "string"
    )
      return result.id;
    return null;
  }
}
