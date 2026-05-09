import { Controller, Get, Inject } from "@nestjs/common";
import type { CityDto } from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("cities")
export class CitiesController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<CityDto[]> {
    const cities = await this.prisma.city.findMany({ orderBy: { name: "asc" } });
    return cities.map((city) => ({
      id: city.id,
      name: city.name,
      timezone: city.timezone,
    }));
  }
}
