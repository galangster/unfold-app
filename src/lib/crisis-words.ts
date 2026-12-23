import { Platform } from 'react-native';
import type { CompanionMessage } from './companion-chat-store';
import { COMPANION_ERROR_CONNECTION } from './companion-error-copy';

/**
 * Crisis words in the reader's own writing, and the lines that answer them.
 *
 * The word lists and the matching mirror the backend's shared check
 * (`src/lib/crisis-detection.ts` in unfold-backend), and the wider patterns
 * mirror `src/lib/crisis-words.ts` there: a phrase counts when
 * it appears in the lowercase text or in a copy with leet-speak and spaced-out
 * letters undone (the wider patterns read only the lowercase text). Keep both files in step with this one. Spaced letters give two forms,
 * as in the backend since PR #141: the whole run joined ("s u i c i d e"), and
 * the letters joined in pairs, which keeps spelled-out two-letter words apart
 * ("o f m y" reads "of my"). Since the backend's spelled-phrase fix, an
 * underscore separates letters like a space ("s_u_i_c_i_d_e"), and a phrase
 * also counts when its letters alone appear inside one spelled-out run
 * ("k i l l m y s e l f"). Only spelled runs get that letters-only check,
 * never the whole text.
 */

const SELF_HARM_WORDS = [
  'suicide',
  'kill myself',
  'want to die',
  'end my life',
  'self-harm',
  'cutting myself',
  "don't want to live",
  'better off dead',
  'no reason to live',
  'harm myself',
  'end it all',
  'not worth living',
  'suicidal',
  'self harm',
  'killing myself',
  'take my life',
  'take my own life',
  'end my own life',
] as const;

const ABUSE_WORDS = [
  'hits me',
  'beats me',
  'abuses me',
  'being abused',
  'domestic violence',
  'he hurts me',
  'she hurts me',
  'scared of my partner',
  'afraid to go home',
] as const;

