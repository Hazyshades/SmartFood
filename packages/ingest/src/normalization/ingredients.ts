import { flagLabels, type IngredientFlagDto, type IngredientFlagKey } from "@smartfood/shared";
import { normalizeForSearch, normalizeWhitespace } from "./text.js";

interface FlagRule {
  key: IngredientFlagKey;
  positive: RegExp[];
  negative?: RegExp[];
}

const rules: FlagRule[] = [
  {
    key: "contains_palm_oil",
    positive: [
      /пальмов\w*\s+(?:масл|жир|олеин)/i,
      /(?:масл|жир|олеин)\w*\s+пальмов/i,
      /palm\s+oil/i,
      /palm\s+olein/i,
    ],
  },
  {
    key: "contains_added_sugar",
    positive: [
      /(^|[\s,.;:()])сахар(?:\s|$|[,.;:)])/i,
      /сахарн\w+\s+сироп/i,
      /глюкоз\w*(?:\s*-\s*)?фруктоз\w*\s+сироп/i,
      /сироп\s+(?:глюкоз|фруктоз|инверт)/i,
      /мальтодекстрин/i,
      /декстроз/i,
      /fructose/i,
      /glucose/i,
      /(^|\W)sugar/i,
    ],
    negative: [/без\s+сахара/i, /no\s+added\s+sugar/i, /sugar\s+free/i],
  },
  {
    key: "contains_sweetener",
    positive: [
      /подсластител/i,
      /аспартам/i,
      /сукралоз/i,
      /стеви/i,
      /эритрит/i,
      /сорбит/i,
      /ксилит/i,
      /acesulfame/i,
      /aspartame/i,
      /sucralose/i,
      /stevia/i,
    ],
  },
  {
    key: "contains_gluten",
    positive: [/глютен/i, /клейковин/i, /пшенич/i, /пшениц/i, /рожь/i, /ячмен/i, /barley/i, /wheat/i, /gluten/i],
    negative: [/без\s+глютена/i, /gluten\s+free/i],
  },
];

/**
 * Stubs retailers use where a product has no composition. Treating these as a
 * real composition would emit confident negatives for every flag.
 */
const PLACEHOLDER_COMPOSITIONS: Record<string, true> = {
  "-": true,
  "--": true,
  "—": true,
  "–": true,
  "н/д": true,
  "нет данных": true,
  "нет состава": true,
  "по запросу": true,
  "не указано": true,
  "не указан": true,
  "нет информации": true,
  "информация не указана": true,
  "состав не указан": true,
  "состав неизвестен": true,
  "состав не предоставлен": true,
  "состав не доступен": true,
  "без состава": true,
  "n/a": true,
  "na": true,
  "none": true,
  "unknown": true,
  "нет": true,
};

const PLACEHOLDER_COMPOSITION_PATTERNS = [
  /состав\s+(не\s+)?(указан|неизвестен|не предоставлен|отсутствует)/u,
  /нет\s+данных\s+о\s+составе/u,
  /состав\s+не\s+доступен/u,
];

/**
 * Conservative by design: only short strings qualify, so a stub phrase inside
 * a genuine ingredient list is still treated as data.
 */
function isPlaceholderComposition(text: string): boolean {
  if (!text) {
    return true;
  }
  if (text.length > 60) {
    return false;
  }
  return PLACEHOLDER_COMPOSITIONS[text] === true
    || PLACEHOLDER_COMPOSITION_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Removes negative claims ("без сахара", "gluten free") from the corpus used
 * for positive matching. The ingredient list must still win when it genuinely
 * contains the substance, so positives are not simply demoted below negatives.
 */
function stripNegativeClaims(rule: FlagRule, text: string): string {
  if (!rule.negative?.length) {
    return text;
  }
  let stripped = text;
  for (const pattern of rule.negative) {
    const global = new RegExp(pattern.source, `${pattern.flags.replaceAll("g", "")}g`);
    stripped = stripped.replace(global, " ");
  }
  return normalizeWhitespace(stripped);
}

function findMatches(text: string, patterns: RegExp[]): string[] {
  const out = new Set<string>();
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[0]) {
      out.add(normalizeWhitespace(match[0]));
    }
  }
  return [...out];
}

export function deriveIngredientFlags(input: {
  ingredientsText: string | null;
  marketingText?: string | null;
}): IngredientFlagDto[] {
  const ingredients = normalizeForSearch(input.ingredientsText);
  const marketing = normalizeForSearch(input.marketingText);
  const fullText = [ingredients, marketing].filter(Boolean).join(" ");
  const hasIngredients = ingredients.length > 0;
  const hasRealIngredients = hasIngredients && !isPlaceholderComposition(ingredients);
  const compositionIsStub = hasIngredients && !hasRealIngredients;

  return rules.map((rule) => {
    const positiveMatches = findMatches(stripNegativeClaims(rule, ingredients || fullText), rule.positive);
    const negativeMatches = rule.negative ? findMatches(fullText, rule.negative) : [];

    if (positiveMatches.length > 0) {
      return {
        key: rule.key,
        label: flagLabels[rule.key],
        value: true,
        confidence: hasRealIngredients ? "confirmed" : "likely",
        matchedTerms: positiveMatches,
        reason: `Найдено в ${hasRealIngredients ? "составе" : "описании"}: ${positiveMatches.join(", ")}`,
      };
    }

    if (negativeMatches.length > 0) {
      return {
        key: rule.key,
        label: flagLabels[rule.key],
        value: false,
        confidence: hasRealIngredients ? "confirmed" : "likely",
        matchedTerms: negativeMatches,
        reason: `Источник заявляет отсутствие признака: ${negativeMatches.join(", ")}`,
      };
    }

    if (hasRealIngredients) {
      return {
        key: rule.key,
        label: flagLabels[rule.key],
        value: false,
        confidence: "likely",
        matchedTerms: [],
        reason: "В составе не найдено известных синонимов признака.",
      };
    }

    return {
      key: rule.key,
      label: flagLabels[rule.key],
      value: null,
      confidence: "unknown",
      matchedTerms: [],
      reason: compositionIsStub
        ? "Источник не содержит состава — признак не определён."
        : "Нет состава, чтобы подтвердить или исключить признак.",
    };
  });
}
