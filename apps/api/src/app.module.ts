import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { envFilePaths } from "./env.js";
import { CitiesController } from "./cities/cities.controller.js";
import { DataHealthController } from "./data-health/data-health.controller.js";
import { EventsController } from "./events/events.controller.js";
import { EventsService } from "./events/events.service.js";
import { DataHealthService } from "./data-health/data-health.service.js";
import { FiltersController } from "./filters/filters.controller.js";
import { ProductsController } from "./products/products.controller.js";
import { ProductsService } from "./products/products.service.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { RetailersController } from "./retailers/retailers.controller.js";
import { OPEN_FOOD_FACTS_FETCH, OpenFoodFactsClient } from "./external/open-food-facts.client.js";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: envFilePaths }), PrismaModule],
  controllers: [CitiesController, RetailersController, FiltersController, ProductsController, DataHealthController, EventsController],
  providers: [
    ProductsService,
    OpenFoodFactsClient,
    { provide: OPEN_FOOD_FACTS_FETCH, useValue: fetch },
    DataHealthService,
    EventsService,
  ],
})
export class AppModule {}
