import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  AgeRating,
  MediaType,
  QualityBadge,
  UserLocale,
} from "@streamvault/shared";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export enum SearchSort {
  Relevance = "relevance",
  Newest = "newest",
  Rating = "rating",
  Popular = "popular",
  Title = "title",
}

function idList(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (typeof value === "string") return value ? value.split(",") : [];
  if (Array.isArray(value) && value.every((item) => typeof item === "string"))
    return value.flatMap((item: string) => item.split(","));
  return value;
}

export class SearchQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) q?: string;
  @ApiPropertyOptional({ enum: UserLocale })
  @IsOptional()
  @IsEnum(UserLocale)
  lang?: UserLocale;
  @ApiPropertyOptional({ enum: MediaType })
  @IsOptional()
  @IsEnum(MediaType)
  type?: MediaType;
  @ApiPropertyOptional({ type: [String] })
  @Transform(({ value }: { value: unknown }) => idList(value))
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(30)
  @IsUUID("all", { each: true })
  genreIds?: string[];
  @ApiPropertyOptional({ type: [String] })
  @Transform(({ value }: { value: unknown }) => idList(value))
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(30)
  @IsUUID("all", { each: true })
  subgenreIds?: string[];
  @ApiPropertyOptional({ type: [String] })
  @Transform(({ value }: { value: unknown }) => idList(value))
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(30)
  @IsUUID("all", { each: true })
  tagIds?: string[];
  @ApiPropertyOptional()
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1888)
  @Max(2200)
  yearFrom?: number;
  @ApiPropertyOptional()
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1888)
  @Max(2200)
  yearTo?: number;
  @ApiPropertyOptional()
  @Type(() => Number)
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  ratingMin?: number;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{2}$/) country?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/)
  language?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/)
  audioLanguage?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/)
  subtitleLanguage?: string;
  @ApiPropertyOptional({ enum: QualityBadge })
  @IsOptional()
  @IsEnum(QualityBadge)
  quality?: QualityBadge;
  @ApiPropertyOptional({ enum: AgeRating })
  @IsOptional()
  @IsEnum(AgeRating)
  ageRating?: AgeRating;
  @ApiPropertyOptional({ enum: SearchSort })
  @IsOptional()
  @IsEnum(SearchSort)
  sort: SearchSort = SearchSort.Relevance;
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

export class SuggestQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) q = "";
  @ApiPropertyOptional({ enum: UserLocale })
  @IsOptional()
  @IsEnum(UserLocale)
  lang?: UserLocale;
}
