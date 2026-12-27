export type PreviewLanguage = 'en' | 'ar';
export type PreviewTab = 'for-you' | 'trending' | 'local' | 'following';
/** Home card layouts: two media side by side, one photo on top, a full-card video, colourful typography, or a Live Ask. */
export type PreviewFormat = 'compare' | 'editorial' | 'video' | 'type' | 'live';
export type LocalizedText = { en: string; ar: string };

export interface PreviewPoll {
  id: string;
  /** Integrated preview uses recorded source counts, never the prototype's fixtures. */
  evidenceKind?: 'recorded' | 'example' | 'unavailable';
  sourceKind?: 'poll' | 'live';
  format: PreviewFormat;
  /** Layout used instead when `format` would show a third time in a row; none when the layout is fixed. */
  altFormat?: PreviewFormat;
  category: LocalizedText;
  question: LocalizedText;
  context?: LocalizedText;
  optionA: LocalizedText;
  optionB: LocalizedText;
  heroImage: string;
  imageA: string;
  imageB: string;
  /** Subject-centered crop positions for split photos that would otherwise cut off a person. */
  imageAPosition?: string;
  imageBPosition?: string;
  /** Videos, when the question has them: one for the whole card, or one per option. The images above are their stills. */
  video?: string;
  videoA?: string;
  videoB?: string;
  /** A full-card video presented by an AI-generated host. */
  aiHost?: boolean;
  votes: number;
  /** Genuine votes per option, when the count source could be read. */
  votesA?: number;
  votesB?: number;
  percentA: number;
  tabs: PreviewTab[];
  dropOrder?: number;
  insight?: LocalizedText;
  author?: LocalizedText;
  timeLeft?: LocalizedText;
  /** Source timestamps and the editors' hot-take flag, used only to place a question in a story circle. */
  releasedAt?: string;
  /** Genuine picks made today, read only for questions older than seven days (card header). */
  picksToday?: number;
  endsAt?: string;
  hotTake?: boolean;
  finding?: LocalizedText;
  sampleContext?: LocalizedText;
  /** % choosing option A in each age band (AGE_BANDS order). Weighted by AGE_SHARES it must equal percentA. Omitted when the sample is too small. */
  breakdown?: [number, number, number];
  /** % choosing option A last week, for the Opinion Shift presentation. */
  lastWeekA?: number;
}

