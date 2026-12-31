import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from "class-validator";

export class ChatsQueryDto {
  @IsOptional() @IsString() @MaxLength(1024) cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 10;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

export class BrowserMediaQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) topicId?: number;
  @IsOptional() @IsIn(["all", "photo", "video"]) type: "all" | "photo" | "video" = "all";
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) cursor?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit = 30;
}

export class BrowserItemDto {
  @IsString() chatId!: string;
  @Type(() => Number) @IsInt() @Min(1) messageId!: number;
}

export class BrowserItemsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => BrowserItemDto)
  items!: BrowserItemDto[];
}

export class BrowserAddDto extends BrowserItemsDto {
  @IsIn(["reference", "copy"]) mode!: "reference" | "copy";
  @IsOptional() @IsUUID() folderId?: string;
}
