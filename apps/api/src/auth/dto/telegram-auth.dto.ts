import { IsString, MaxLength } from "class-validator";

export class TelegramAuthDto {
  @IsString()
  @MaxLength(8192)
  initData!: string;
}

export class TelegramBrowserAuthDto {
  @IsString()
  @MaxLength(8192)
  data!: string;
}