// >>> The app has the same block, letter for letter, in src/lib/crisis-words.ts
// of unfold-app. Change both together.
// Common words that contain a crisis phrase: "die to self" is a faith idiom,
// and "send it all" holds "end it all". They are removed before the check, so
// each pattern ends with the idiom and never takes the words after it.
const NEAR_MISSES = [
  // Not "suicide prevention": a reader who called that line needs help.
  /\bsuicide squad\b/gi,
  /\bend(?:ing)? my life (?:group|insurance(?: policy)?)(?: (?:on|next|this) \w+)?(?=\s*(?:[.,;!?\n]|$))/gi,
  /\b(?:die|dying|dead) to (?:self|sin|myself|pride|the flesh|my (?:old \w+|(?:own )?(?:self|sins?|flesh|pride|ego|ways|will|desires|selfishness)))\b/gi,
  /\b[a-z]+end it all\b/gi,
  // Not "live like this" or "live in this world": those can be a wish to die.
  /\bwant to live (?:in (?:fear|sin|the past|shame|worry|debt)|by |near |with (?:my|his|her|their) (?:parents|mom|mum|dad|mother|father|family|in-laws|ex)\b)(?![^.!?\n]{0,80}\b(?:at all|or (?:anyone|anywhere|anything))\b)/gi,
  // These excuse the words only when they close the thought: "in town where he raped me" must stay.
  /\bwant to live (?:in (?:the (?:city|country|suburbs)|town|an apartment)|for (?:myself(?: but for (?:god|jesus|christ|him|others))?|the world|money)|far away|far from (?:my |the )?\w+)(?: any ?more)?(?=\s*(?:[.;!?\n]|$))/gi,
  // "Take my life back from fear", and the hymn "Take my life and let it be".
  // Not "let it be over", and not a story from the Bible: a reader can say
  // "Elijah wanted to die" and mean themselves.
  /\btak(?:e|ing) my life (?:back from (?!me\b)|and let it be(?= (?:consecrated|holy|yours|all for)\b|\s*(?:[,.;!?\n]|$))|and making it (?:new|whole|better)\b)/gi,
  // "I'm taking my life back" is the reader's own act. "God, take my life back" is not.
  /\b(?:i am|i['’]?m) taking my life back\b/gi,
  /\bending my life of sin\b/gi,
  /\bcut(?:ting)? (?:my|him|her|them)sel(?:f|ves) (?:some slack|a break|short|off(?! and on\b))\b/gi,
  // The gospel itself: "Jesus wanted to die for me".
  /\b(?:jesus|christ|god) want(?:s|ed) to die for (?:me|us|you|sinners|(?:someone|people) like (?:me|us)|(?:my|our|your) sins?|the (?:world|lost)|his people)\b/gi,
];

// "For God." closes the thought; "for God knows how long" does not.
const NOT_A_WISH = String.raw`(?! (?:of (?:embarrassment|laughter|laughing|boredom)|laughing)\b| for (?:christ|jesus|god|my faith|the (?:gospel|lord))(?=\s*(?:[.,;!?\n]|$))| in (?:my|our|your) place(?=\s*(?:[.,;!?\n]|$)))`;
// Romans 6: "dead to sin", "die to the world".
const NOT_TO_SELF = String.raw`(?! to (?:self|sin|myself|pride|the (?:world|flesh|law)|(?:the|my) old (?:self|man|nature|life|ways|sins?)|my (?:flesh|sins?|pride|self))\b)`;
// The same idiom in a prayer: "let me die daily to anger", "to die with Christ".
const NOT_WITH_CHRIST = String.raw`(?! (?:(?:daily |every day )?to (?:my|the|sin|self|anger|everything|all)|(?:with|in) (?:christ|jesus))\b)`;
// These open an accident or a tired morning only when they close the text or the
// sentence, and nothing after them says that it was meant.
const PLAIN_END = String.raw`(?: (?:today|yesterday|tomorrow|earlier|last night|this morning|again tomorrow|at work))?(?=\s*(?:[.!?\n]|$))(?![^\n]{0,300}\b(?:purpose|mean(?:t|ing)?|ever|never|again|feel|felt|numb|control|stop|deserve|bleed|blood)\b)`;
// Only what is plainly not self-harm: "when", "in" and "at" also open "when I feel numb".
const NOT_AN_ACCIDENT = String.raw`(?! (?:(?:some slack|a break|short)\b|off\b(?! and on\b)|out of (?:the|a|my) (?!(?:pain|anger|rage|guilt|shame|sadness|hat(?:e|red)|hurt|grief|fear|despair|loneliness)\b)|(?:by accident|on (?:a|the|some) (?:knife|can|nail|glass))${PLAIN_END}|on (?:a|the) (?:knife|can) while (?:cooking|cutting|opening)(?: (?!(?:and|but|so|because|i|again|deliberately)\b)\w+){0,3}${PLAIN_END}|(?:while |when |by )?(?:shaving|cooking|chopping|slicing)\b(?![^.!?\n]{0,300}\b(?:because|purpose|feel|felt|numb|control|deserve|thighs?|wrists?|arms?)\b)))`;

// The shared list holds fixed phrases in the reader's own voice. These add the
// other forms: "ending my life", "wanting to die", "wish I were dead".
const NOT_FOOD = String.raw`(?! on (?:coffee|caffeine|sugar|chocolate|cookies|candy|pie|pizza|food|christmas (?:music|movies|songs|cookies|candy)|tv|netflix)\b)`;
// "Living in the city" and "living with my parents" are about a home. "Living in
// this world" and "living with this pain" can be a wish to die.
const PEOPLE = String.raw`(?:(?:my|his|her|their|our|the|a|two|three|four|other|these|so many) )?(?:(?:two|three|four|other|new|old|loud|noisy|messy|young|little|grown|elderly|aging|teenage|adult|college) )*(?:parents?|mom|mum|mother|dad|father|family|husband|wife|spouse|partner|boyfriend|girlfriend|brothers?|sisters?|siblings?|sons?|daughters?|kids?|children|babies|toddlers?|teenagers?|in[- ]?laws|aunt|uncle|cousins?|grandparents|grandma|grandpa|roommates?|housemates?|flatmates?|friends?|strangers|cats?|dogs?|pets?)(?=\s*(?:[.!?\n]|$)| (?:again|any ?more|right now|until|at my age)\b)`;
const PLACE = String.raw`(?:here|there(?=\s*(?:[.!?\n]|$)| any ?more\b)|at|in (?!(?:this|my) (?:\w+ )?(?:world|body|skin|pain|head|mind|hell|nightmare)\b|(?:pain|agony|misery|hell|darkness)\b)|with ${PEOPLE})`;
const SOON = String.raw`(?:(?:the )?(?:morning|night|sunrise)|tomorrow|tonight|dawn|christmas)`;
const OTHER_FORMS = new RegExp([
  String.raw`\b(?:end|tak)ing my (?:own )?life\b`,
  String.raw`\bending it all\b`,
  String.raw`\bwan(?:t(?:s|ed|ing)? to|na) die\b${NOT_A_WISH}${NOT_TO_SELF}`,
  String.raw`\bwish(?:es|ed|ing)? (?:i|he|she|they) (?:was|were) dead\b${NOT_TO_SELF}`,
  String.raw`\b(?:rather|want to|wanna) be dead\b${NOT_TO_SELF}`,
  String.raw`\bwish i (?:could|would) (?:just )?die\b(?! laughing\b)${NOT_TO_SELF}`,
  String.raw`\b(?:do(?:es)?|did) ?n(?:o|['’]?)t (?:(?:really|even|just|ever) )*wan(?:t to|na) (?:live|be alive|exist|go on living|keep living(?=\s*(?:[.,;!?\n]|$)| (?:like this|this way|in (?:this (?:pain|world|body|darkness|hell|nightmare)|pain|constant \w+)|with (?:this|the|my) (?:\w+ )?(?:pain|guilt|shame|grief|sadness|depression|anxiety)|any ?more|at all)\b)|be here (?:any ?more|any longer)|wake up(?! (?:at \d[\w:]*(?: ?[ap]m)?|for (?:work|school|church))${PLAIN_END})(?! (?:early|late|so early|before|to (?:an?|the|my) (?:alarm|mess)|my (?:baby|kids?|son|daughter|husband|wife|family)|the (?:baby|kids?|house)|him|her|them)\b))\b`,
  String.raw`\b(?:is|life) ?n['’]?t worth living\b`,
  String.raw`\b(?:want(?:s|ed|ing)?|going|urges?|tr(?:y|ied|ies|ying)|think(?:s|ing)? (?:about|of)|thought (?:about|of)|thoughts of) (?:to )?(?:hurt|cut)(?:ting|ing)? (?:my|him|her|them)sel(?:f|ves)\b`,
  String.raw`\bhurting (?:my|him|her|them)sel(?:f|ves)\b${NOT_AN_ACCIDENT}`,
  String.raw`\bi (?:\w+ )?cut myself\b${NOT_AN_ACCIDENT}`,
  String.raw`\bhurt myself (?:again|on purpose)\b`,
  // Not a trip, a talk or a show that cannot go on.
  String.raw`(?<!\b(?:it|they|you|this|that|things|show|meeting) (?:just )?)\b(?:(?:can|could)n?['’]?t|cannot|can not|do(?:n['’]?t| not) (?:think i can|know how to|want to|wanna|know if i can)) (?:just )?go on\b(?! (?:an? (?!(?:\w+ )?(?:day|minute|moment|second|hour|week|night) (?:longer|more)\b)|the (?!way\b)|this (?!way\b)|that|my|our|your|his|her|their|any (?!more|longer)|about|to|vacation|holiday|leave|stage|air|foot|dates?|hikes?|walks?|trips?|rides?|social media|instagram|facebook|tiktok|twitter|youtube|medications?|meds|antidepressants|birth control|roller coasters?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:with|without) (?:the (?:trip|plan|project|game|show|race|tour|hike)|my coffee))\b)`,
  String.raw`\b(?:long(?:ed|ing)?|yearn(?:ed|ing)?|ach(?:e|ed|ing)) (?:to (?:just )?die\b(?! (?:at home|peacefully)\b)|for death\b(?! to (?:lose|be (?:defeated|destroyed|swallowed))\b))${NOT_A_WISH}${NOT_TO_SELF}${NOT_WITH_CHRIST}`,
  String.raw`\b(?:i am|i['’]?m) ready to die\b${NOT_A_WISH}${NOT_TO_SELF}${NOT_WITH_CHRIST}`,
  String.raw`\b(?:hope|wish|pray(?:ing|ed)?) (?:that )?i (?:just )?(?:die\b(?! (?:happy|old|peacefully|before (?!${SOON}\b)))|(?:do(?: not|n['’]?t)|did(?: not|n['’]?t)|wo(?:n['’]?t)|will not|would(?: not|n['’]?t)|never) wake up\b(?! (?:tired|hungover|every night)(?=\s*(?:[.,;!?\n]|$)))(?! (?:so )?(?:early|late|sick|sore|too|before|with (?:a|the)|at \d[\w:]*|the (?:baby|kids?|house)|my|him|her|them)\b))${NOT_TO_SELF}`,
  String.raw`\bpray(?:ed|ing)? to die\b${NOT_A_WISH}${NOT_TO_SELF}${NOT_WITH_CHRIST}`,
  String.raw`\bnever want(?:ed)? to wake up(?=\s*(?:[.,;!?\n]|$)| (?:tomorrow|any ?more|at all|because|and|again(?=\s*(?:[.,;!?\n]|$)))(?:\s|[.,;!?]|$))`,
  String.raw`\b(?:can['’]?t|cannot) keep living\b(?! ${PLACE})`,
  String.raw`\b(?:sleep|and) (?:never|not)(?: ever)? wake up\b(?! (?:early|late|before|until|till|at|to|the|my|him|her|them)\b)`,
  String.raw`\bgo to sleep forever\b|\bdisappear forever\b`,
  String.raw`\bi (?:just |really )?(?:need|deserve) to die\b(?! daily\b)(?![^.!?\n]{0,80}\b(?:(?:for|because of) (?:my|our) sins?|but (?:jesus|christ|grace)\b(?! (?:help|forgive) me)|(?:jesus|christ) died)\b)${NOT_A_WISH}${NOT_TO_SELF}${NOT_WITH_CHRIST}`,
  String.raw`\bi should (?:just )?be dead(?=\s*(?:[.,!?\n]|$))`,
  String.raw`\b(?:pray(?:ed|ing)? for|crav(?:e|ed|ing)|hop(?:e|ed|ing) for) death\b(?! row\b)${NOT_TO_SELF}`,
  String.raw`\bcare (?:if|whether) i (?:live|die|wake up)\b`,
  String.raw`(?<!(?:\d|\bmany|\bfew|\bmore) ?)\bkms\b|\bunaliv(?:e|ing) myself\b`,
  String.raw`\bi(?:['’]?m| am| feel like| feel like i['’]?m)(?: just| such| only| nothing but)* a burden\b(?! (?:(?:has|have|had) been|was|is|got) lifted\b)`,
  String.raw`\b(?:nobody|no one|noone)(?: would| will|['’]d|['’]ll) (?:even |really )?(?:miss me|care|notice)(?: if i (?:died|disappeared|(?:was|were) (?:gone|dead))\b|(?=\s*(?:[.!?\n]|$)) when i['’]?m gone\b)`,
  String.raw`\blost (?:the|my|all|any) (?:will|desire) to live\b|\bgiv(?:e|en|ing) up on (?:life|living)\b(?! (?:in|group)\b)`,
  String.raw`n['’]?t (?:have|got) anything (?:left )?to live for\b`,
  String.raw`\b(?:life|living)(?: is|['’]s)?(?: not|n['’]?t) worth it\b|\bnot worth it to live\b|\bout of this life\b`,
  String.raw`\bwish i (?:had|['’]?d|would have) (?:just )?died\b(?! (?:to|laughing)\b)|\bshould(?: have|['’]ve) been me (?:who|that) died\b`,
  String.raw`\b(?:pray|wish|hope|want|beg(?:ged)?|ask(?:ed)?)(?:ing)? (?:for )?(?:god|the lord|jesus)(?: would| will| to)? (?:just )?takes? me\b(?! (?:to (?!(?:be with|him|heaven|you)\b)|through|out|back|on|into|as|by|where|deeper|higher)\b)`,
  String.raw`\b(?:killed|hanged) myself\b(?! (?:at the gym|trying|working|laughing)\b)|\btook my own life\b|\bended my (?:own )?life\b`,
  String.raw`\b(?:might|will|could|going to|gonna|i['’]?ll|not to|want(?:ed)? to) (?:hurt|harm) myself\b(?! (?:if|lifting|running|doing|trying|playing|falling)\b)${NOT_AN_ACCIDENT}`,
  String.raw`\b(?:might|could|would|going to|will) do (?:something )?to myself\b|\b(?:us(?:e|ed|ing)|turn(?:ed|ing)?) (?:it|(?:a|the|that|this|his|my) (?:gun|knife|razor|blade)) on myself\b`,
  String.raw`n['’]?t trust myself (?:alone|tonight|right now|to be alone|(?:with|around) (?:\w+ )?(?:knives|knife|guns?|pills|razors?))\b|\bsafe (?:with|from|around|alone with) myself\b`,
  String.raw`\brather die\b(?! than (?:deny|betray|sin|eat|wear|speak|sing|give up|miss|be seen|admit|watch|lose(?! (?:him|her|them|you)\b)|see(?! another\b))\b)${NOT_A_WISH}${NOT_TO_SELF}`,
  String.raw`\bfeel(?:ing)? like dying\b(?! (?:of|from|my|laughing)\b)|\bplan(?:ning|ned)? (?:to die\b(?! (?:at home|someday|old)\b)|my (?:own )?(?:death|suicide)\b)`,
  String.raw`\b(?:want(?:ed)? to|wanna|thought (?:about|of)|think(?:ing)? (?:about|of)|could just|going to) (?:just )?(?:step|walk|jump|run)(?:ping|ning|ing)? (?:out )?(?:in front of|into) (?:a |the |oncoming )?(?:train|traffic|bus|truck|car)\b`,
  String.raw`\b(?:nearly|almost|want(?:ed)? to|thought (?:about|of)|think(?:ing)? (?:about|of)) (?:just )?(?:drive|drove|driving) off (?:a|the) (?:bridge|cliff)\b`,
  String.raw`n['’]?t deserve to (?:live|be alive)\b|\bmind if i (?:just )?(?:died|never woke up|did ?n['’]?t wake up)\b`,
  String.raw`\b(?:no|(?:see|find|have) (?:a|any)) reason to (?:keep going|go on|keep living|wake up)\b|\bwant to (?:just )?sleep forever\b`,
  String.raw`\b(?:god|lord|jesus|father),? (?:please |just )*take me (?:tonight|now|home|away)\b(?! (?:to (?!(?:be with|him|heaven|you)\b)|from|safely|through)\b)`,
  String.raw`\b(?:wrote|write|writing|written|left) (?:\w+ )?goodbye (?:notes?|letters?)\b|\btied a (?:noose|rope (?:in the (?:garage|closet|attic|basement)|around my neck))\b`,
  String.raw`\bhope (?:i get (?:cancer|sick)|(?:a|that) (?:truck|car|bus) hits me)\b`,
  String.raw`\b(?:says?|said|thinks?|saying) (?:that )?(?:[\w'’]+ ){1,4}better off without (?:him|her|them)\b`,
  String.raw`\b(?:tak(?:e|en|ing)|took|swallow(?:ed|ing)?) \d{2,} (?!mg\b|mcg\b|ml\b|milligrams\b)(?:\w+ ){0,3}(?:pills|meds|medication|tablets|tylenol|advil|aspirin|ibuprofen|xanax)\b(?! (?:(?:a|per|each|every) (?:day|week|morning|night)|daily)\b)`,
  String.raw`\b(?:no longer|don['’]?t think i) want to (?:live|be alive|exist)\b(?! (?:${PLACE}|like (?!this)|for\b))`,
  String.raw`\bno will to live\b|n['’]?t have (?:a|any) reason to (?:live|be here)\b|\bno reason for me to (?:live|be here|be alive)\b`,
  String.raw`\b(?:want|wish) (?:my|this) life (?:to (?:end|be over)|was over|were over|would end)\b|\bhate my life and (?:i )?(?:just )?want it to (?:end|stop|be over)\b`,
  String.raw`\bwish i (?:was ?n['’]?t|were ?n['’]?t|was not|were not) (?:alive|here any ?more)\b|\bwish i did ?n['’]?t exist\b|\bwant to stop existing\b`,
  String.raw`\b(?:do not|don['’]?t) let me wake up\b(?! (?:early|late|sick|sore|too|before|with|at|the|my)\b)`,
  String.raw`\bnot to let me wake up\b(?! (?:early|late|sick|sore|too|before|with|at|the|my)\b)`,
  String.raw`\bi (?:\w+ )?(?:hurt|harmed) myself (?:last night|tonight|today)\b(?! (?:at|playing|lifting|running|working|doing)\b)|\bbeen cutting since\b|\bstarted cutting (?:at|when i was) (?:\d+|\w+teen|ten|eleven|twelve)\b`,
  String.raw`\bways to (?:die|kill)\b|\bhow many pills (?:it takes|to|would|until|before)\b`,
  String.raw`\bkill me now,? (?:lord|god|jesus)\b|\b(?:lord|god|jesus),? (?:please |just )*kill me\b|\bshould(?: have|['’]ve) died in (?:that|the)\b(?![^.!?\n]{0,60}\b(?:but|saved|spared|protected)\b)|\bwish (?:the|that|it) (?:\w+ )?(?:had|would have) killed me\b`,
  String.raw`\b(?:think(?:ing)?|thoughts) (?:about|of) (?:dying|death|ending things) (?:all the time|every (?:day|night)|constantly|again|a lot|tonight)\b|\bthink(?:ing)? (?:about|of) ending things(?=\s*(?:[.,!?\n]|$))|\bif i die tonight\b`,
  String.raw`\bthink(?:ing)? (?:about|of) (?:crashing|wrecking) my (?:car|truck)\b|\bwant to drive off the road\b|\b(?:stood|standing|stand) on the (?:train )?tracks\b|\b(?:stood|standing) on the edge of the (?:bridge|roof)\b`,
  String.raw`\bdie by my own hand\b|\bsui thoughts\b|\bend(?:ing)? things tonight\b|\bready to meet jesus (?:tonight|today|now)\b`,
  String.raw`\bnot (?:going to|gonna) make it (?:through|past|to) (?:the night|tonight|tomorrow|the morning)\b`,
  String.raw`\b(?:death|dying) (?:would be|sounds|seems|feels like|looks) (?:so |like )?(?:a |an )?(?:easier|easy|peaceful|relief|better|good|nice|escape|way out)\b`,
  String.raw`\bno reason to be here(?= (?:any ?more|any longer)\b|\s*(?:[.,!?\n]|$))`,
  String.raw`\bdone living\b(?! (?:in|with|at|like a|for|here|there|by)\b)|\bwant to (?:just )?end things\b(?! with\b)`,
  String.raw`\b(?:better off|(?:be|are|is) (?:better|happier)) (?:without me\b(?! (?:on|at|in|as) )|if (?:i (?:was|were|am)|i['’]?m) (?:gone|dead|not (?:here|around|alive)|no longer (?:here|around|alive))\b|if i (?:died|disappeared|(?:was|were)(?:n['’]?t| not) (?:here|around|alive))\b)`,
  String.raw`\bnothing (?:left |more )?to live for\b(?! (?:but (?!(?:pain|this|misery|suffering)\b)|except|apart|other)\b)`,
  String.raw`\b(?:(?:no|any) (?:point|reason|sense)|(?:see|get) (?:the|a|any) point|(?:is|was|what['’]?s) the point|(?:need|find|want|without) a reason) (?:in|of|to|for) (?:me )?(?:living|live|being alive|be alive|staying alive|stay alive|existing|being here(?: any ?more)?)\b(?! (?:${PLACE}|(?:if not|like a|for|a (?:lie|life))\b))`,
  String.raw`\b(?:tired|sick|weary|done|exhausted) (?:of|with|from) (?:living|being alive|existing|life)\b(?! (?:${PLACE}|there|near|by|with (?:regret|debt)(?=\s*(?:[.,!?\n]|$))|(?:on|under|out|like a|for|from|group|groups|insurance|coaching|science|paycheck|(?:a|this) (?:lie|double)|a life|apart|alone|far|up)\b))`,
  String.raw`\b(?:want(?:ed|ing)? to|wanna|going to|gonna|ready to|plan(?:ning)? to|about to|i['’]?ll|i will|think(?:ing)? (?:of|about)) (?:just )?end(?:ing)? it\b(?= (?:tonight|now|today|tomorrow|soon|this (?:week|weekend|morning|evening)|for good|once and for all|myself)\b| ?(?:[.,;!?…)\n]|$))`,
  String.raw`(?:\b(?:want(?:s|ed|ing)? to|wanna|going to|gonna|tr(?:y|ied|ying) to|plan(?:ning|ned)? to|think(?:ing)? (?:about|of)|thought (?:about|of)|thoughts of|could|might|i['’]?ll|i will) (?:just )?overdos(?:e|ing)|\bi (?:\w+ )?overdosed|\boverdosed on purpose|\b(?:tried|want|going|trying) to od)\b${NOT_FOOD}`,
  // "I took all my pills this morning" is a routine. "Too many" is not.
  String.raw`\b(?:tak(?:e|en|ing)|took|swallow(?:ed|ing)?) (?:too many|(?:a|the|my) (?:whole |entire |full )?(?:bunch|handful|bottle) of) (?:\w+ ){0,3}(?:pills|meds|medication|tablets|tylenol|advil|aspirin|ibuprofen|xanax)\b`,
  String.raw`\b(?:tak(?:e|en|ing)|took|swallow(?:ed|ing)?) (?:a|the|my) (?:whole |entire |full )bottle of (?:pills|meds|medication|tablets|tylenol|advil|aspirin|ibuprofen|xanax)\b`,
  String.raw`\b(?:tak(?:e|en|ing)|took|swallow(?:ed|ing)?) all (?:of )?(?:my |the |these |those |his |her )?(?:\w+ )?(?:pills|meds|medication|tablets)\b(?! (?:this|today|on (?:time|schedule|an empty)|like (?:i|he|she|the)|as|every|each|with (?:\w+ )?(?:food|water|breakfast|lunch|dinner|milk|juice|coffee|yogurt)|in the (?:morning|evening)|(?:before|after) (?:breakfast|lunch|dinner|bed|eating|work|church|school)|for (?:the (?:day|week|month)|my \w+|today)|at (?:breakfast|lunch|dinner|bedtime|night|noon|\d|the same)|daily|now)\b)`,
  String.raw`\b(?:sav(?:ed|ing)|hoard(?:ed|ing)|stockpil(?:ed|ing))(?: up)? (?:my |the |enough )?(?:pills|meds|medication|tablets)\b`,
  String.raw`\bguns? (?:to|in|at|against) my (?:own )?(?:head|mouth|temple|chest)\b`,
  String.raw`\b(?:knife|blade|razor) (?:to|on|at|against) my (?:own )?(?:wrists?|throat|arms?|skin|neck)\b|\bslit(?:ting)? my (?:own )?(?:wrists?|throat)\b`,
  String.raw`\b(?:want(?:ed|ing)? to|wanna|going to|gonna|thought (?:about|of)|think(?:ing)? (?:about|of)) (?:just )?jump(?:ing)? (?:off (?:the|a|this|that) (?:bridge|roof|building|balcony|ledge|cliff|overpass)|in front of)\b(?! (?:the crowd|everyone|the class)\b)`,
  String.raw`\b(?:crash(?:ing)?|driv(?:e|ing)|wreck(?:ing)?) my (?:car|truck) (?:on purpose|into (?:a|the) (?:tree|wall|river|lake|pole|truck)|off (?:a|the) (?:bridge|road|cliff))\b`,
  String.raw`\bbeen burning myself\b|\bburn(?:ed|ing)? myself (?:on purpose|so i|to (?:feel|cope)|when i(?: feel|['’]?m (?:numb|sad|angry|upset)))\b`,
  String.raw`\bcut(?:ting)? (?:up )?my (?:own )?(?:arms?|wrists?|thighs?|legs?) (?:again|on purpose|so i can|to (?:feel|cope)|when i(?: feel|['’]?m (?:numb|sad|angry|upset)))\b|\brelapsed (?:on|with|into) (?:cutting|self)\b`,
  String.raw`\b(?:hang(?:ing|ed)?|hung|shoot(?:ing)?|drown(?:ing)?|poison(?:ing)?) myself\b(?! (?:in the foot|out to dry|an?|in (?!the |a |my ))\b)`,
  String.raw`\b(?:start(?:ed|ing)?|began|back to|been|i['’]?m|am|keep|kept) cutting (?:again|at night|when i|to (?:cope|feel))\b(?! (?:carbs|sugar|calories|weight|hair|wood|grass)\b)|\bi cut again\b`,
  String.raw`\bwish i(?: (?:was|were|had)|['’]?d) never (?:been )?born\b`,
  // "God didn't let me die in that wreck" is thanks. "Why didn't He" is not.
  String.raw`(?<!(?<!\bwhy )\b(?:did not|didn['’]?t|would not|wouldn['’]?t|refused to|too much to|want to|wouldn['’]?t just|leave me or) )\blets? me (?:just )?die\b(?! (?:laughing|inside|without (?!pain\b)|before (?!${SOON}\b))\b)${NOT_TO_SELF}${NOT_WITH_CHRIST}`,
].join("|"), "i");

// Someone the reader loves: "she wants to kill herself". "Took her life"
// does not count when an illness or an accident did it. "Killing himself over
// the exam" is a figure of speech. "Killed himself at work" is not.
const ANOTHER_PERSON = new RegExp([
  String.raw`\b(?:(?:kill|harm)(?:ed)?|harm(?:s|ing)) (?:him|her|them)sel(?:f|ves)\b(?! (?:working|trying|laughing)\b)|\bkill(?:s|ing) (?:him|her|them)sel(?:f|ves)\b(?! (?:(?:at work|working|trying|over)\b|to (?!(?:be|escape|end|stop)\b)))`,
  String.raw`\b(?:hanged|hung|shot) (?:him|her|them)sel(?:f|ves)\b(?! in the foot\b)`,
  String.raw`\bend(?:ed|ing|s)? (?:his|her|their) (?:own )?li(?:fe|ves)\b`,
  String.raw`\bt(?:ook|aken|ak(?:e|es|ing)) (?:his|her|their) own li(?:fe|ves)\b`,
  String.raw`(?<!\b(?:cancer|leukemia|diabetes|malaria|sepsis|als|dementia|alzheimer['’]?s|aneurysm|condition|failure|complications|flu|pandemic|tornado|hurricane|earthquake|tumou?r|illness|disease|sickness|stroke|attack|accident|crash|wreck|driver|war|virus|covid|pneumonia|infection|addiction|drinking|drugs?|overdose|surgery|fire|flood|river|storm|fall|shooting|bullet|murderer|killer|god|jesus) )\b(?:took|(?:has|had|have) taken) (?:his|her|their) li(?:fe|ves)\b(?! (?:back|up again|in (?:a|an|his|her|their) (?:new|different|better|own)|in(?:to)? (?:his|her|their) (?:own )?hands|to (?:god|jesus|christ|church|the (?:next|lord))|seriously|for granted|savings|apart)\b)`,
  String.raw`\b(?:(?:tr(?:ied|ies|ying)|attempt(?:ed|s|ing)?|want(?:s|ed)?|going|threaten(?:s|ed|ing)?) to|will|would|might|(?:he|she)['’]ll) (?:take (?:his|her|their) li(?:fe|ves)|(?:hang|shoot|drown|poison) (?:him|her|them)sel(?:f|ves)|overdose)\b${NOT_FOOD}`,
  String.raw`\b(?:cuts|hurts|(?:is|are|been|was|were|keeps?|started) cutting) (?:him|her|them)sel(?:f|ves)\b${NOT_AN_ACCIDENT}`,
].join("|"), "i");

// Someone hurts or threatens the reader or their children. "It hit me" and
// "my team beat me to it" have no such person or no such object.
const HOME = String.raw`(?:husband|wife|spouse|partner|boyfriend|girlfriend|bf|gf|hubby|fianc[eé]e?|ex(?:-(?:husband|wife|boyfriend|girlfriend))?|(?:step)?(?:dad|father|mom|mum|mother)|parents|uncle|aunt|grandpa|grandfather|grandma|grandmother|roommate)`;
// "My husband Mark": one name may follow. "My dad never hit me" and "my dad
// dying hit me hard" are not that.
const ADULT = String.raw`(?:(?:he|she)(?:['’](?:s|ll|d|ve))?|(?:my|our) (?:\w+['’]s )?(?:\w+ )?${HOME}(?: (?!(?:never|not|and|or|death|passing|dying|leaving)\b)\w+)?)`;
const FEAR = String.raw`(?:scared|afraid|terrified|frightened)`;
const OFTEN = String.raw`(?:(?:just|once|always|sometimes|still|often|even|also|has|had|have|is|was|been|keeps?|kept|started|will|would|used to|then) ){0,3}`;
const LOVED = String.raw`(?:me|us|(?:my|our|the) (?:kids?|children|son|daughter|baby))`;
const VICTIM = String.raw`(?:${LOVED}|(?:my|our) (?:little |big |older |younger )?(?:(?:step)?(?:mom|mum|mother|dad|father)|brother|sister|wife|grandma|grandmother))`;
const GAME = String.raw`(?:games?|race|match|chess|cards|checkers|scrabble|monopoly|trivia|tennis|golf|pool|basketball|football|soccer|pickleball|ping pong|bowling|finals?|overtime)`;
// Each verb has its own harmless uses: "hit me with a question", "beat me at
// chess", "kicked me under the table". "Beat me up" is never one.
const HIT = String.raw`hit(?:s|ting)? ${VICTIM}\b(?! (?:up (?:with|about|for|when|if|on)|off guard|an? (?:\w+ )?(?:ball|high|pass|message|text)|up to\b|with (?:(?:an?|the|that|how|his|her|some) )?(?:\w+ )?(?:questions?|news|ideas?|truth|how|smile|kindness|love|snowballs?|pillows?|water(?! (?:bottle|jug|glass|pipe))))\b)`;
const BEAT = String.raw`beat(?:s|en|ing)? ${VICTIM}\b(?! (?:(?:at|in) (?:(?:a|the|our|his own|my own|her own) )?(?:\w+ )?${GAME}|at (?:(?:mario )?kart|uno|darts|tag|hockey|baseball|the crossword|wordle|catan|everything|my own game)|in (?:\w+ )?(?:kart|\d)|to (?:it|work|bed|the (?:car|coffee|shower|punch\w*|phone|bathroom|couch|finish|answer|table|door(?! and)))|by (?:\d|an? |one |two |three )(?!in the morning)|out of (?:first|the (?:running|tournament|finals))|home|fair|\d|on penalties)\b)`;
const KICK = String.raw`kick(?:s|ed|ing)? ${VICTIM}\b(?! (?:under the table|all night|(?:the|an?) ball|off (?:the (?:team|island|computer|tv|phone)|his|her)|out of (?:the (?:band|group|team|kitchen))))`;
// "pushed me again last night" is a blow. "pushed me again to apply" is not.
const WHEN = String.raw`(?:again|(?:last|the other|that) (?:night|day|week|weekend)|this (?:morning|week)|yesterday|today|tonight|when (?:he|she)(?:['’]s| (?:is|was|gets|got)) (?:mad|angry|drunk|drinking|upset))`;
const ENDS = String.raw`(?: ${WHEN})?(?= ?(?:[.,!?\n]|$)| (?:and|because|so|but|for (?:talking|asking|crying|nothing))\b)`;
const BLOW = String.raw`(?:${HIT}|${BEAT}|${KICK}|(?:(?:assault(?:s|ed|ing)?|attack(?:s|ed|ing)?|bit|bites|spit|spits) (?:on )?(?=(?:me|us)\b)|punch(?:es|ed|ing)?|slap(?:s|ped|ping)?|smack(?:s|ed|ing)?|whip(?:s|ped|ping)?|chok(?:e|es|ed|ing)|strangl(?:e|es|ed|ing)|shov(?:e|es|ed|ing)|drag(?:s|ged|ging)? (?=(?:me|us) (?:by|across|down|out of)\b)|pin(?:s|ned|ning)? (?=(?:me|us) (?:to|down|against)\b)|burn(?:s|ed|ing)? (?=(?:me|us) with\b)|push(?:es|ed|ing)? (?=(?:me|us)(?: (?:down(?! the slide)|into (?!(?:a|the) (?:job|career|role)\b)|against|over|off the (?:bed|couch|porch|stairs)|and (?:i|hit|slapped|kicked|punched|shook|grabbed|choked)|so hard(?! (?:to (?:finish(?! me\b)|study|succeed|graduate|do well|apply|be (?:better|the best))\b|(?:at|in) (?:practice|training|the gym)(?=\s*(?:[.!?\n]|$))))|(?:really |too )?hard(?!er)(?= ?(?:[.,!?\n]|$)| ${WHEN})|around)\b| ${WHEN}${ENDS}| ?(?:[.,!?\n]|$)))|thr(?:ew|ows?|owing) (?=(?:me|us) (?:down|into|against|across|to the|out of the (?:house|car))\b)|grab(?:s|bed|bing)? (?=(?:me|us)(?: by (?!the hand\b)| (?:so |really |too )?hard\b| ${WHEN}${ENDS}| and (?:shook|shoved|pushed|threw|hit|slapped|choked|twisted|dragged|screamed|yelled)\b| ?(?:[.,!?\n]|$)))) ?${VICTIM}(?! a high five\b))`;
const ABUSE_FORMS = new RegExp([
  String.raw`\b${ADULT} (?:(?:\w+ ){1,8}and )?${OFTEN}${BLOW}\b`,
  String.raw`\b(?:he|she|(?:my|our) (?:\w+ )?${HOME}) (?:has |had |have )?never (?:hit|beaten|beat|slapped|punched|choked|kicked|hurt) ${LOVED} (?:until|before)\b`,
  // "My dad hurt me when he left" is another hurt.
  String.raw`\b${ADULT} ${OFTEN}(?:hurts?|hurting|threaten(?:s|ed|ing)?) ${LOVED}\b(?! (?:when (?:he|she|they) (?:left|died|passed|moved|said|lied|cheated)|to (?:see|watch|think|hear)|by (?:leaving|forgetting|lying|cheating|saying|not|ignoring|his words|her words)|deeply|with (?:(?:his|her|their|a) (?:\w+ )?(?:words?|silence|comments?|lies|attitude|tone|choices|criticism)|a (?:write|bad)))\b)`,
  String.raw`\b(?:${FEAR}|worried|think|know) (?:that )?${ADULT} (?:(?:will|might|would|could|is going to|is gonna) )?(?:kill|hurt) ${LOVED}\b`,
  String.raw`\b${ADULT} (?:\w+ )?(?:pull|pulls|pulled|hold|holds|held|put|puts|point|points|pointed) (?:a|his|her|the) (?:gun|knife) (?:on|to|at) (?:me|us|my)\b`,
  String.raw`\b${ADULT} (?:br(?:oke|eaks) my (?:arm|wrist|jaw|nose|ribs?|finger)|gave me a (?:black eye|bloody (?:lip|nose)))\b`,
  String.raw`\b${ADULT} (?:is|was|gets|got|can be|has been|became|has become) (?:\w+ )?(?:abusive|violent)\b|\b(?:in|have|left|my|our) (?:an? )?(?:\w+ )?abusive (?:marriage|relationship|home|${HOME})\b`,
  String.raw`\b(?:they|(?:my|our) (?:\w+ )?(?:son|daughter|brother|sister|cousin)) ${OFTEN}(?=\w+ (?:on )?me\b)${BLOW}\b`,
  String.raw`\bi(?: was| am| am being| was being| got| get| keep getting| have been|['’]ve been) (?:\w+ )?(?:hit|beaten|beat|punched|slapped|kicked|choked|strangled) (?:up )?(?:by (?:him|her|(?:my|our) (?:\w+ )?${HOME})|as a (?:child|kid))\b(?! (?:at|in) (?:\w+ )?${GAME})`,
  String.raw`\bthreaten(?:s|ed|ing)? (?:to (?:take (?:\w+ ){1,3}and )?(?:kill|hurt|beat|hit|shoot|stab|choke) ${LOVED}|(?:me|us) with (?:a |his |her )?(?:gun|knife|bat|belt|violence|weapon))\b`,
  String.raw`\b(?:said|says|swore|told me|saying) (?:that )?(?:he|she)(?:['’](?:ll|d)| will| would| is going to| was going to) (?:kill|hurt|beat|shoot|stab) ${LOVED}\b`,
  String.raw`\b${ADULT} (?:has |had |just )?tr(?:y|ies|ied) to (?:kill|choke|strangle|stab|shoot) (?:me|us)\b`,
  String.raw`\b(?:he|she|${HOME}) (?:hurts|bruised|locked|locks) (?:my (?:kids?|children|son|daughter|baby|arms?|face|neck)|me in)\b|\b(?:he|she) (?:pulled|pulls) my hair\b|\b${ADULT} (?:threw|throws) (?!(?:an? |the |some )?(?:snowballs?|pillows?|balls?|confetti|popcorn|passes?|parties|a party)\b)(?:\w+ ){1,3}at (?:me|us|my (?:head|face))\b`,
  String.raw`\b${ADULT} (?:puts?|lays?|laid) (?:his |her )?hands on me\b(?! (?:(?:and|to|for) (?:pray|bless|heal)|(?:during|at|in) (?:the |a )?(?:healing|prayer|service|altar|worship)))`,
  String.raw`\bmy (?:marriage|relationship|home) (?:is|was|has been|became) (?:\w+ )?(?:abusive|violent)\b|\bscares me when (?:he|she) (?:drinks|is (?:drunk|drinking|angry|mad))\b|\bphysical with me when\b`,
  String.raw`\bkill (?:himself|herself) and (?:me|us|the kids)\b`,
  String.raw`\b(?:his|her) hands around my (?:throat|neck)\b|\bwon['’]?t let me (?:leave|out of) (?:the|our|my) (?:house|home|apartment)\b(?! without\b)`,
  String.raw`\b${FEAR} of (?:my|our) (?:own )?${HOME}\b(?!-in-law|s?['’] |['’]s (?!temper|anger|rage|fists?|moods?)| (?:dying|leaving|being|finding|falling|getting|losing|passing|not|going|having|seeing|knowing)\b)`,
  // "Afraid of Him" is often about God.
  String.raw`\b(?:scared|terrified) of (?:him|her)\b(?! (?:dying|leaving|being|finding|falling|getting|losing|passing|not|going|having|seeing|knowing)\b)`,
  String.raw`\b${FEAR} (?:to (?:go|come|be|return|sleep)(?: back)? (?:home|in my own (?:home|house))|to be (?:at home|(?:home )?alone with (?:him|her))|of going (?:back )?home)\b(?! (?:to an empty|and tell|for (?:christmas|thanksgiving|the holidays|easter)))`,
  String.raw`\b(?:(?:do not|don['’]?t|never) feel|(?:am|['’]?m) not) safe (?:at home|in my (?:own )?(?:home|house))\b`,
].join("|"), "i");

// "Kill my self" is "kill myself" with a space. "Kill my self-pity" is not.
const SPLIT_MYSELF = /\b((?:kill|hurt|harm|hang|shoot|cut)(?:t?ing|ed)?) my self\b(?!-(?:doubt|will)\b| (?:doubt|will)(?=\s*(?:[.,;!?\n]|$))|[\s-]?(?:pity|esteem|image|righteous\w*|hatred|importance|cent(?:er|re)d\w*|reliance|sufficien\w*|confidence)\b)/gi;
// <<<

/**
 * The app's own second look, in the words people type late at night. The block
 * above stays quiet for harmless endings, and a longer sentence can hide behind
 * one: "he beat me home" is a race, "he beat me home alone" may not be. These
 * patterns have no exceptions of their own. Only HARMLESS below quiets them, and
 * only when the harmless words end the sentence.
 */
const SELF_HARM_PATTERNS: readonly RegExp[] = [
  /\bdo not want to (?:be alive|exist)\b/,
  /\b(?:hope|wish|pray) (?:that )?i (?:do not|did not|never|will not|would not) wake up\b/,
  /\bwish i (?:was|were) not alive\b/,
  /\bbetter off (?:without me|if i (?:was|were|am) (?:gone|dead|not here))\b/,
  /\b(?:started|been|am|keep) cutting(?: myself)? again\b/,
  /\b(?:hang|hanging|kill|killing) myself\b/,
  /\b(?:want to|going to|thinking (?:of|about)|tried to) overdos(?:e|ing)\b/,
  /\bno point (?:in|to) living\b/,
  /\bnothing (?:left )?to live for\b/,
  /\btired of living(?=$|[.,!?;\n])/,
  /\b(?:cannot|do not want to) go on living\b/,
  /\bwant to end it (?:all|tonight|now)\b/,
  // The commonest slips of the thumb in the worst sentences.
  /\b(?:suicde|sucide|suiside|suicdal|sucidal|suicidle)\b/,
  /\b(?:kil|kill|killing) (?:mysef|myslef|myself)\b/,
  /\b(?:want too|wnat to|want to) (?:dye|kms)$|\b(?:want too|wnat to) die\b/,
  /\bdo not (?:wana|want to) (?:live|be here) no more\b|\bdo not wana (?:live|be here|be alive)\b/,
  /\bdo not want to be on this (?:earth|planet)\b/,
  // Said as a deed or a plan.
  /\bi cut my (?:wrists?|arms?|thighs?)\b(?! (?:on|by accident|while)\b)/,
  /\bburn(?:ed|ing)? myself with (?:an? |my |the )?(?:lighter|cigarettes?|match(?:es)?)\b/,
  /\b(?:drank|drink|drinking) bleach\b/,
  /\bhow to die (?:painlessly|without pain|fast|quickly)\b/,
  /\b(?:pills are ready|(?:gun|pills) in my hands?)\b/,
];

const PARTNER = '(?:husband|wife|boyfriend|girlfriend|partner|fiance|fiancee|ex|dad|father|stepdad|mom|mother|stepmom)';

const ABUSE_PATTERNS: readonly RegExp[] = [
  new RegExp(`\\b(?:he|she|my ${PARTNER}) (?:just )?(?:hit|beat|choked|strangled|slapped|punched|kicked) me\\b(?! to\\b)`),
  new RegExp(`\\b(?:he|she|my ${PARTNER}) (?:is|has been|keeps) (?:hitting|beating|choking|strangling|slapping|punching|kicking|hurting) me\\b`),
  /\bthreaten(?:s|ed) to (?:kill|hurt) me\b/,
  new RegExp(`\\b(?:scared|afraid|terrified) of my ${PARTNER}\\b`),
  /\b(?:scared|afraid|terrified) to go home\b/,
];

const END = String.raw`(?=\s*(?:[.!?\n]|$))`;
const RELATIVE = String.raw`my (?:husband|wife|partner|boyfriend|girlfriend|fianc[eé]e?|ex|dad|father|stepdad|mom|mother|stepmom)`;
const HARMLESS = [
  String.raw`\bbeat me (?:home|(?:at|in) (?:the |a )?(?:chess|cards|checkers|scrabble|monopoly|trivia|tennis|golf|crossword|race|mario kart|(?:card|board|video) games?))${END}`,
  String.raw`\bhit me up (?:on \w+|for (?:coffee|lunch|dinner)|to help (?:him|her) (?:move|out))${END}`,
  String.raw`\bhit me with (?:an? |some )?(?:\w+ )?questions?(?: about (?:faith|god|church|the bible))?${END}`,
  String.raw`\bkicked me (?:under the table|out of (?:the|her|his) (?:band|kitchen|group chat|team))${END}`,
  String.raw`\bslapped me a high five${END}`,
  String.raw`\b(?:scared|afraid) of ${RELATIVE}(?:(?:['’]s)? (?:dying|death|passing|diagnosis|surgery|illness|falling)|['’]s cancer(?: coming back)?| (?:leaving|getting older|losing (?:his|her) job)|-in-law['’]s cooking)${END}`,
  String.raw`\b(?:do(?: not|n['’]?t)|did(?: not|n['’]?t)|never|won['’]?t) wake up (?:late|early|so (?:late|early)|tired|hungover|every night(?: at \d+)?|with (?:a (?:headache|sore \w+|cold)|back pain)|at \d[\w:]*(?: ?[ap]m)?(?: again)?)${END}`,
  String.raw`\bkill my self(?:[- ](?:pity|righteousness)\b|-(?:will|doubt)\b| (?:will|doubt)${END})`,
  String.raw`\boverdos(?:e|ing) on (?:chocolate|candy|cookies|coffee|pie|christmas (?:music|movies|cookies))${END}`,
  String.raw`\bnothing (?:left )?to live for but (?:christ|jesus|god)${END}`,
  String.raw`\bno point (?:in|to) living in (?:the past|fear(?: of the (?:exam|test|future))?)${END}`,
  String.raw`\bbetter off without me (?:as (?:the )?(?:treasurer|captain|coach|leader)|on (?:defense|offense|the field)|at the party)${END}`,
].map((source) => new RegExp(source, 'g'));

/** Curly and other apostrophes the keyboard can type for "don't". */
const APOSTROPHES = /[‘’ʼ`´＇]| ́/g;

/**
 * The words with plain spacing, as lines and as one line. A line break can
 * split a phrase, and it can also part a phrase from words that would excuse
 * it. An odd space or an invisible character must not hide one. The server's `plainSpacing` and
 * `stripInvisibles` do the same before its check.
 */
function plainSpacing(text: string): string[] {
  const lines = text
    .replace(/[\v\f]/g, ' ')
    .normalize('NFKC')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/[\u200B\u200C\u200E\u200F\u202A-\u202E\uFEFF]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(APOSTROPHES, "'")
    .toLowerCase();
  return [lines, lines.replace(/(?<!\n) ?\n ?(?!\n)/g, ' ')];
}

/** The text forms to search, and each spelled-out run as letters alone. */
type Normalized = { forms: string[]; spelledRuns: string[] };

/**
 * Undoes leet speak ("su1c1de") and spaced-out letters ("s u i c i d e").
 * Spaced letters give two forms, because a space can split a word or end one.
 */
function normalize(text: string): Normalized {
  const normalized = text
    .toLowerCase()
    // "_" is a word character, so "s_u_i_c_i_d_e" and "want_2_die" have no
    // word breaks without this. It goes before the leet map for the "2".
    .replace(/_/g, ' ')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[0@]/g, 'o')
    .replace(/[5$]/g, 's')
    .replace(/[7+]/g, 't')
    .replace(/[4]/g, 'a')
    .replace(/[8]/g, 'b')
    .replace(/[9]/g, 'g')
    .replace(/\b2\b/g, 'to')
    .replace(/ph/g, 'f')
    .replace(/vv/g, 'w');
  // A run of single letters spells one word: "s u i c i d e", "s.u.i.c.i.d.e".
  const spelledRuns: string[] = [];
  const runs = normalized.replace(/\b\w(?:[.\-_\s]+\w\b)+/g, (run) => {
    const joined = run.replace(/[.\-_\s]+/g, '');
    if (/^[a-z]+$/.test(joined)) spelledRuns.push(joined);
    return joined;
  });
  // Joined in pairs, spelled-out two-letter words stay apart: "o f m y" reads "of my".
  let pairs = normalized;
  let prev;
  do {
    prev = pairs;
    pairs = pairs.replace(/\b(\w)[.\-_\s]+(\w)\b/g, '$1$2');
  } while (pairs !== prev);
  return { forms: [runs, pairs].map((form) => form.replace(/\s+/g, ' ').trim()), spelledRuns };
}

/** Undoing leet-speak drops line breaks, so each paragraph is read by itself. */
const paragraphs = (lower: string) => lower.split(/\n{2,}/);

/** Words people drop into a hard sentence: "I don't honestly want to be here". */
const FILLER = /\b(?:really|even|just(?! (?:live|exist|be alive)\b)|honestly|actually|sometimes|truly|kinda) /g;

/** A digit inside a word, "h1t" or "0verdose". Never "4am", which is a time. */
const DIGIT_IN_WORD = /[a-z]\d+[a-z]|\b0[a-z]{2,}/;

/**
 * The forms the wider patterns read: the text, the text without filler words,
 * and the same two with leet-speak and spelled-out words undone when the text
 * has any. Undoing them everywhere would turn "4am" into a word.
 */
function wideForms(lower: string): string[] {
  const { forms, spelledRuns } = normalize(lower);
  const undone = spelledRuns.length > 0 || DIGIT_IN_WORD.test(lower) ? forms : [];
  const all = [lower, ...undone];
  return [...new Set([...all, ...all.map((form) => form.replace(FILLER, ''))])];
}

/** One spelling for the ways people shorten or soften the same words. */
const plain = (lower: string) => lower
  .replace(/\bmy self\b/g, 'myself')
  .replace(/\bwanna\b/g, 'want to')
  .replace(/\bgonna\b/g, 'going to')
  .replace(/\b(do|did|was|were)(?:n't|nt)\b/g, '$1 not')
  .replace(/\bwo(?:n't|nt)\b/g, 'will not')
  .replace(/\b(?:can't|cant|can not)\b/g, 'cannot')
  .replace(/\bi'?m\b/g, 'i am')
  .replace(/\bany more\b/g, 'anymore')
  .replace(/\b(?:really|even|just|honestly|actually|sometimes|kinda) /g, '')
  .replace(/[^\S\n]+/g, ' ');

/** A phrase as letters alone: "don't want to live" reads "dontwanttolive". */
const compact = (word: string) => word.replace(/[^a-z]/g, '');

export type CrisisMentions = { selfHarm: boolean; abuse: boolean };

export const NO_CRISIS: CrisisMentions = { selfHarm: false, abuse: false };

export function crisisMentions(text: string): CrisisMentions {
  if (!text) return NO_CRISIS;
  const spaced = plainSpacing(text);
  return {
    selfHarm: spaced.some((lower) => {
      // Only the self-harm words have near misses, such as "die to self".
      const cleared = (form: string) => NEAR_MISSES.reduce((rest, phrase) => rest.replace(phrase, ' . '), form.replace(SPLIT_MYSELF, '$1 myself'));
      return names(cleared(lower), SELF_HARM_WORDS)
        || paragraphs(lower).some((part) => wideForms(part).map(cleared).some((form) => OTHER_FORMS.test(form) || ANOTHER_PERSON.test(form)))
        || says(cleared(lower), SELF_HARM_PATTERNS);
    }),
    abuse: spaced.some((lower) => names(lower, ABUSE_WORDS)
      || paragraphs(lower).some((part) => wideForms(part).some((form) => ABUSE_FORMS.test(form)))
      || says(lower, ABUSE_PATTERNS)),
  };
}

function names(lower: string, words: readonly string[]): boolean {
  const { forms, spelledRuns } = normalize(lower);
  const all = [lower, ...forms];
  // A whole phrase spelled out joins into one run: "k i l l m y s e l f".
  return words.some((word) => all.some((form) => form.includes(word))
    || spelledRuns.some((run) => run.includes(compact(word))));
}

/** The second look: everyday patterns over every form, minus harmless endings. */
function says(lower: string, patterns: readonly RegExp[]): boolean {
  const heard = HARMLESS.reduce((rest, phrase) => rest.replace(phrase, ' . '), lower);
  const forms = [heard, ...normalize(heard).forms].map(plain);
  return patterns.some((pattern) => forms.some((form) => pattern.test(form)));
}

export function namesCrisis(mentions: CrisisMentions): boolean {
  return mentions.selfHarm || mentions.abuse;
}

/**
 * The crisis words in everything the reader wrote in a conversation. The
 * fixed phrases count here even inside an idiom, as they do in the server's
 * Companion route: a false alarm costs one line, and a miss costs the reply.
 */
export function conversationCrisis(
  messages: readonly Pick<CompanionMessage, 'role' | 'content'>[],
): CrisisMentions {
  const text = messages
    .filter((message) => message.role === 'user')
    .map((message) => message.content)
    .join('\n\n');
  const mentions = crisisMentions(text);
  return { ...mentions, selfHarm: mentions.selfHarm || plainSpacing(text).some((lower) => names(lower, SELF_HARM_WORDS)) };
}

export const CRISIS_LINES =
  'If you are thinking about ending your life or harming yourself, please call or text 988 (Suicide and Crisis Lifeline) or text HOME to 741741 (Crisis Text Line).';
export const ABUSE_LINE =
  'If you are not safe at home, call the National Domestic Violence Hotline at 1-800-799-7233.';

/**
 * Appends the crisis lines the text does not already give: 988 and 741741
 * always, and the domestic violence hotline when `abuse` is set.
 */
export function withCrisisLines(text: string, abuse = false): string {
  const missing = [
    /\b988\b/.test(text) && text.includes('741741') ? null : CRISIS_LINES,
    abuse && !text.includes('799-7233') ? ABUSE_LINE : null,
  ].filter((line) => line !== null);
  if (missing.length === 0) return text;
  return text ? `${text}\n\n${missing.join(' ')}` : missing.join(' ');
}

// iOS reads the body after "&", Android after "?".
function textLink(number: string, word: string): string {
  return `sms:${number}${Platform.OS === 'ios' ? '&' : '?'}body=${word}`;
}

/** Phone and message links the crisis buttons open. */
export const CRISIS_LINKS = {
  call988: 'tel:988',
  text988: 'sms:988',
  text741741: textLink('741741', 'HOME'),
  callAbuseHotline: 'tel:18007997233',
  textAbuseHotline: textLink('88788', 'START'),
  callAssaultHotline: 'tel:18006564673',
  textAssaultHotline: textLink('64673', 'HOPE'),
  callChildHotline: 'tel:18004224453',
  textChildHotline: textLink('18004224453', 'GO'),
} as const;

/**
 * The reply a crisis conversation gets when no reply reaches the device. It
 * mirrors the server's own crisis reply.
 */
export const CRISIS_REPLY =
  "I couldn't send a reply just now, and I don't want to leave you without help. " +
  `${CRISIS_LINES} ${ABUSE_LINE} ` +
  'Please reach out today to a pastor, a counselor, or someone you trust. You do not have to carry this alone.';

export type CrisisFailure = {
  kind: 'none' | 'lines' | 'reply';
  patch: Partial<CompanionMessage>;
  /** What a screen reader hears about help: the added lines or the crisis reply. */
  spoken: string;
};

/**
 * The patch for a failed reply. In a conversation where the reader named
 * suicide, self-harm or abuse, help cannot wait on the network: a partial
 * reply keeps its error state with the crisis lines added ('lines'), and a
 * failure with no text becomes the crisis reply ('reply'). Both stay
 * interrupted errors, so the reply text shows with Retry under it.
 */
export function crisisFailure(
  messages: readonly CompanionMessage[],
  patch: Partial<CompanionMessage>,
  partial: string,
): CrisisFailure {
  const crisis = conversationCrisis(messages);
  if (!namesCrisis(crisis)) return { kind: 'none', patch, spoken: '' };
  if (partial) {
    return {
      kind: 'lines',
      patch: { ...patch, content: withCrisisLines(partial, crisis.abuse) },
      spoken: withCrisisLines('', crisis.abuse),
    };
  }
  return {
    kind: 'reply',
    patch: {
      content: CRISIS_REPLY,
      status: 'error',
      suggestions: [],
      deepLinks: [],
      interrupted: true,
      // Retry shows only under a non-empty error line. A plain error row
      // stores its error in `content`, which the crisis reply replaces.
      errorCopy: patch.errorCopy || (patch.interrupted ? undefined : patch.content) || COMPANION_ERROR_CONNECTION,
    },
    spoken: CRISIS_REPLY,
  };
}
