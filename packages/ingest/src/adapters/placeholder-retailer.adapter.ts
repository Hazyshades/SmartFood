import type { RetailerCode } from "@smartfood/shared";
import type {
  CityContext,
  NormalizedProductInput,
  RawProductSnapshotInput,
  RetailerAdapter,
  SourceCatalogItem,
} from "../types.js";

export class PlaceholderRetailerAdapter implements RetailerAdapter {
  constructor(
    readonly retailerCode: RetailerCode,
    readonly retailerName: string,
  ) {}

  async fetchCatalog(_city: CityContext): Promise<SourceCatalogItem[]> {
    return [];
  }

  async fetchProductDetails(sourceProductId: string): Promise<unknown> {
    throw new Error(`${this.retailerName} adapter is registered but network fetching is not implemented yet: ${sourceProductId}`);
  }

  mapToRawSnapshot(_input: unknown, _city: CityContext): RawProductSnapshotInput {
    throw new Error(`${this.retailerName} placeholder adapter cannot map raw snapshots.`);
  }

  extractNormalizedFields(_snapshot: RawProductSnapshotInput): NormalizedProductInput {
    throw new Error(`${this.retailerName} placeholder adapter cannot normalize fields.`);
  }
}
