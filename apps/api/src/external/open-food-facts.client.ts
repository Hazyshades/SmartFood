import { Injectable } from "@nestjs/common";

@Injectable()
export class OpenFoodFactsClient {
  private readonly userAgent =
    process.env.OPEN_FOOD_FACTS_USER_AGENT ?? "SmartFood/0.1 (set OPEN_FOOD_FACTS_USER_AGENT)";

  async fetchByBarcode(barcode: string): Promise<unknown | null> {
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      return null;
    }
    return response.json();
  }
}
