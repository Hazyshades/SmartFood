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
      /sugar/i,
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

  return rules.map((rule) => {
    const positiveMatches = findMatches(ingredients || fullText, rule.positive);
    const negativeMatches = rule.negative ? findMatches(fullText, rule.negative) : [];

    if (positiveMatches.length > 0) {
      return {
        key: rule.key,
        label: flagLabels[rule.key],
        value: true,
        confidence: hasIngredients ? "confirmed" : "likely",
        matchedTerms: positiveMatches,
        reason: `Найдено в ${hasIngredients ? "составе" : "описании"}: ${positiveMatches.join(", ")}`,
      };
    }

    if (negativeMatches.length > 0) {
      return {
        key: rule.key,
        label: flagLabels[rule.key],
        value: false,
        confidence: hasIngredients ? "confirmed" : "likely",
        matchedTerms: negativeMatches,
        reason: `Источник заявляет отсутствие признака: ${negativeMatches.join(", ")}`,
      };
    }

    if (hasIngredients) {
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
      reason: "Нет состава, чтобы подтвердить или исключить признак.",
    };
  });
}
