import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { MediaType, UserLocale } from "@streamvault/shared";
import { Type } from "class-transformer";
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class CreateMediaDto {
  @ApiProperty({ enum: MediaType }) @IsEnum(MediaType) type!: MediaType;
  @ApiProperty({ example: "my-movie" })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(200)
  slug!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1888)
  @Max(2200)
  year?: number;
  @ApiPropertyOptional({ minimum: 0, maximum: 10 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(10)
  rating?: number;
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  posterFileId?: string | null;
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  backdropFileId?: string | null;
  @ApiPropertyOptional({ format: "uuid" }) @IsOptional() @IsUUID() fileId?:
    string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublished?: boolean;
}

export class UpdateMediaDto extends PartialType(CreateMediaDto) {}

export class TranslationDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) title!: string;
  @ApiProperty() @IsString() description!: string;
}

export class GenreTranslationDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
}

export class GenreDto {
  @ApiProperty()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  slug!: string;
}

export class GenreIdsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsUUID("all", { each: true })
  genreIds!: string[];
}

export class SeasonDto {
  @ApiProperty() @IsInt() @Min(1) number!: number;
}

export class EpisodeDto {
  @ApiProperty() @IsInt() @Min(1) number!: number;
  @ApiProperty({ format: "uuid" }) @IsUUID() fileId!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) durationSec?:
    number | null;
}

export class UpdateEpisodeDto extends PartialType(EpisodeDto) {}

export class SubtitleDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  mediaId?: string;
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  episodeId?: string;
  @ApiProperty({ format: "uuid" }) @IsUUID() fileId!: string;
  @ApiProperty({ enum: UserLocale }) @IsEnum(UserLocale) locale!: UserLocale;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) label!: string;
}

export class ProgressDto {
  @ApiProperty({ format: "uuid" }) @IsUUID() mediaId!: string;
  @ApiPropertyOptional({ format: "uuid" }) @IsOptional() @IsUUID() episodeId?:
    string | null;
  @ApiProperty() @IsInt() @Min(0) positionSec!: number;
}

export class CatalogQueryDto {
  @ApiPropertyOptional({ enum: UserLocale })
  @IsOptional()
  @IsEnum(UserLocale)
  lang?: UserLocale;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  genre?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) q?: string;
  @ApiPropertyOptional({ enum: MediaType })
  @IsOptional()
  @IsEnum(MediaType)
  type?: MediaType;
  @ApiPropertyOptional()
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  page = 1;
  @ApiPropertyOptional()
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class LocaleQueryDto {
  @ApiPropertyOptional({ enum: UserLocale })
  @IsOptional()
  @IsEnum(UserLocale)
  lang?: UserLocale;
}

export class PublishDto {
  @ApiProperty() @IsBoolean() isPublished!: boolean;
}
