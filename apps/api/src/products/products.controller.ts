import { Controller, Get, Inject, NotFoundException, Param, Query } from "@nestjs/common";
import type { BarcodeLookupDto, ProductCardDto, ProductDetailDto } from "@smartfood/shared";
import { ProductsService } from "./products.service.js";
import { parseProductsQuery } from "./query.js";

@Controller("products")
export class ProductsController {
  constructor(@Inject(ProductsService) private readonly products: ProductsService) {}

  @Get()
  async list(@Query() query: Record<string, unknown>): Promise<{ items: ProductCardDto[]; page: number; pageSize: number; total: number }> {
    return this.products.list(parseProductsQuery(query));
  }

  /**
   * Always returns 200 with a `BarcodeLookupDto`. See design D1 in
   * `openspec/changes/introduce-barcode-lookup/design.md`.
   */
  @Get("by-barcode/:barcode")
  async byBarcode(
    @Param("barcode") barcode: string,
    @Query("cityId") cityId = "moscow",
  ): Promise<BarcodeLookupDto> {
    return this.products.lookupBarcode(barcode, cityId);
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
