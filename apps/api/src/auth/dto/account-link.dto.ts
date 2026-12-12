import { IsEmail, IsString, MinLength } from "class-validator";

export class ResetRequestDto {
  @IsEmail() email!: string;
}

export class AccountLinkDto {
  @IsString() token!: string;
  @IsString() @MinLength(8) password!: string;
}
