import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from "class-validator";
import { TelegramChannelKind } from "@streamvault/shared";

export class RegisterChannelDto {
  @Matches(/^\d+$/)
  telegramChannelId!: string;

  @IsOptional()
  @Matches(/^-?\d+$/)
  accessHash?: string;

  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsEnum(TelegramChannelKind)
  kind?: TelegramChannelKind;
}
