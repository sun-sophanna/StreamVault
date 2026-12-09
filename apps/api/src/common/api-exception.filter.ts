import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";

const errorCodes: Record<number, string> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "RATE_LIMITED",
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<{
      status: (code: number) => { json: (body: unknown) => void };
    }>();
    const request = http.getRequest<{ url: string }>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload =
      exception instanceof HttpException ? exception.getResponse() : null;
    const rawMessage =
      payload && typeof payload === "object" && "message" in payload
        ? payload.message
        : payload;
    const message =
      typeof rawMessage === "string"
        ? rawMessage
        : status === HttpStatus.INTERNAL_SERVER_ERROR
          ? "Internal server error"
          : "Request failed";
    const details =
      Array.isArray(rawMessage) &&
      rawMessage.every((item) => typeof item === "string")
        ? rawMessage
        : undefined;
    const checks =
      payload && typeof payload === "object" && "checks" in payload
        ? payload.checks
        : undefined;
    response.status(status).json({
      statusCode: status,
      error: {
        code:
          errorCodes[status] ??
          (status >= 500 ? "INTERNAL_ERROR" : `HTTP_${status}`),
        message,
        ...(details ? { details } : {}),
        ...(checks ? { checks } : {}),
      },
      path: request.url.split("?")[0],
    });
  }
}
