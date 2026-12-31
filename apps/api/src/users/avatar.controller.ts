import { Controller, Get, Inject, Param, ParseUUIDPipe, Res } from "@nestjs/common";
import { DataSource } from "typeorm";
import { UserAvatar } from "./user-avatar.entity";

@Controller("avatars")
export class AvatarController {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  @Get(":id")
  async image(@Param("id", ParseUUIDPipe) id: string,
    @Res() response: { setHeader: (name: string, value: string) => void; end: (data: Buffer) => void; redirect: (status: number, url: string) => void }) {
    const avatar = await this.db.getRepository(UserAvatar).findOneBy({ id });
    if (!avatar) { response.redirect(302, `/files/${id}/thumbnail`); return; }
    response.setHeader("Content-Type", avatar.mime);
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(avatar.data);
  }
}
