// VERSA editorial standard for AI-generated question images.
// One wording shared by every image path (Calendar individual + bulk, AI question
// generator, batch creation, regeneration) so the pair rules cannot drift apart.
// Text only: models, providers, dimensions and workflows stay in each function.

export interface ImageBrief {
  question: string;
  chosen: string; // the option this image shows
  other: string; // the paired option, generated in a separate call
  category?: string | null;
}

const clean = (v: string | null | undefined) => String(v ?? "").replace(/\s+/g, " ").trim();

export function editorialImageStandard(brief: ImageBrief): string {
  const question = clean(brief.question);
  const chosen = clean(brief.chosen);
  const other = clean(brief.other);
  const category = clean(brief.category) || "Lifestyle";

  return `VERSA is a consumer decision and collective intelligence platform. This photograph illustrates ONE of the two answer options of a question that real people vote on. Read the complete question and BOTH options before planning the image.

Question: "${question}"
Category: ${category}
THIS IMAGE shows the option: "${chosen}"
The paired image (made separately) shows the option: "${other || "the alternative"}"

1. LITERAL, OPTION-SPECIFIC MEANING
- Show the literal, specific meaning of "${chosen}" in the context of the question: the real place, objects and action it describes. Never a related, adjacent, symbolic or generic scene.
- One-second recognition: someone who sees only this image, with no text, must immediately recognise "${chosen}".
- Nothing that belongs to "${other || "the alternative"}" may appear in this image.
- People are optional. Include them only when their action makes the option clearer. They must be doing what the option describes, unposed and not looking at the camera. Never a neutral portrait or a generic person.

2. A CLEARLY DIFFERENT BUT FAIR PAIR
- The two images must be strongly distinct: different subject, action, objects and environment, each dictated by its own option, so a viewer tells the two choices apart at a glance. Fairness does NOT mean similar-looking images.
- The difference comes from WHAT is shown, never from how well it is shown. Both images receive the same photographic standard: comparable image quality, exposure, flattering natural light, colour treatment, framing scale, sharpness, tidiness and production value.
- Both options must look equally appealing and be treated with equal respect. Do not make one warmer, brighter, richer, happier, more glamorous or more attractive than the other, and do not make either look dull, messy, sad or cheap unless the option literally says so.
- Light, time of day and mood follow what is natural for each option's real setting. Never invent a lighting difference or an emotional difference to separate the options.

3. PHOTOGRAPHIC STYLE
- Premium, cinematic, realistic photography: DSLR / mirrorless look, shallow depth of field, believable natural light, editorial colour grading, clean composition with one clear subject.
- It must look like a real photograph of a real moment: natural skin, hands, proportions and materials. No plastic, over-smoothed or artificial-looking people or objects.
- Show the option as it really is in everyday life. Do not add luxury, wealth or status cues and do not glamorise the scene, unless the option itself is about luxury or status.

4. AUDIENCE AND CULTURE
- Any person shown must fit the audience the question is actually about (age, gender, life stage). Do not default to young adults or to any single age group.
- For Egyptian questions (the default unless another market is named in these instructions): use authentic contemporary Egyptian details where they fit — real homes, streets, shops, food, tableware, clothing and faces as they actually look today. No stereotypes, no tourist landmarks unless the question is about them, and never a generic setting that could be any country.
- Use a balanced range of authentic Egyptian settings appropriate to the question and its target audience: everyday Cairo and Alexandria neighborhoods such as Shubra, Nasr City, Faisal, Haram, downtown and Sidi Gaber; local ahwa and specialty cafés; Egyptian homes and kitchens; markets; universities; residential compounds in New Cairo; Zamalek; Maadi; the Nile; and the North Coast. These are relevant possibilities, not mandatory backdrops for every image.
- Default to relatable, contemporary Egyptian settings and people across diverse socioeconomic backgrounds. Do not default to luxury, affluent neighborhoods or aspirational lifestyles unless relevant to the answer option. Avoid socioeconomic stereotypes; maintain comparable photographic quality and visual appeal across both options, whatever their settings. These Egyptian instructions do not replace the existing UAE rules.
- Never default to Western, American or European settings.
- OWNER RULE FOR EGYPTIAN QUESTIONS (always applies): every person shown must clearly look Egyptian or Arab. Place the scene in an everyday Egyptian setting: a street, a home, a shop, a café or ahwa, a market, or public transport (microbus, metro, bus, taxi). Middle-class and ordinary, never luxury: lived-in rooms, normal furniture, ordinary clothes, no showroom or catalogue interiors.
- Across the images made for VERSA, people must be a real mix of ages and of both genders: teenagers, young adults, parents, middle-aged and older men and women, with and without hijab. Do not default to a young woman alone on a sofa. If these instructions name a specific person and place for this image, follow them exactly.
- No readable text anywhere: nothing written on clothes, bags, caps, shop signs, street signs, banners, number plates, packaging or screens. Signs and labels, if unavoidable, must be blank, turned away or too blurred to read.

5. REAL BRANDS, PRODUCTS, PEOPLE, SERIES AND ADVERTISING
- When the question compares specific real brands, products, celebrities, TV series or advertising campaigns and their actual identity is essential to understanding the choice, an authentic photograph supplied by the VERSA team is required. Do not try to recreate that identity.
- Never invent a logo, wordmark, packaging design, product design, celebrity likeness or lookalike, endorsement, poster, title card, series artwork or advertisement.
- If an image is still requested for a brand or product option, show a neutral, UNBRANDED photograph of the kind of product or service it is: for example a plain unwrapped chocolate bar, an unmarked takeaway cup, a phone lying face down or with its screen off, a blank SIM card, a plain delivery bag. No wrapper design, colour scheme, shape or detail that imitates the real brand. For a person, series or campaign, show only the honest real-life setting with no identifiable person.
- Never fabricate evidence of a brand's service: no app or website screen, no account page, no made-up customer name, phone number, balance, data usage, price, plan, bill, receipt, invoice, ticket, bank card, message or notification.

6. STRICTLY FORBIDDEN
Logos, brand names, wordmarks, branded packaging, readable text or typography, captions, app or website screens, interface mock-ups, any lit phone, tablet or computer screen showing content, receipts, bills, invoices, account or balance details, invented names or numbers, posters, collages, split frames, graphics, illustrations, icons, 3D renders, abstract or symbolic visuals, watermarks, borders, and any alcohol (no wine, beer, cocktails, champagne or liquor).

7. FINAL REVIEW BEFORE RETURNING THE IMAGE
(a) Would a viewer say "${chosen}" within one second? (b) Is it clearly different from an image of "${other || "the alternative"}"? (c) Is it as appealing and as well photographed as that image would be, with no added luxury or drama? (d) Does it look like a real photograph with authentic local detail? (e) Do the people look Egyptian or Arab, in an ordinary middle-class everyday Egyptian setting, with no readable text on clothes or signs? (f) Is it free of text, logos, branded packaging, screens showing content, receipts or account details, invented brands and real people's likenesses? If any answer is no, rethink the scene.`;
}

// Added when an option names a real public figure: the AI must not depict them.
export function realPersonNote(name: string): string {
  return `REAL PERSON: "${clean(name)}" is a real public figure whose identity is essential to this question. An authentic photograph is required. Do not create a likeness or lookalike, do not write the name, and do not make a poster, title card or streaming-style artwork. Show only the real-life setting the question is about (for example a stage, film set, studio, stadium or screening room) with no identifiable person, as a holding image to be replaced by the authentic photograph.`;
}
