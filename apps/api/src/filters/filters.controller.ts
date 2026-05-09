import { Controller, Get, Inject } from "@nestjs/common";
import { filterPresets, flagLabels, ingredientFlagKeys, type FilterPresetDto } from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("filters")
export class FiltersController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<{ flags: Array<{ key: string; label: string }>; presets: FilterPresetDto[] }> {
    const dbPresets = await this.prisma.filterPreset.findMany({ orderBy: { name: "asc" } });
    const presets = dbPresets.length
      ? dbPresets.map((preset) => ({
          slug: preset.slug,
          name: preset.name,
          description: preset.description,
          includeFlags: asStringArray(preset.includeFlags) as FilterPresetDto["includeFlags"],
          excludeFlags: asStringArray(preset.excludeFlags) as FilterPresetDto["excludeFlags"],
          minProteinPer100g: preset.minProteinPer100g?.toNumber() ?? null,
          maxCarbsPer100g: preset.maxCarbsPer100g?.toNumber() ?? null,
        }))
      : filterPresets;

    return {
      flags: ingredientFlagKeys.map((key) => ({ key, label: flagLabels[key] })),
      presets,
    };
  }
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
}
