import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  AgeRating,
  MediaImageKind,
  MediaStatus,
  MediaType,
  PersonRole,
  QualityBadge,
  UserLocale,
} from "@streamvault/shared";
import { Type } from "class-transformer";
import {
  ArrayUnique,
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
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
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  originalTitle?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() releaseDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) runtimeMinutes?:
    number | null;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{2}$/) country?:
    string | null;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/)
  originalLanguage?: string | null;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/, { each: true })
  audioLanguages?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/, { each: true })
  subtitleLanguages?: string[];
  @ApiPropertyOptional({ enum: AgeRating })
  @IsOptional()
  @IsEnum(AgeRating)
  ageRating?: AgeRating | null;
  @ApiPropertyOptional({ enum: QualityBadge, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(QualityBadge, { each: true })
  qualityBadges?: QualityBadge[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(180) studio?:
    string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(180) network?:
    string | null;
  @ApiPropertyOptional({ enum: MediaStatus })
  @IsOptional()
  @IsEnum(MediaStatus)
  status?: MediaStatus;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() publishAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ["https"], require_protocol: true })
  trailerUrl?: string | null;
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  trailerFileId?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(/^tt\d{7,10}$/) imdbId?:
    string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d+$/) tmdbId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() licenseNote?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() licenseExpiresAt?:
    string | null;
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
  @ApiPropertyOptional({ format: "uuid" }) @IsOptional() @IsUUID() parentId?:
    string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) icon?:
    string | null;
}
export class UpdateGenreDto extends PartialType(GenreDto) {}

export class SlugDto {
  @ApiProperty({ example: "editors-picks" })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(120) slug!: string;
}
export class TagDto extends SlugDto {}
export class PersonDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  photoFileId?: string | null;
}
export class MediaPersonDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID() personId!: string;
  @ApiProperty({ enum: PersonRole })
  @IsEnum(PersonRole) role!: PersonRole;
  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(180) characterName?: string;
  @ApiPropertyOptional()
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}
export class CreditsDto {
  @ApiProperty({ type: [MediaPersonDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MediaPersonDto)
  credits!: MediaPersonDto[];
}
export class MediaImageDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID() fileId!: string;
  @ApiProperty({ enum: MediaImageKind })
  @IsEnum(MediaImageKind) kind!: MediaImageKind;
  @ApiPropertyOptional()
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}
export class CaptionDto {
  @ApiProperty()
  @IsString() @MaxLength(255) caption!: string;
}
export class OrderedIdsDto {
  @ApiProperty({ type: [String], format: "uuid" })
  @IsArray() @ArrayUnique() @IsUUID("all", { each: true }) ids!: string[];
}
export class CollectionDto extends SlugDto {
  @ApiPropertyOptional()
  @IsOptional() @IsBoolean() isPublic?: boolean;
  @ApiPropertyOptional()
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}
export class UpdateCollectionDto extends PartialType(CollectionDto) {}
export class CollectionTranslationDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() @MaxLength(180) title!: string;
  @ApiProperty()
  @IsString() description!: string;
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
