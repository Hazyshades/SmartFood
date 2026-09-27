import { resolve } from "node:path";
import {
  ProcessRegistry,
  assertBuiltApiExists,
  assertPortAvailable,
  endpointUrl,
  fetchWithTimeout,
  installInterruptCleanup,
  isDirectScript,
  normalizeHttpUrl,
  readPort,
  waitForHttpOk,
  workspaceRoot,
} from "./smoke-utils.js";

const defaultApiPort = 3100;
const missingBarcode = "0000000000000";

type JsonObject = Record<string, unknown>;

export interface ApiSmokeResult {
  apiUrl: string;
  productId: string;
  productName: string;
}

/**
 * Checks the public API against the normal seed. It intentionally discovers a
 * product from the catalogue instead of relying on a generated CUID or time.
 */
export async function verifySeededApi(apiUrl: string): Promise<ApiSmokeResult> {
  const cities = await getJson(endpointUrl(apiUrl, "v1/cities"), "cities");
  const cityList = expectArray(cities.body, "GET /cities response");
  const moscow = expectObject(
    cityList.find((city) => isObject(city) && city.id === "moscow"),
    "the seeded moscow city in GET /cities response",
  );
  expectString(moscow, "name", "the seeded moscow city");
  expectString(moscow, "timezone", "the seeded moscow city");
  console.log("✓ /cities includes moscow");

  const filters = await getJson(endpointUrl(apiUrl, "v1/filters"), "filters");
  const filtersBody = expectObject(filters.body, "GET /filters response");
  const flags = expectArray(filtersBody.flags, "GET /filters response.flags");
  const presets = expectArray(filtersBody.presets, "GET /filters response.presets");
  expect(flags.length > 0, "GET /filters must return at least one flag.");
  expect(presets.length > 0, "GET /filters must return at least one preset.");
  console.log("✓ /filters returns flags and presets");

  const retailers = await getJson(endpointUrl(apiUrl, "v1/retailers?cityId=moscow"), "retailers");
  const retailerList = expectArray(retailers.body, "GET /retailers response");
  const retailerWithData = expectObject(
    retailerList.find((retailer) => isObject(retailer) && retailer.hasData === true),
    "a retailer with data in GET /retailers?cityId=moscow response",
  );
  expectString(retailerWithData, "code", "a retailer with data");
  expectString(retailerWithData, "name", "a retailer with data");
  console.log("✓ /retailers reports seeded data");

  const products = await getJson(endpointUrl(apiUrl, "v1/products?cityId=moscow&pageSize=1"), "products");
  const productsBody = expectObject(products.body, "GET /products response");
  const productList = expectArray(productsBody.items, "GET /products response.items");
  expect(productList.length > 0, "GET /products must return at least one seeded catalogue item.");
  const product = expectObject(productList[0], "the first GET /products item");
  const productId = expectString(product, "id", "the first GET /products item");
  const productName = expectString(product, "name", "the first GET /products item");
  console.log("✓ /products returns a seeded catalogue item");

  const detail = await getJson(endpointUrl(apiUrl, `v1/products/${encodeURIComponent(productId)}`), "product detail");
  const detailBody = expectObject(detail.body, "GET /products/:id response");
  expect(detailBody.id === productId, "GET /products/:id must return the requested product.");
  expectString(detailBody, "name", "GET /products/:id response");
  expectArray(detailBody.offers, "GET /products/:id response.offers");
  console.log("✓ /products/:id returns the discovered product detail");

  // /products/by-barcode is source-aware and always answers 200: a miss is a
  // `match: "none"` envelope, not a 404. See openspec/specs/barcode-lookup.
  const barcode = await requestJson(endpointUrl(apiUrl, `v1/products/by-barcode/${missingBarcode}`));
  expectStatus(barcode, 200, "GET /products/by-barcode/:barcode");
  const barcodeBody = expectObject(barcode.body, "the missing barcode response");
  expectString(barcodeBody, "barcode", "the missing barcode response");
  expect(barcodeBody.match === "none", "An unknown barcode must report match=\"none\".");
  expect(barcodeBody.reason === "not-found", "An unknown barcode must state the reason it was not found.");
  expect(barcodeBody.product === null, "An unknown barcode must not carry a local product.");
  expect(
    barcodeBody.externalProduct === null || barcodeBody.externalProduct === undefined,
    "An unknown barcode must not claim an external product.",
  );
  console.log("✓ /products/by-barcode/:barcode keeps the source-aware 200 contract");

  return { apiUrl, productId, productName };
}

async function runApiSmoke(): Promise<void> {
  const configuredApiUrl = process.env.SMOKE_API_URL;
  if (configuredApiUrl) {
    const apiUrl = normalizeHttpUrl(configuredApiUrl, "SMOKE_API_URL");
    await waitForHttpOk(endpointUrl(apiUrl, "v1/cities"), "SmartFood API");
    const result = await verifySeededApi(apiUrl);
    console.log(`API smoke passed against ${result.apiUrl}.`);
    return;
  }

  const apiPort = readPort("SMOKE_API_PORT", defaultApiPort);
  const apiUrl = `http://127.0.0.1:${apiPort}`;
  assertBuiltApiExists();
  await assertPortAvailable(apiPort, "SmartFood API smoke");

  const registry = new ProcessRegistry();
  const removeInterruptCleanup = installInterruptCleanup(registry);
  try {
    registry.start(process.execPath, [resolve(workspaceRoot, "apps", "api", "dist", "main.js")], "SmartFood API", {
      env: { ...process.env, PORT: String(apiPort) },
    });
    await waitForHttpOk(endpointUrl(apiUrl, "v1/cities"), "SmartFood API");
    const result = await verifySeededApi(apiUrl);
    console.log(`API smoke passed against ${result.apiUrl}.`);
  } finally {
    await registry.stopAll();
    removeInterruptCleanup();
  }
}

async function getJson(url: string, endpoint: string): Promise<{ body: unknown }> {
  const response = await requestJson(url);
  expectStatus(response, 200, `GET /${endpoint}`);
  return { body: response.body };
}

async function requestJson(url: string): Promise<{ status: number; body: unknown; text: string }> {
  const response = await fetchWithTimeout(url);
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      throw new Error(`Expected JSON from ${url}, received: ${truncate(text)}`);
    }
  }
  return { status: response.status, body, text };
}

function expectStatus(response: { status: number; text: string }, expected: number, label: string): void {
  expect(response.status === expected, `${label} must return HTTP ${expected}; received ${response.status}${response.text ? `: ${truncate(response.text)}` : ""}`);
}

function expectArray(value: unknown, label: string): unknown[] {
  expect(Array.isArray(value), `${label} must be an array.`);
  return value;
}

function expectObject(value: unknown, label: string): JsonObject {
  expect(isObject(value), `${label} must be an object.`);
  return value;
}

function expectString(value: JsonObject, key: string, label: string): string {
  const field = value[key];
  expect(typeof field === "string" && field.trim().length > 0, `${label}.${key} must be a non-empty string.`);
  return field;
}

function expect(value: unknown, message: string): asserts value {
  if (!value) {
    throw new Error(message);
  }
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncate(value: string, maxLength = 300): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
}

if (isDirectScript(import.meta.url)) {
  runApiSmoke().catch((error: unknown) => {
    console.error("API smoke failed:", error);
    process.exitCode = 1;
  });
}
