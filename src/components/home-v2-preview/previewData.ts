export type PreviewLanguage = 'en' | 'ar';
export type PreviewTab = 'for-you' | 'trending' | 'local' | 'following';
export type PreviewFormat = 'split' | 'cinematic' | 'bold' | 'color' | 'insight' | 'live';
export type LocalizedText = { en: string; ar: string };

export interface PreviewPoll {
  id: string;
  format: PreviewFormat;
  category: LocalizedText;
  question: LocalizedText;
  context?: LocalizedText;
  optionA: LocalizedText;
  optionB: LocalizedText;
  heroImage: string;
  imageA: string;
  imageB: string;
  votes: number;
  percentA: number;
  tabs: PreviewTab[];
  dropOrder?: number;
  insight?: LocalizedText;
  author?: LocalizedText;
  timeLeft?: LocalizedText;
  finding?: LocalizedText;
  sampleContext?: LocalizedText;
}

const img = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=84&fm=webp`;

export const previewPolls: PreviewPoll[] = [
  {
    id: 'million-gold-property',
    format: 'split',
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
    insight: { en: 'Preview insight: younger voters lean toward property, while older voters prefer gold.', ar: 'معلومة تجريبية: الأصغر سناً يميلون للعقار، بينما يفضل الأكبر سناً الدهب.' },
  },
  {
    id: 'new-cairo-north-coast',
    format: 'cinematic',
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
    insight: { en: 'Preview insight: daily usability matters more than holiday appeal in this demo.', ar: 'معلومة تجريبية: الاستخدام اليومي أهم من جاذبية المصيف في هذا العرض.' },
  },
  {
    id: 'degree-experience',
    format: 'bold',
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
    insight: { en: 'Preview insight: practical experience leads, especially among recent graduates.', ar: 'معلومة تجريبية: الخبرة العملية متقدمة، خصوصاً بين حديثي التخرج.' },
  },
  {
    id: 'iphone-android',
    format: 'color',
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
    insight: { en: 'Preview insight: the camera is the top reason given for choosing either side.', ar: 'معلومة تجريبية: الكاميرا هي السبب الأكثر ذكراً لاختيار أي من الجانبين.' },
  },
  {
    id: 'cinema-streaming',
    format: 'split',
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
    insight: { en: 'Preview insight: this is the closest battle in today’s demo drop.', ar: 'معلومة تجريبية: دي أقرب منافسة في مجموعة اليوم التجريبية.' },
  },
  {
    id: 'sneaker-rotation',
    format: 'split',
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
    insight: { en: 'Preview insight: versatility beats a statement look for everyday wear.', ar: 'معلومة تجريبية: سهولة التنسيق بتكسب الشكل الجريء في اللبس اليومي.' },
  },
  {
    id: 'cairo-food-intelligence',
    format: 'insight',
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
    finding: { en: '7 in 10 Cairenes take visiting friends somewhere classic Egyptian', ar: '٧ من كل ١٠ في القاهرة بياخدوا أصحابهم الزوار لمكان مصري كلاسيك' },
    sampleContext: { en: '18.7K preview votes · Cairo · last 7 days', ar: '١٨٫٧ ألف صوت تجريبي · القاهرة · آخر ٧ أيام' },
    insight: { en: 'Preview insight: local food wins for first-time visitors; new spots lead for repeat weekends.', ar: 'معلومة تجريبية: الأكل المحلي يكسب مع الزائر لأول مرة، والأماكن الجديدة تتقدم في الخروجات المتكررة.' },
  },
  {
    id: 'relationship-space',
    format: 'bold',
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
    insight: { en: 'Preview insight: most people want communication, but timing changes the answer.', ar: 'معلومة تجريبية: معظم الناس تفضل التواصل، لكن التوقيت يغير الإجابة.' },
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
    imageB: img('photo-1529156069898-49953e39b3ac'),
    votes: 286,
    percentA: 67,
    tabs: ['for-you', 'local', 'following'],
    author: { en: 'Mariam · New Cairo', ar: 'مريم · التجمع' },
    timeLeft: { en: '23 min left', ar: 'متبقي ٢٣ دقيقة' },
    insight: { en: 'Preview insight: quiet places lead tonight’s study decision.', ar: 'معلومة تجريبية: الأماكن الهادئة متقدمة في قرار المذاكرة النهارده.' },
  },
];

export const dailyDropPolls = previewPolls
  .filter((poll) => poll.dropOrder !== undefined)
  .sort((a, b) => (a.dropOrder ?? 0) - (b.dropOrder ?? 0));

export const previewStories = [
  { id: 'pulse', label: { en: 'Daily Pulse', ar: 'نبض اليوم' }, title: { en: 'Cairo is choosing local tonight', ar: 'القاهرة بتختار المحلي النهارده' }, body: { en: 'A preview digest of today’s closest votes and useful city decisions.', ar: 'ملخص تجريبي لأقرب تصويتات اليوم وقرارات المدينة المفيدة.' }, image: img('photo-1572252009286-268acec5ca0a') },
  { id: 'hot', label: { en: 'Hot Takes', ar: 'آراء ساخنة' }, title: { en: 'Experience is pulling ahead', ar: 'الخبرة العملية بتتقدم' }, body: { en: 'See why the education debate is one of today’s most active demo topics.', ar: 'شوف ليه نقاش التعليم والخبرة من أنشط مواضيع العرض النهارده.' }, image: img('photo-1521737711867-e3b97375f902') },
  { id: 'friends', label: { en: 'Friends', ar: 'الأصحاب' }, title: { en: 'Your circle chose a night in', ar: 'دايرتك اختارت سهرة في البيت' }, body: { en: 'A simulated friends-only result shows how social context can stay useful.', ar: 'نتيجة تجريبية للأصدقاء بتوضح إزاي السياق الاجتماعي يبقى مفيد.' }, image: img('photo-1529156069898-49953e39b3ac') },
  { id: 'closing', label: { en: 'Closing Soon', ar: 'ينتهي قريباً' }, title: { en: 'Three decisions close tonight', ar: 'تلات قرارات بتقفل النهارده' }, body: { en: 'Closing deadlines are grouped here instead of competing for space on Home.', ar: 'مواعيد الإغلاق متجمعة هنا بدل ما تزاحم بعضها في الرئيسية.' }, image: img('photo-1495474472287-4d71bcdd2085') },
  { id: 'live', label: { en: 'Live Ask', ar: 'سؤال مباشر' }, title: { en: 'New Cairo needs a study spot', ar: 'التجمع محتاجة مكان للمذاكرة' }, body: { en: 'A community member is comparing a quiet café with a lively group spot.', ar: 'واحدة من المجتمع بتقارن بين كافيه هادي ومكان حيوي للأصحاب.' }, image: img('photo-1495474472287-4d71bcdd2085') },
];

export const previewDemographics = [
  { label: { en: '18–24', ar: '١٨–٢٤' }, a: 73 },
  { label: { en: '25–34', ar: '٢٥–٣٤' }, a: 58 },
  { label: { en: '35+', ar: '+٣٥' }, a: 42 },
];
