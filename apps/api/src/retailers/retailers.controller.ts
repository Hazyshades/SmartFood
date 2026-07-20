import { Controller, Get, Inject, Query } from "@nestjs/common";
import type { RetailerDto, RetailerCode } from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("retailers")
export class RetailersController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query("cityId") cityId = "moscow"): Promise<RetailerDto[]> {
    const [retailers, offers] = await Promise.all([
      this.prisma.retailer.findMany({ orderBy: { name: "asc" } }),
      this.prisma.productOffer.groupBy({
        by: ["retailerCode"],
        where: { cityId },
        _count: { retailerCode: true },
      }),
    ]);
    const hasData = new Set(offers.map((offer) => offer.retailerCode));
    return retailers.map((retailer) => ({
      code: retailer.code as RetailerCode,
      name: retailer.name,
      hasData: hasData.has(retailer.code),
    }));
  }
}
