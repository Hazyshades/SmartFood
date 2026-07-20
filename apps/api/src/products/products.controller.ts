import { Controller, Get, Inject, NotFoundException, Param, Query } from "@nestjs/common";
import type { ProductCardDto, ProductDetailDto } from "@smartfood/shared";
import { ProductsService } from "./products.service.js";
import { parseProductsQuery } from "./query.js";

@Controller("products")
export class ProductsController {
  constructor(@Inject(ProductsService) private readonly products: ProductsService) {}

  @Get()
  async list(@Query() query: Record<string, unknown>): Promise<{ items: ProductCardDto[]; page: number; pageSize: number; total: number }> {
    return this.products.list(parseProductsQuery(query));
  }

  @Get("by-barcode/:barcode")
  async byBarcode(@Param("barcode") barcode: string): Promise<ProductDetailDto> {
    const product = await this.products.findByBarcode(barcode);
    if (!product) {
      throw new NotFoundException(`Product with barcode ${barcode} was not found locally`);
    }
    return product;
  }

  @Get(":id")
  async detail(@Param("id") id: string): Promise<ProductDetailDto> {
    const product = await this.products.findById(id);
    if (!product) {
      throw new NotFoundException(`Product ${id} was not found`);
    }
    return product;
  }
}
