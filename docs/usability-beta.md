# Usability beta

This operating plan runs a small R3 beta consistently and turns the first week of anonymous product events into a measurable baseline.

## Context

Sessions use the existing web and mobile catalogue builds. Record observations without account details, contact information, screenshots containing personal data, or analytics identifiers.

## Goals

- Verify that people can search, inspect composition, compare products, and hand off to a retailer without moderator assistance.
- Identify the three most consequential usability barriers before wider rollout.
- Establish the week-one funnel and health baseline in `docs/product-analytics.md`.

## Participants

Recruit 5–8 people who buy packaged groceries at least monthly, use a smartphone, and can read Russian product labels. Include a mix of people who regularly compare ingredients and people who optimize for a quick choice; do not recruit the delivery team or direct household members. Collect no PII beyond first name and city, and use those only for scheduling and session notes.

## Session tasks

Run a 30-minute session with the same city and catalogue availability for every participant. Ask the participant to think aloud; do not explain controls unless the task is abandoned.

1. **Web — поиск состава:** find a product with an ingredient or nutrition requirement and explain how its composition answers the requirement.
2. **Web — сравнение 3 товаров:** select three relevant products, open comparison, and choose one for a stated preference.
3. **Mobile — быстрый выбор:** find a suitable product quickly using search or filters, open its detail, and identify the retailer link.
4. **Mobile — сравнение:** compare two or three products and say which product would be chosen and why.

## Observation protocol

1. Before starting, explain that the product is being tested, not the participant, and obtain verbal consent for anonymous notes.
2. Capture the task start and end, completion status, first hesitation, navigation path, errors, and direct quotes needed to preserve meaning.
3. Do not lead: use neutral prompts such as “What are you looking for now?” and wait at least five seconds before asking a follow-up.
4. After each task, ask for a 1–5 confidence rating and what felt slow, unclear, or missing.
5. Tag each finding with task, platform, severity, and supporting observation; remove first name and city before sharing notes outside the session team.

## Feedback channel

Create a GitHub issue from the [`usability-finding`](https://github.com/Hazyshades/SmartFood/issues/new?template=usability-finding.yml) form for every confirmed finding — one issue per finding, following the fields required by the template. Participants may also use the [Google Form placeholder](https://forms.gle/REPLACE_WITH_BETA_FEEDBACK_FORM); triage form responses into the same issue labels without copying identifying text.

Invitation, confirmation, reminder, and thank-you templates for participants live in [`docs/usability-beta-invitation.md`](./usability-beta-invitation.md) — use them verbatim, replacing every `{PLACEHOLDER}` before sending.

## Baseline checklist

After week 1:

1. Run `npm run report:events -- --days=7 --format=csv` from the repository root.
2. Fill every baseline value in `docs/product-analytics.md` using the seven-day report and its JSON health/time-to-detail fields.
3. Open follow-up GitHub issues for the top 3 UX findings, linking the anonymized observation evidence and relevant funnel step.
