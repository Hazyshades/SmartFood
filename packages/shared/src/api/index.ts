export { buildProductQuery, type ProductQueryInput } from "./build-product-query.js";
export { createApiTransport, type ApiTransport, type ApiTransportOptions, type FetchLike } from "./transport.js";
export {
  createCatalogueClient,
  withV1Base,
  CatalogueResponseValidationError,
  type CatalogueClient,
} from "./catalogue-client.js";
export {
  cityDtoSchema,
  retailerDtoSchema,
  productCardDtoSchema,
  productDetailDtoSchema,
  productsListDtoSchema,
  filtersResponseSchema,
  externalProductDtoSchema,
  barcodeLookupDtoSchema,
  type ProductsListDto,
  type ExternalProductDtoParsed,
  type BarcodeLookupDtoParsed,
} from "./schemas.js";
