import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsHexColor,
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  IsOptional,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";

export class LocalizedTextDto {
  @IsString() @MaxLength(500) km!: string;
  @IsString() @MaxLength(500) en!: string;
}

const optionalImage = () =>
  ValidateIf(
    (_object: object, value: unknown) => value !== null && value !== undefined,
  );

export class BrandingDto {
  @IsString() @MaxLength(100) siteName!: string;
  @ValidateNested() @Type(() => LocalizedTextDto) tagline!: LocalizedTextDto;
  @optionalImage() @IsUUID() logoLight!: string | null;
  @optionalImage() @IsUUID() logoDark!: string | null;
  @optionalImage() @IsUUID() favicon!: string | null;
  @optionalImage() @IsUUID() ogImage!: string | null;
}

export class ThemeDto {
  @IsHexColor() accentColor!: string;
  @IsIn(["dark", "light", "system"]) defaultTheme!: string;
  @IsIn(["small", "medium", "large"]) cornerRadius!: string;
  @IsIn(["inter", "noto-sans-khmer"]) fontChoice!: string;
}

export class PopPaletteDto {
  @IsHexColor() pink!: string;
  @IsHexColor() cyan!: string;
  @IsHexColor() yellow!: string;
  @IsHexColor() lime!: string;
  @IsHexColor() lilac!: string;
}

export class AppearanceDto {
  @IsIn(["classic", "pop"]) layoutStyle!: string;
  @IsBoolean() allowViewerSwitch!: boolean;
  @IsIn(["inherit", "classic", "pop"]) miniAppStyle!: string;
  @IsBoolean() marqueeEnabled!: boolean;
  @ValidateNested() @Type(() => LocalizedTextDto) marqueeText!: LocalizedTextDto;
  @ValidateNested() @Type(() => LocalizedTextDto) heroHeadline!: LocalizedTextDto;
  @ValidateNested() @Type(() => PopPaletteDto) palette!: PopPaletteDto;
}

export class HomeSectionDto {
  @IsString() @MaxLength(80) id!: string;
  @IsIn(["hero", "genre", "collection", "trending", "new", "continue"])
  type!: string;
  @IsBoolean() enabled!: boolean;
  @ValidateNested() @Type(() => LocalizedTextDto) title!: LocalizedTextDto;
  @ValidateIf((_object: object, value: unknown) => value != null)
  @IsString()
  @MaxLength(120)
  genreSlug!: string | null;
  @ValidateIf((_object: object, value: unknown) => value != null)
  @IsString()
  @MaxLength(120)
  collectionSlug!: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsUUID("4", { each: true })
  mediaIds?: string[];
}
export class HomeDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => HomeSectionDto)
  sections!: HomeSectionDto[];
}

export class MenuLinkDto {
  @IsString() @MaxLength(80) id!: string;
  @ValidateNested() @Type(() => LocalizedTextDto) label!: LocalizedTextDto;
  @Matches(/^(\/[a-zA-Z0-9/_?&=.%#-]*|https:\/\/[^\s]+)$/) href!: string;
  @IsBoolean() external!: boolean;
  @IsBoolean() enabled!: boolean;
}
export class MenuDto {
  @IsBoolean() showGenreMegaMenu!: boolean;
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => MenuLinkDto)
  links!: MenuLinkDto[];
}

export class KeywordsDto {
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) km!: string[];
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) en!: string[];
}
export class SeoDto {
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  titleTemplate!: LocalizedTextDto;
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  description!: LocalizedTextDto;
  @ValidateNested() @Type(() => KeywordsDto) keywords!: KeywordsDto;
}

export class SocialLinkDto {
  @IsString() @MaxLength(80) platform!: string;
  @IsUrl({ require_protocol: true, protocols: ["https"] }) url!: string;
}
export class SocialFooterDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SocialLinkDto)
  socialLinks!: SocialLinkDto[];
  @ValidateNested() @Type(() => LocalizedTextDto) footerText!: LocalizedTextDto;
  @ValidateIf((_object: object, value: unknown) => value != null)
  @IsEmail()
  contactEmail!: string | null;
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  copyrightText!: LocalizedTextDto;
}

export class LanguagesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @IsIn(["km", "en"], { each: true })
  enabled!: string[];
  @IsIn(["km", "en"]) defaultLanguage!: string;
}

export class AnnouncementDto {
  @IsBoolean() enabled!: boolean;
  @ValidateNested() @Type(() => LocalizedTextDto) text!: LocalizedTextDto;
  @ValidateIf((_object: object, value: unknown) => value != null)
  @IsISO8601()
  startsAt!: string | null;
  @ValidateIf((_object: object, value: unknown) => value != null)
  @IsISO8601()
  endsAt!: string | null;
}
export class AccessDto {
  @IsBoolean() maintenanceMode!: boolean;
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  maintenanceMessage!: LocalizedTextDto;
  @IsBoolean() registrationOpen!: boolean;
  @ValidateNested() @Type(() => AnnouncementDto) announcement!: AnnouncementDto;
}

export class PlayerDto {
  @IsIn(["auto", "480p", "720p", "1080p"]) defaultQuality!: string;
  @IsBoolean() autoplayNext!: boolean;
  @IsString() @MaxLength(100) watermarkText!: string;
}

export class FeedDto {
  @IsBoolean() enabled!: boolean;
  @ValidateNested() @Type(() => LocalizedTextDto) title!: LocalizedTextDto;
  @IsBoolean() showInMenu!: boolean;
  @IsArray() @ArrayMaxSize(30) @IsUUID("4", { each: true }) pinnedMediaIds!: string[];
}

export class AlbumsDto {
  @IsBoolean() enabled!: boolean;
  @IsBoolean() showInMenu!: boolean;
  @IsBoolean() requireAgeGate!: boolean;
  @IsOptional() @IsIn(["grid", "stack"]) defaultView?: "grid" | "stack";
}

export class TelegramSyncDto {
  @IsBoolean() enabled!: boolean;
  @IsIn(["document", "media"]) sendAs!: "document" | "media";
  @IsIn(["both", "en", "km"]) captionLanguages!: "both" | "en" | "km";
  @IsBoolean() syncMature!: boolean;
  @IsIn(["nothing"]) onDelete!: "nothing";
}

export class UpdateSettingDto {
  @IsInt() @Min(1) version!: number;
  @IsObject() value!: Record<string, unknown>;
}

export const groupDtoClasses = {
  branding: BrandingDto,
  theme: ThemeDto,
  appearance: AppearanceDto,
  home: HomeDto,
  menu: MenuDto,
  seo: SeoDto,
  socialFooter: SocialFooterDto,
  languages: LanguagesDto,
  access: AccessDto,
  player: PlayerDto,
  feed: FeedDto,
  albums: AlbumsDto,
  telegramSync: TelegramSyncDto,
} as const;
