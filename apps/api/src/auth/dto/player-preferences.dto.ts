import { Type } from "class-transformer";
import { IsIn, IsInt, Max, Min, ValidateNested } from "class-validator";
import type { CaptionPreferences, PlayerPreferences } from "@streamvault/shared";

export class CaptionPreferencesDto implements CaptionPreferences {
  @IsIn(["S", "M", "L", "XL"])
  fontSize!: "S" | "M" | "L" | "XL";

  @IsIn(["white", "yellow", "cyan"])
  textColor!: "white" | "yellow" | "cyan";

  @IsIn(["none", "semi", "solid"])
  background!: "none" | "semi" | "solid";

  @IsInt() @Min(0) @Max(100)
  backgroundOpacity!: number;

  @IsIn(["khmer", "sans", "serif", "mono"])
  fontFamily!: "khmer" | "sans" | "serif" | "mono";

  @IsIn(["none", "shadow", "outline"])
  edge!: "none" | "shadow" | "outline";

  @IsInt() @Min(0) @Max(30)
  verticalPosition!: number;

  @IsInt() @Min(-10) @Max(10)
  delaySeconds!: number;
}

export class PlayerPreferencesDto implements PlayerPreferences {
  @IsIn(["auto", "480p", "720p", "1080p"])
  quality!: "auto" | "480p" | "720p" | "1080p";

  @IsIn(["off", "km", "en"])
  subtitleLanguage!: "off" | "km" | "en";

  @ValidateNested() @Type(() => CaptionPreferencesDto)
  captions!: CaptionPreferencesDto;
}
