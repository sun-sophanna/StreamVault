import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { SkipThrottle } from "@nestjs/throttler";
import { Readable } from "node:stream";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CreateUploadDto } from "./files.dto";
import { UploadService } from "./upload.service";

@ApiTags("uploads")
@ApiBearerAuth()
@Controller("uploads")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
export class UploadsController {
  constructor(@Inject(UploadService) private readonly uploads: UploadService) {}

  @Post()
  create(@Body() dto: CreateUploadDto, @Req() request: AuthenticatedRequest) {
    return this.uploads.create(dto, request.user.id);
  }

  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.uploads.get(id);
  }

  @Delete(":id")
  @HttpCode(204)
  cancel(@Param("id", ParseUUIDPipe) id: string) {
    return this.uploads.cancel(id);
  }

  @Patch(":id")
  @SkipThrottle()
  @ApiConsumes("application/octet-stream")
  @ApiHeader({ name: "Content-Range", description: "bytes start-end/total" })
  @ApiBody({ schema: { type: "string", format: "binary" } })
  append(
    @Param("id", ParseUUIDPipe) id: string,
    @Headers("content-range") contentRange: string | undefined,
    @Req() request: Readable & AuthenticatedRequest,
  ) {
    return this.uploads.append(id, contentRange, request);
  }

  @Post(":id/complete")
  @HttpCode(202)
  complete(@Param("id", ParseUUIDPipe) id: string) {
    return this.uploads.complete(id);
  }
}
