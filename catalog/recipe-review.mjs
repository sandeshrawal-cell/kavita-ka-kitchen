// Corrections shared by legacy and imported recipes. Preserve source batch history.
const filterCoffee=[
 ['Fit the perforated chamber of a South Indian coffee filter over the collecting cup. Heat the measured water until just below boiling.','दक्षिण भारतीय कॉफी फ़िल्टर का छेद वाला भाग नीचे के बर्तन पर रखें। नापा हुआ पानी उबाल आने तक गरम करें।','દક્ષિણ ભારતીય કોફી ફિલ્ટરનો કાણાંવાળો ભાગ નીચેના વાસણ પર મૂકો. માપેલું પાણી ઊકળવા આવે ત્યાં સુધી ગરમ કરો.'],
 ['Spread the ground coffee evenly in the upper chamber. Set the pressing disc on top without packing the coffee tightly.','ऊपरी भाग में पिसी कॉफी बराबर फैलाएँ। बिना ज़ोर से दबाए ऊपर से डिस्क रखें।','ઉપરના ભાગમાં પીસેલી કોફી સરખી પાથરો. જોરથી દબાવ્યા વિના ઉપર ડિસ્ક મૂકો.'],
 ['Pour a quarter of the hot water slowly over the disc. Cover and let the coffee drip for 12–15 minutes. Work in batches if the filter is small.','गरम पानी का चौथाई हिस्सा धीरे से डिस्क पर डालें। ढककर 12–15 मिनट कॉफी टपकने दें। छोटा फ़िल्टर हो तो बारी-बारी से बनाएँ।','ગરમ પાણીનો ચોથો ભાગ ધીમેથી ડિસ્ક પર રેડો. ઢાંકીને 12–15 મિનિટ કોફી ટપકવા દો. ફિલ્ટર નાનું હોય તો વારાફરતી બનાવો.'],
 ['Divide the extract between the cups. Top up with the remaining hot water to taste and serve black.','कॉफी का अर्क प्यालों में बाँटें। स्वाद के अनुसार बचा गरम पानी मिलाएँ और बिना दूध के परोसें।','કોફીનો અર્ક કપમાં વહેંચો. સ્વાદ મુજબ બાકીનું ગરમ પાણી ઉમેરો અને દૂધ વગર પીરસો.']
];
const chill=['Chill the milk and serving glasses. Measure the ingredients before blending.','दूध और गिलास ठंडे करें। मिश्रण बनाने से पहले सामग्री नाप लें।','દૂધ અને ગ્લાસ ઠંડા કરો. મિશ્રણ બનાવતાં પહેલાં સામગ્રી માપી લો.'];
const blend=['Add the remaining milk and ingredients. Blend for another 15–20 seconds, scraping down the sides with the blender switched off if needed.','बचा दूध और सामग्री डालकर 15–20 सेकंड और चलाएँ। ज़रूरत पड़े तो ब्लेंडर बंद करके किनारों से मिश्रण खुरचें।','બાકીનું દૂધ અને સામગ્રી ઉમેરી 15–20 સેકન્ડ વધુ ફેરવો. જરૂર પડે તો બ્લેન્ડર બંધ કરી કિનારેથી મિશ્રણ ઉખેડો.'];
const pour=['Pour into glasses and serve immediately.','गिलासों में डालकर तुरंत परोसें।','ગ્લાસમાં રેડીને તરત પીરસો.'];
const dose=['Brew one single espresso per serving. Use about 9 g of coffee for each 30 ml shot. Follow the machine instructions for extraction.','हर व्यक्ति के लिए एक एस्प्रेसो बनाएँ। हर 30 ml शॉट के लिए लगभग 9 g कॉफी लें। मशीन के निर्देशों का पालन करें।','દરેક વ્યક્તિ માટે એક એસ્પ્રેસો બનાવો. દરેક 30 ml શોટ માટે આશરે 9 g કોફી લો. મશીનની સૂચના અનુસરો.'];
const cups=['Warm the serving cups with hot water and empty them. Measure the coffee and milk.','प्यालों को गरम पानी से गरम कर खाली करें। कॉफी और दूध नापें।','કપ ગરમ પાણીથી ગરમ કરી ખાલી કરો. કોફી અને દૂધ માપો.'];
export function reviewRecipes(db,recipes,translations){
 const copy=([en,hi,gu])=>{translations[0][en]=hi;translations[1][en]=gu;return en;};
 for(const [id,d] of db){
  const r=recipes.get(id);
  if(id==='black-filter-coffee'){r.steps=filterCoffee.map(copy);d.time=r.prepTime=20;r.tips=[];}
  if(!d.ingredients.some(n=>/basil seed/i.test(n)))r.steps=r.steps.map(s=>
   s.startsWith('Chill the milk and four serving glasses.')?copy(chill):
   s.startsWith('Add the remaining milk and the other ingredients, excluding any reserved basil seeds.')?copy(blend):
   s.startsWith('Pour into four glasses and serve immediately.')?copy(pour):s);
  r.steps=r.steps.map(s=>s.startsWith('Use an espresso machine to brew four single shots, using about 9 g')?copy(dose):s.startsWith('Set out four cups and warm them with hot water, then empty them. Measure the coffee and milk')?copy(cups):s);
 }
 copy(['Rest the kneaded dough for 30 minutes.','गूँधे आटे को 30 मिनट आराम दें।','ગૂંથેલા લોટને 30 મિનિટ આરામ આપો.']);
 for(const dict of translations)for(const [k,v] of Object.entries(dict))dict[k]=v.replaceAll('કલाकંદ','કલાકંદ').replaceAll('સ्टीમરનું','સ્ટીમરનું').replaceAll('પैन','पैन').replaceAll('ટॉर्टिया','टॉर्टिया').replaceAll('આटे','आटे').replaceAll('લોઇयाँ','लोइयाँ').replaceAll('ભુટ્ટे','भुट्टे');
}
