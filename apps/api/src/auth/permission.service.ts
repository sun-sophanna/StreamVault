import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { SYSTEM_ROLE_PERMISSIONS, type Permission } from "@streamvault/shared";
import { Repository } from "typeorm";
import { Role } from "../users/role.entity";
import { User } from "../users/user.entity";

@Injectable()
export class PermissionService {
  constructor(@InjectRepository(Role) private readonly roles: Repository<Role>) {}

  async forUser(user: Pick<User, "role" | "roleId">): Promise<Permission[]> {
    if (user.roleId) {
      const role = await this.roles.findOneBy({ id: user.roleId });
      if (role) return role.permissions;
    }
    return [...SYSTEM_ROLE_PERMISSIONS[user.role]];
  }
}
