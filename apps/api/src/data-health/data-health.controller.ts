import { Controller, Get, Inject, Query } from "@nestjs/common";
import type { DataHealthReportDto } from "@smartfood/shared";
import { DataHealthService } from "./data-health.service.js";

@Controller("data-health")
export class DataHealthController {
  constructor(@Inject(DataHealthService) private readonly dataHealth: DataHealthService) {}

  @Get()
  async get(@Query("cityId") cityId = "moscow"): Promise<DataHealthReportDto> {
    return this.dataHealth.getReport(cityId);
  }
}