const img = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=84&fm=webp`;

const rawPolls: Omit<PreviewPoll, 'insight' | 'breakdown' | 'lastWeekA'>[] = [
  {
    id: 'million-gold-property',
    format: 'compare',
    category: { en: 'Money & Decisions', ar: 'المال والقرارات' },
    question: { en: 'If you had EGP 1 million today, where would you put it?', ar: 'لو معاك مليون جنيه النهارده، تحطهم فين؟' },
    context: { en: 'A practical money choice for uncertain times.', ar: 'اختيار مالي عملي في وقت مليان تغييرات.' },
    optionA: { en: 'Real estate', ar: 'عقار' },
    optionB: { en: 'Gold', ar: 'دهب' },
    heroImage: img('photo-1572252009286-268acec5ca0a'),
    imageA: img('photo-1600585154340-be6161a56a0c'),
    imageB: img('photo-1610375461246-83df859d849d'),
    votes: 28412,
    percentA: 54,
    tabs: ['for-you', 'trending', 'local', 'following'],
    dropOrder: 0,
  },
  {
    id: 'new-cairo-north-coast',
    format: 'editorial',
    category: { en: 'Egypt Real Estate', ar: 'العقارات في مصر' },
    question: { en: 'Which property is the smarter long-term buy?', ar: 'أي عقار تختاره كاستثمار أفضل على المدى الطويل؟' },
    context: { en: 'New Cairo convenience or North Coast lifestyle?', ar: 'راحة التجمع الخامس ولا حياة الساحل الشمالي؟' },
    optionA: { en: 'New Cairo apartment', ar: 'شقة في التجمع' },
    optionB: { en: 'North Coast chalet', ar: 'شاليه في الساحل' },
    heroImage: img('photo-1560518883-ce09059eeffa'),
    imageA: img('photo-1600607687939-ce8a6c25118c'),
    imageB: img('photo-1507525428034-b723cf961d3e'),
    votes: 9834,
    percentA: 61,
    tabs: ['for-you', 'trending', 'local'],
    dropOrder: 1,
  },
  {
    id: 'degree-experience',
    format: 'type',
    category: { en: 'Education & Work', ar: 'التعليم والعمل' },
    question: { en: 'What gives your first career the bigger head start?', ar: 'إيه اللي يديك بداية أقوى في أول شغلانة؟' },
    context: { en: 'A question students and new graduates debate every year.', ar: 'سؤال بيتناقش فيه الطلبة وحديثو التخرج كل سنة.' },
    optionA: { en: 'A strong university degree', ar: 'شهادة جامعية قوية' },
    optionB: { en: 'Hands-on experience', ar: 'خبرة عملية' },
    heroImage: img('photo-1523240795612-9a054b0db644'),
    imageA: img('photo-1523240795612-9a054b0db644'),
    imageB: img('photo-1521737711867-e3b97375f902'),
    votes: 15762,
    percentA: 38,
    tabs: ['for-you', 'trending', 'following'],
    dropOrder: 2,
  },
  {
    id: 'iphone-android',
    format: 'type',
    category: { en: 'Phones & Technology', ar: 'الموبايلات والتكنولوجيا' },
    question: { en: 'Which phone fits your everyday life better?', ar: 'أي موبايل يناسب حياتك اليومية أكتر؟' },
    context: { en: 'Camera, battery, price, and the apps you cannot live without.', ar: 'الكاميرا والبطارية والسعر والتطبيقات اللي مش بتستغنى عنها.' },
    optionA: { en: 'iPhone', ar: 'آيفون' },
    optionB: { en: 'Android', ar: 'أندرويد' },
    heroImage: img('photo-1556656793-08538906a9f8'),
    imageA: img('photo-1592750475338-74b7b21085ab'),
    imageB: img('photo-1610945265064-0e34e5519bbf'),
    votes: 22109,
    percentA: 57,
    tabs: ['for-you', 'trending', 'following'],
    dropOrder: 3,
  },
  {
    id: 'cinema-streaming',
    format: 'compare',
    category: { en: 'Entertainment & Lifestyle', ar: 'الترفيه ونمط الحياة' },
    question: { en: 'Your ideal Friday night in Cairo?', ar: 'إيه السهرة المثالية ليوم الجمعة في القاهرة؟' },
    context: { en: 'A big night out or a quiet night in.', ar: 'سهرة كبيرة بره ولا هدوء وراحة في البيت؟' },
    optionA: { en: 'Cinema with friends', ar: 'سينما مع الأصحاب' },
    optionB: { en: 'Streaming at home', ar: 'مشاهدة في البيت' },
    heroImage: img('photo-1489599849927-2ee91cede3ba'),
    imageA: img('photo-1489599849927-2ee91cede3ba'),
    imageB: img('photo-1586023492125-27b2c045efd7'),
    votes: 12640,
    percentA: 46,
    tabs: ['for-you', 'trending', 'local', 'following'],
    dropOrder: 4,
  },
  {
    id: 'sneaker-rotation',
    format: 'compare',
    category: { en: 'Fashion & Shopping', ar: 'الموضة والتسوق' },
    question: { en: 'Which pair would you wear more often?', ar: 'أي حذاء هتلبسه أكتر؟' },
    context: { en: 'Because you explore everyday style.', ar: 'لأنك مهتم بالستايل اليومي.' },
    optionA: { en: 'Classic white sneakers', ar: 'سنيكرز أبيض كلاسيك' },
    optionB: { en: 'Retro runners', ar: 'سنيكرز رياضي ريترو' },
    heroImage: img('photo-1600269452121-4f2416e55c28'),
    imageA: img('photo-1600269452121-4f2416e55c28'),
    imageB: img('photo-1542291026-7eec264c27ff'),
    votes: 12408,
    percentA: 64,
    tabs: ['for-you', 'trending', 'following'],
  },
  {
    id: 'cairo-food-intelligence',
    format: 'editorial',
    category: { en: 'Food & Restaurants', ar: 'الأكل والمطاعم' },
    question: { en: 'When friends visit Cairo, where do you take them?', ar: 'لما أصحابك يزوروا القاهرة، توديهم فين؟' },
    context: { en: 'Intelligence-first: the decision behind a local recommendation.', ar: 'المعلومة أولاً: القرار وراء ترشيحك للمكان المحلي.' },
    optionA: { en: 'A classic Egyptian restaurant', ar: 'مطعم مصري كلاسيك' },
    optionB: { en: 'A new international spot', ar: 'مطعم عالمي جديد' },
    heroImage: img('photo-1504674900247-0877df9cc836'),
    imageA: img('photo-1504674900247-0877df9cc836'),
    imageB: img('photo-1555396273-367ea4eb4db5'),
    votes: 18692,
    percentA: 72,
    tabs: ['for-you', 'trending', 'local'],
    finding: { en: '7 in 10 Cairo voters take visiting friends somewhere classic Egyptian', ar: '٧ من كل ١٠ في القاهرة بياخدوا أصحابهم الزوار لمكان مصري كلاسيك' },
    sampleContext: { en: '18.7K preview votes · Cairo · last 7 days', ar: '١٨٫٧ ألف صوت تجريبي · القاهرة · آخر ٧ أيام' },
  },
  {
    id: 'relationship-space',
    format: 'type',
    category: { en: 'Relationships & Society', ar: 'العلاقات والمجتمع' },
    question: { en: 'What matters more during a difficult week?', ar: 'إيه الأهم في أسبوع صعب؟' },
    context: { en: 'A relationship decision with no universal answer.', ar: 'قرار في العلاقات مالوش إجابة واحدة تناسب الجميع.' },
    optionA: { en: 'Talking it through', ar: 'نتكلم ونحل الموضوع' },
    optionB: { en: 'Giving each other space', ar: 'ندي بعض مساحة' },
    heroImage: img('photo-1516589178581-6cd7833ae3b2'),
    imageA: img('photo-1516589178581-6cd7833ae3b2'),
    imageB: img('photo-1499209974431-9dddcece7f88'),
    votes: 14325,
    percentA: 59,
    tabs: ['for-you', 'following'],
  },
  {
    id: 'new-cairo-study-live',
    format: 'live',
    category: { en: 'Community Live Ask', ar: 'سؤال مباشر من المجتمع' },
    question: { en: 'Where should I study in New Cairo tonight?', ar: 'أذاكر فين النهارده في التجمع؟' },
    context: { en: 'A real-time community decision, demonstrated with preview data.', ar: 'قرار مباشر من المجتمع، معروض ببيانات تجريبية.' },
    optionA: { en: 'A quiet specialty café', ar: 'كافيه هادي وقهوة مختصة' },
    optionB: { en: 'A lively spot with friends', ar: 'مكان حيوي مع الأصحاب' },
    heroImage: img('photo-1495474472287-4d71bcdd2085'),
    imageA: img('photo-1495474472287-4d71bcdd2085'),
    imageB: img('photo-1495474472287-4d71bcdd2085'),
    votes: 286,
    percentA: 67,
    tabs: ['for-you', 'local', 'following'],
    author: { en: 'Mariam · New Cairo', ar: 'مريم · التجمع' },
    timeLeft: { en: '23 min left', ar: 'متبقي ٢٣ دقيقة' },
  },
];

/** Simulated share of votes per age band; every breakdown is weighted by these. */
export const AGE_SHARES = [40, 35, 25] as const;

/** Per-poll simulated evidence. Insights only restate what the votes and age split show. */
const evidence: Record<string, Pick<PreviewPoll, 'breakdown' | 'insight' | 'lastWeekA'>> = {
  'million-gold-property': { breakdown: [60, 54, 45], lastWeekA: 48, insight: { en: '18–24s lean real estate (60%); voters 35+ lean gold (55%).', ar: 'من ١٨–٢٤ يميلوا للعقار (٦٠٪)، و+٣٥ يميلوا للدهب (٥٥٪).' } },
  'new-cairo-north-coast': { breakdown: [66, 60, 55], insight: { en: 'New Cairo leads in every age group.', ar: 'التجمع متقدم في كل الفئات العمرية.' } },
  'degree-experience': { breakdown: [30, 39, 49], insight: { en: 'Experience leads overall; voters 35+ are almost evenly split (49% degree).', ar: 'الخبرة متقدمة إجمالاً، و+٣٥ منقسمين تقريباً (٤٩٪ للشهادة).' } },
  'iphone-android': { breakdown: [63, 56, 49], insight: { en: 'iPhone leads under 35; voters 35+ lean slightly Android (51%).', ar: 'الآيفون متقدم تحت ٣٥، و+٣٥ يميلوا شوية للأندرويد (٥١٪).' } },
  'cinema-streaming': { breakdown: [55, 43, 36], insight: { en: '18–24s pick the cinema (55%); older voters prefer staying in.', ar: 'من ١٨–٢٤ يختاروا السينما (٥٥٪)، والأكبر يفضلوا البيت.' } },
  'sneaker-rotation': { breakdown: [58, 66, 70], insight: { en: 'White sneakers lead in every age group.', ar: 'السنيكرز الأبيض متقدم في كل الفئات العمرية.' } },
  'cairo-food-intelligence': { breakdown: [78, 70, 65], insight: { en: 'Classic Egyptian leads in every age group, most strongly among 18–24s (78%).', ar: 'المصري الكلاسيك متقدم في كل الفئات، وأقوى عند ١٨–٢٤ (٧٨٪).' } },
  'relationship-space': { breakdown: [52, 61, 68], insight: { en: 'Preference for talking it through rises with age: 52% (18–24) to 68% (35+).', ar: 'تفضيل الكلام بيزيد مع السن: ٥٢٪ (١٨–٢٤) لـ ٦٨٪ (+٣٥).' } },
  'new-cairo-study-live': { insight: { en: 'Too few answers yet for an age breakdown.', ar: 'الإجابات لسه قليلة على تقسيم حسب السن.' } },
};

export const weightedA = (breakdown: readonly number[]) =>
  Math.round(breakdown.reduce((sum, value, i) => sum + value * AGE_SHARES[i], 0) / 100);

export const previewPolls: PreviewPoll[] = rawPolls.map((poll) => ({ ...poll, ...evidence[poll.id] }));

export const dailyDropPolls = previewPolls
  .filter((poll) => poll.dropOrder !== undefined)
  .sort((a, b) => (a.dropOrder ?? 0) - (b.dropOrder ?? 0));

export const previewStories = [
  { id: 'pulse', label: { en: 'Daily Pulse', ar: 'نبض اليوم' }, title: { en: 'Cairo is choosing local tonight', ar: 'القاهرة بتختار المحلي النهارده' }, body: { en: 'A preview digest of today’s closest votes and useful city decisions.', ar: 'ملخص تجريبي لأقرب تصويتات اليوم وقرارات المدينة المفيدة.' }, image: img('photo-1572252009286-268acec5ca0a') },
  { id: 'guess', label: { en: 'Guess the Result', ar: 'خمّن النتيجة' }, title: { en: 'What do you think most people picked?', ar: 'تفتكر أغلب الناس اختاروا إيه؟' }, body: { en: 'Guess first, then see what people really chose.', ar: 'خمّن الأول وبعدين شوف الناس اختارت إيه فعلاً.' }, image: img('photo-1529156069898-49953e39b3ac') },
  { id: 'hot', label: { en: 'Hot Takes', ar: 'آراء ساخنة' }, title: { en: 'Experience is pulling ahead', ar: 'الخبرة العملية بتتقدم' }, body: { en: 'See why the education debate is one of today’s most active demo topics.', ar: 'شوف ليه نقاش التعليم والخبرة من أنشط مواضيع العرض النهارده.' }, image: img('photo-1521737711867-e3b97375f902') },
  { id: 'friends', label: { en: 'Friends', ar: 'الأصحاب' }, title: { en: 'Your circle chose a night in', ar: 'دايرتك اختارت سهرة في البيت' }, body: { en: 'A simulated friends-only result shows how social context can stay useful.', ar: 'نتيجة تجريبية للأصدقاء بتوضح إزاي السياق الاجتماعي يبقى مفيد.' }, image: img('photo-1529156069898-49953e39b3ac') },
  { id: 'closing', label: { en: 'Closing Soon', ar: 'ينتهي قريباً' }, title: { en: 'Three decisions close tonight', ar: 'تلات قرارات بتقفل النهارده' }, body: { en: 'Closing deadlines are grouped here instead of competing for space on Home.', ar: 'مواعيد الإغلاق متجمعة هنا بدل ما تزاحم بعضها في الرئيسية.' }, image: img('photo-1504674900247-0877df9cc836') },
  { id: 'live', label: { en: 'Live Ask', ar: 'سؤال مباشر' }, title: { en: 'New Cairo needs a study spot', ar: 'التجمع محتاجة مكان للمذاكرة' }, body: { en: 'A community member is comparing a quiet café with a lively group spot.', ar: 'واحدة من المجتمع بتقارن بين كافيه هادي ومكان حيوي للأصحاب.' }, image: img('photo-1495474472287-4d71bcdd2085') },
];

export const AGE_BANDS: LocalizedText[] = [
  { en: '18–24', ar: '١٨–٢٤' },
  { en: '25–34', ar: '٢٥–٣٤' },
  { en: '35+', ar: '+٣٥' },
];
