import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBooleanString,
  IsIn,
  IsInt,
  IsMimeType,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;

export class CreateFolderDto {
  @ApiProperty()
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class UpdateFolderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class FolderQueryDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({
    description: "Include every folder for tree navigation",
  })
  @IsOptional()
  @IsBooleanString()
  all?: string;
}

export class FileQueryDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  folderId?: string;

  @ApiPropertyOptional({ description: "Show only files at the library root" })
  @IsOptional()
  @IsBooleanString()
  rootOnly?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  q?: string;

  @ApiPropertyOptional({
    description: "MIME type prefix: video, image, audio, or application",
  })
  @IsOptional()
  @IsIn(["video", "image", "audio", "application"])
  type?: string;

  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({
    enum: [
      "createdAt:desc",
      "createdAt:asc",
      "name:asc",
      "name:desc",
      "size:asc",
      "size:desc",
    ],
  })
  @IsOptional()
  @IsIn([
    "createdAt:desc",
    "createdAt:asc",
    "name:asc",
    "name:desc",
    "size:asc",
    "size:desc",
  ])
  sort = "createdAt:desc";
}

export class UpdateFileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}

export class BulkMoveDto {
  @ApiProperty({ type: [String], format: "uuid" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  ids!: string[];

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}

export class BulkDeleteDto {
  @ApiProperty({ type: [String], format: "uuid" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  ids!: string[];
}

export class CreateUploadDto {
  @ApiProperty()
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ maximum: MAX_FILE_BYTES })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_FILE_BYTES)
  size!: number;

  @ApiProperty({ example: "video/mp4" })
  @IsMimeType()
  mime!: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}
