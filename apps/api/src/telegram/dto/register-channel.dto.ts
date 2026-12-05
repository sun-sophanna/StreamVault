import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from "class-validator";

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
}
