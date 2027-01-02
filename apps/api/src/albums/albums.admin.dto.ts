import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsMimeType, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";

class AlbumLocalizedDto {
  @IsString() @MaxLength(255) km!: string;
  @IsString() @MaxLength(255) en!: string;
}
class AlbumDescriptionDto {
  @IsString() @MaxLength(4000) km!: string;
  @IsString() @MaxLength(4000) en!: string;
}

export class AdminAlbumListDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(["draft", "scheduled", "published", "hidden"]) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class SaveAlbumModelDto {
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(160) slug!: string;
  @ValidateNested() @Type(() => AlbumLocalizedDto) name!: AlbumLocalizedDto;
  @ValidateNested() @Type(() => AlbumDescriptionDto) bio!: AlbumDescriptionDto;
  @IsOptional() @IsUUID() avatarFileId?: string | null;
  @IsOptional() @IsUUID() coverFileId?: string | null;
  @IsIn(["draft", "published"]) status!: "draft" | "published";
  @IsOptional() @IsIn(["general", "mature"]) contentRating?: "general" | "mature";
  @IsOptional() @IsBoolean() telegramSyncEnabled?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(2) telegramFolderId?: number | null;
  @IsOptional() @IsBoolean() telegramArchive?: boolean;
}
export class SaveAlbumCategoryDto {
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(160) slug!: string;
  @ValidateNested() @Type(() => AlbumLocalizedDto) name!: AlbumLocalizedDto;
  @IsOptional() @IsUUID() coverFileId?: string | null;
  @IsIn(["draft", "published"]) status!: "draft" | "published";
}
export class SaveAlbumDto {
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(180) slug!: string;
  @IsUUID() modelId!: string;
  @ValidateNested() @Type(() => AlbumLocalizedDto) title!: AlbumLocalizedDto;
  @ValidateNested() @Type(() => AlbumDescriptionDto) description!: AlbumDescriptionDto;
  @IsOptional() @IsISO8601() albumDate?: string | null;
  @IsIn(["general", "mature"]) rating!: "general" | "mature";
  @IsOptional() @IsBoolean() rightsConfirmed?: boolean;
  @IsOptional() @IsBoolean() telegramSyncEnabled?: boolean;
  @IsIn(["draft", "scheduled", "published", "hidden"]) status!: "draft" | "scheduled" | "published" | "hidden";
  @IsOptional() @IsISO8601() publishAt?: string | null;
  @IsArray() @ArrayMaxSize(30) @ArrayUnique() @IsUUID("4", { each: true }) categoryIds!: string[];
}
export class AddAlbumItemsDto {
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsUUID("4", { each: true }) fileIds!: string[];
}
export class ReorderAlbumItemsDto {
  @IsArray() @ArrayMaxSize(500) @ArrayUnique() @IsUUID("4", { each: true }) ids!: string[];
}
export class AlbumCaptionDto {
  @ValidateNested() @Type(() => AlbumLocalizedDto) caption!: AlbumLocalizedDto;
}
export class AlbumUploadDto {
  @IsString() @MaxLength(255) name!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(4 * 1024 * 1024 * 1024) size!: number;
  @IsMimeType() mime!: string;
  @IsOptional() @IsUUID() folderId?: string | null;
  @IsOptional() @IsString() @Matches(/^-?\d+$/) @MaxLength(80) destinationChatId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) topicId?: number;
  @IsBoolean() keepOriginal!: boolean;
  @IsOptional() @IsBoolean() overrideDestination?: boolean;
}

export class TelegramSyncActionDto {
  @IsOptional() @IsBoolean() confirmMature?: boolean;
}
