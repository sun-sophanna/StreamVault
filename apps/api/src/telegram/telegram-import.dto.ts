import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export enum ImportMode {
  Copy = "copy",
  Reference = "reference",
}

export class ScanImportDto {
  @ApiProperty({
    description: "Joined channel/group username, invite link, or ID",
  })
  @IsString()
  @MaxLength(512)
  source!: string;

  @ApiPropertyOptional({ description: "Last scanned message ID" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cursor?: number;

  @ApiPropertyOptional({ default: 25, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;

  @ApiPropertyOptional({ enum: ["video", "image"] })
  @IsOptional()
  @IsIn(["video", "image"])
  type?: "video" | "image";

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minSize?: number;

  @ApiPropertyOptional({ format: "date-time" })
  @IsOptional()
  @IsISO8601()
  fromDate?: string;

  @ApiPropertyOptional({ format: "date-time" })
  @IsOptional()
  @IsISO8601()
  toDate?: string;
}

export class CommitImportDto {
  @ApiProperty()
  @IsString()
  @MaxLength(512)
  source!: string;

  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  messageIds!: number[];

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @ApiPropertyOptional({ enum: ImportMode, default: ImportMode.Copy })
  @IsOptional()
  @IsEnum(ImportMode)
  mode: ImportMode = ImportMode.Copy;
}
