/* ==========================================================================
   TheGreeter - Grand Concert Show Interactive Engine
   Supports: birthday, anniversary, proposal, festival, sorry, thankyou
   ========================================================================== */
(function () {
  'use strict';

  const OCCASION_I18N = {
    birthday: {
      en: {
        banner: 'THE GRAND BIRTHDAY SHOW',
        ornam: '✨ A Starlit Celebration ✨',
        heroTitle: 'Happy Birthday,',
        defaultName: 'Dearest Star',
        nameSub: 'Tonight every spotlight shines for your smiles, dreams, and the bright year ahead.',
        dearPrefix: 'Dear ',
        defaultStory: 'Here is to another radiant trip around the sun! May this year surround you with genuine laughter, bold adventures, warm friendships, and moments that leave your heart smiling long after the final curtain falls.',
        sig: 'With endless birthday cheer 🎂✨',
        act3Tag: 'ACT III · BIRTHDAY WISHES & MEMORIES',
        act3Head: 'Spotlights & Toast Moments',
        act3Sub: 'Tap any velvet keepsake card or blow out the stage candles to make your birthday wish.',
        wishHead: 'One Final Birthday Toast',
        wishText: 'May every candle you blow out tonight turn into a wish fulfilled tomorrow. Happy Birthday!',
        celBtn: '🍾 Raise a Birthday Toast',
        encoreTitle: 'Curtain Call · Keep Shining Bright',
        tiles: [
          { icon: '🌟', title: 'Radiant Health', desc: 'Boundless energy, peaceful mornings, and joyful strength all year round.' },
          { icon: '🚀', title: 'Fearless Dreams', desc: 'Every bold goal you chase unfolds smoothly right on cue.' },
          { icon: '🥂', title: 'Warm Laughter', desc: 'Tables full of favorite people and stories worth retelling.' },
          { icon: '🎁', title: 'Magic Surprises', desc: 'Unexpected blessings showing up when you least expect them.' }
        ]
      },
      hi: {
        banner: 'द ग्रैंड बर्थडे शो',
        ornam: '✨ सितारों भरी जन्मदिन शाम ✨',
        heroTitle: 'जन्मदिन मुबारक हो,',
        defaultName: 'प्यारे सितारे',
        nameSub: 'आज मंच की हर रोशनी सिर्फ आपकी मुस्कान और आने वाले सुनहरे साल के नाम है।',
        dearPrefix: 'प्रिय ',
        defaultStory: 'सूर्य के चारों ओर एक और शानदार वर्ष की ढेरों बधाइयाँ! यह नया साल आपके जीवन में खुशियाँ, हँसी, सफलता और अनगिनत यादगार पल लेकर आए।',
        sig: 'ढेर सारे प्यार और शुभकामनाओं सहित 🎂✨',
        act3Tag: 'अंक III · जन्मदिन की दुआएँ और यादें',
        act3Head: 'खास दुआएँ और मोमबत्तियाँ',
        act3Sub: 'कार्ड पर टैप करें या मोमबत्तियाँ बुझाकर अपनी जन्मदिन की विश माँगें।',
        wishHead: 'जन्मदिन की आखिरी प्यारी दुआ',
        wishText: 'आपकी हर दुआ कुबूल हो और हर दिन उत्सव सा महके। जन्मदिन की हार्दिक शुभकामनाएँ!',
        celBtn: '🍾 जश्न मनाएँ',
        encoreTitle: 'शो का समापन · सदा चमकते रहें',
        tiles: [
          { icon: '🌟', title: 'उत्तम स्वास्थ्य', desc: 'हर सुबह नई ऊर्जा, सुकून और मुस्कान लेकर आए।' },
          { icon: '🚀', title: 'बड़े सपने', desc: 'आपका हर सपना और लक्ष्य आसानी से पूरा हो।' },
          { icon: '🥂', title: 'खिलखिलाती हँसी', desc: 'अपनों के साथ खुशनुमा पल और यादगार शामें।' },
          { icon: '🎁', title: 'सुखद सरप्राइज़', desc: 'जीवन हर मोड़ पर नई खुशियाँ उपहार में दे।' }
        ]
      }
    },
    anniversary: {
      en: {
        banner: 'THE ANNIVERSARY GALA',
        ornam: '💍 Two Hearts · One Spotlight 💍',
        heroTitle: 'Happy Anniversary,',
        defaultName: 'Forever Together',
        nameSub: 'Celebrating every chapter written together — from your first hello to forever.',
        dearPrefix: 'To ',
        defaultStory: 'True love is built in the quiet mornings, shared inside jokes, patient hands, and unwavering grace through every season. Thank you for making time together feel effortlessly golden.',
        sig: 'Forever & always yours 💍✨',
        act3Tag: 'ACT III · TIMELINE & MILESTONES',
        act3Head: 'Moments Measured in Love',
        act3Sub: 'Every second together glows brighter beneath the velvet marquee.',
        wishHead: 'To Many More Years',
        wishText: 'May the years ahead hold even deeper laughter, softer mornings, and grander adventures side by side.',
        celBtn: '🥂 Toast to Forever',
        encoreTitle: 'Curtain Call · Forever Encore',
        tiles: [
          { icon: '💫', title: 'First Spark', desc: 'The moment everything quietly changed for the better.' },
          { icon: '🏡', title: 'Shared Haven', desc: 'Finding home not in a place, but wherever you both stand.' },
          { icon: '🌙', title: 'Quiet Strength', desc: 'Standing unwavering together through every tide.' },
          { icon: '✨', title: 'Every Tomorrow', desc: 'The best chapters are still waiting ahead of you.' }
        ]
      },
      hi: {
        banner: 'द एनिवर्सरी गाला शो',
        ornam: '💍 दो दिल · एक सुनहरी कहानी 💍',
        heroTitle: 'सालगिरह मुबारक हो,',
        defaultName: 'हमसफ़र',
        nameSub: 'पहली मुलाकात से लेकर आज तक हर खूबसूरत पल का संगीतमय जश्न।',
        dearPrefix: 'प्रिय ',
        defaultStory: 'सच्चा साथ उन छोटी-छोटी मुस्कानों, अनकही समझ और हर मौसम में एक-दूसरे का हाथ थामे रखने में बसता है। आपका यह साथ हमेशा यूँ ही दमकता रहे।',
        sig: 'हमेशा के लिए आपका/आपकी 💍✨',
        act3Tag: 'अंक III · प्यार का सफ़र',
        act3Head: 'वक्त और यादों की झलक',
        act3Sub: 'साथ बिताया हर पल इस सुनहरे मंच पर चमकता है।',
        wishHead: 'आने वाले अनगिनत सालों के नाम',
        wishText: 'आपका रिश्ता हर साल और गहरा, प्यारा और खुशहाल होता जाए।',
        celBtn: '🥂 साथ का जश्न मनाएँ',
        encoreTitle: 'सदा साथ रहने का वादा',
        tiles: [
          { icon: '💫', title: 'पहली चिंगारी', desc: 'वह पल जब सब कुछ हमेशा के लिए बदल गया।' },
          { icon: '🏡', title: 'सपनों का आशियाना', desc: 'जहाँ दोनों साथ हों, वहीं सबसे प्यारा घर।' },
          { icon: '🌙', title: 'अटूट विश्वास', desc: 'हर परिस्थिति में एक-दूसरे का सबसे बड़ा सहारा।' },
          { icon: '✨', title: 'सुनहरा कल', desc: 'सबसे खूबसूरत अध्याय अभी लिखे जाने बाकी हैं।' }
        ]
      }
    },
    proposal: {
      en: {
        banner: 'A GRAND PROPOSAL SHOW',
        ornam: '💖 Under Every Star in the House 💖',
        heroTitle: 'Will You Marry Me,',
        defaultName: 'My Favorite Soul',
        nameSub: 'One spotlight, one heartbeat, and a question whispered from the deepest part of my heart.',
        dearPrefix: 'My Dearest ',
        defaultStory: 'Before you walked into my world, life was just passing days. With you, even an ordinary Tuesday feels like poetry. Today I bring every light on stage to ask you for all our tomorrows.',
        sig: 'All my heart, waiting for your smile 💖💍',
        act3Tag: 'ACT III · THE GRAND QUESTION',
        act3Head: 'Reasons My Heart Chose You',
        act3Sub: 'Scroll below to seal this moment under golden confetti.',
        wishHead: 'Now & Forever',
        wishText: 'No matter how many years pass, I want every joy and quiet evening to be beside you.',
        celBtn: '💍 Celebrate Our Forever',
        encoreTitle: 'Curtain Call · Just the Beginning',
        tiles: [
          { icon: '🌷', title: 'Your Warmth', desc: 'The calm grace you bring into every single room.' },
          { icon: '🎵', title: 'Your Laughter', desc: 'My all-time favorite melody I never tire of hearing.' },
          { icon: '🌟', title: 'Your Honesty', desc: 'The safe space where I can simply be myself.' },
          { icon: '💍', title: 'Our Promise', desc: 'Choosing each other proudly, every single day.' }
        ]
      },
      hi: {
        banner: 'ग्रैंड प्रपोज़ल शो',
        ornam: '💖 दिल की सबसे प्यारी गुज़ारिश 💖',
        heroTitle: 'क्या तुम मेरी बनोगी,',
        defaultName: 'मेरी धड़कन',
        nameSub: 'सारे सितारों के सामने आज दिल से एक खास सवाल पूछने आया हूँ।',
        dearPrefix: 'मेरी जान ',
        defaultStory: 'तुम्हारे आने से पहले हर दिन बस एक जैसा था, तुम्हारे साथ हर पल कविता बन गया है। आज मैं अपने सारे आने वाले कल तुम्हारे नाम करना चाहता हूँ।',
        sig: 'पूरी शिद्दत और प्यार के साथ 💖💍',
        act3Tag: 'अंक III · दिल का इज़हार',
        act3Head: 'तुम्हें चुनने की हर वजह',
        act3Sub: 'नीचे अपना जवाब चुनें और इस पल को यादगार बनाएँ।',
        wishHead: 'आज और हमेशा के लिए',
        wishText: 'चाहे जितना वक्त गुज़रे, मैं हर खुशी और हर शाम सिर्फ तुम्हारे साथ चाहता हूँ।',
        celBtn: '💍 हमारे हमेशा का जश्न',
        encoreTitle: 'एक नई शुरुआत का आगाज़',
        tiles: [
          { icon: '🌷', title: 'तुम्हारा अपनापन', desc: 'तुम्हारी मुस्कान हर माहौल को रोशन कर देती है।' },
          { icon: '🎵', title: 'तुम्हारी हँसी', desc: 'मेरी सबसे पसंदीदा धुन जिसे मैं हर दिन सुनना चाहता हूँ।' },
          { icon: '🌟', title: 'सच्चा साथ', desc: 'जहाँ बिना कहे भी हर बात समझ ली जाती है।' },
          { icon: '💍', title: 'अटूट वादा', desc: 'हर दिन खुशी से एक-दूसरे को चुनने का वादा।' }
        ]
      }
    },
    festival: {
      en: {
        banner: 'THE GRAND FESTIVE SHOW',
        ornam: '🪔 Lights, Grace & Celebration 🪔',
        heroTitle: 'Happy Festival,',
        defaultName: 'Dear Friends & Family',
        nameSub: 'May sacred warmth, vibrant lights, and joyful prosperity illuminate every corner of your home.',
        dearPrefix: 'Warm Festive Greetings to ',
        defaultNameAlt: 'You & Yours',
        defaultStory: 'Festivals remind us to pause, gather our loved ones close, light up the dark with gratitude, and share sweetness that lingers all year long. Wishing you abundance, peace, and celebration!',
        sig: 'With festive warmth & blessings 🪔✨',
        act3Tag: 'ACT III · ILLUMINATE THE STAGE',
        act3Head: 'Light the Festive Diyas',
        act3Sub: 'Tap each golden diya below to illuminate the stage with peace, prosperity & joy.',
        wishHead: 'A Season of Light',
        wishText: 'May every lamp lit tonight chase away shadows and bring radiant harmony into your life.',
        celBtn: '🎆 Ignite Festive Fireworks',
        encoreTitle: 'Curtain Call · Peace & Light',
        tiles: [
          { icon: '🪔', title: 'Inner Light', desc: 'Clarity and serene peace guiding every step.' },
          { icon: '🌺', title: 'Warm Home', desc: 'Doors open to harmony, love, and welcome.' },
          { icon: '🪙', title: 'Abundance', desc: 'Fruitful work and joyful prosperity this season.' },
          { icon: '🎊', title: 'Togetherness', desc: 'Laughter shared around tables bright with celebration.' }
        ]
      },
      hi: {
        banner: 'भव्य उत्सव महोत्सव शो',
        ornam: '🪔 रोशनी, उमंग और मंगल कामनाएँ 🪔',
        heroTitle: 'शुभ उत्सव,',
        defaultName: 'प्रियजन एवं परिवार',
        nameSub: 'दीयों की चमक, खुशियों की मिठास और अपनों के स्नेह से आपका घर आँगन दमक उठे।',
        dearPrefix: 'हार्दिक शुभकामनाएँ, ',
        defaultStory: 'त्योहार हमें अपनों के करीब आने, कृतज्ञता के दीप जलाने और जीवन में नई उमंग भरने का संदेश देते हैं। आपको सुख, शांति और समृद्धि की ढेरों शुभकामनाएँ!',
        sig: 'मंगलमय शुभकामनाओं सहित 🪔✨',
        act3Tag: 'अंक III · दीप प्रज्वलन मंच',
        act3Head: 'उत्सव के सुनहरे दीये जलाएँ',
        act3Sub: 'हर दीये पर टैप करके सुख, शांति और प्रकाश से मंच को रोशन करें।',
        wishHead: 'प्रकाश और आनंद का पर्व',
        wishText: 'यह पावन अवसर आपके जीवन के हर अंधकार को दूर कर सुनहरी खुशियाँ लाए।',
        celBtn: '🎆 उत्सव की आतिशबाज़ी चलाएँ',
        encoreTitle: 'सुख, शांति और उजाला',
        tiles: [
          { icon: '🪔', title: 'आत्मिक प्रकाश', desc: 'हर कदम पर सही राह और शांति का वास।' },
          { icon: '🌺', title: 'स्नेहिल परिवार', desc: 'घर-आँगन में प्यार और सद्भाव की महक।' },
          { icon: '🪙', title: 'सुख-समृद्धि', desc: 'कार्य में सफलता और भरपूर बरकत।' },
          { icon: '🎊', title: 'संगति का आनंद', desc: 'अपनों संग मीठी यादें और उत्सव।' }
        ]
      }
    },
    sorry: {
      en: {
        banner: 'A HEARTFELT APOLOGY',
        ornam: '🕊️ Sincerely From the Heart 🕊️',
        heroTitle: 'I Am Truly Sorry,',
        defaultName: 'Dearest One',
        nameSub: 'Every light is humbled tonight just to tell you how deeply you matter and how sorry I am.',
        dearPrefix: 'Dear ',
        defaultStory: 'Hurting someone I care about weighs heavier than any spotlight can hold. No excuses, no rushing — only genuine remorse, open ears, and a quiet promise to learn, mend, and show up better for you.',
        sig: 'Humbly & sincerely yours 🕊️💛',
        act3Tag: 'ACT III · SINCERE PROMISES',
        act3Head: 'My Olive Branches to You',
        act3Sub: 'Tap each seal to read a heartfelt commitment — and forgive whenever your heart is ready.',
        wishHead: 'Whenever You Are Ready',
        wishText: 'Your feelings come first. Thank you for even taking a quiet moment to read this.',
        celBtn: '🕊️ Send a Peace & Hug Sign',
        encoreTitle: 'Curtain Call · Standing Honest',
        tiles: [
          { icon: '👂', title: 'I Will Listen', desc: 'Without interrupting or defending — truly hearing your heart.' },
          { icon: '🤝', title: 'I Own My Mistake', desc: 'Taking full responsibility without excuses or shifting blame.' },
          { icon: '🕯️', title: 'Action Over Words', desc: 'Proving my care consistently through patience and respect.' },
          { icon: '💛', title: 'You Matter Most', desc: 'Nothing is more precious to me than your peace of mind.' }
        ]
      },
      hi: {
        banner: 'दिल से क्षमा याचना',
        ornam: '🕊️ सच्चे मन से माफ़ी 🕊️',
        heroTitle: 'दिल से माफ़ी चाहता हूँ,',
        defaultName: 'प्रिय मित्र',
        nameSub: 'आपकी भावनाएँ मेरे लिए सबसे बढ़कर हैं — अपनी गलती मानकर सच्चे दिल से क्षमा माँगता हूँ।',
        dearPrefix: 'प्रिय ',
        defaultStory: 'मेरी वजह से आपको जो ठेस पहुँची उसका मुझे गहरा अफसोस है। बिना किसी बहाने के, मैं अपनी भूल स्वीकार करता हूँ और वादा करता हूँ कि आगे से आपके विश्वास की पूरी कद्र करूँगा।',
        sig: 'सच्चे मन और सम्मान के साथ 🕊️💛',
        act3Tag: 'अंक III · दिल से किए वादे',
        act3Head: 'भरोसा लौटाने का वादा',
        act3Sub: 'हर वादे को पढ़ें और जब दिल कहे तब मुस्कुरा कर माफ़ करें।',
        wishHead: 'जब आपका मन तैयार हो',
        wishText: 'आपका सुकून सबसे पहले है। इसे पढ़ने के लिए आपका दिल से धन्यवाद।',
        celBtn: '🕊️ सुकून और प्यार भेजें',
        encoreTitle: 'सच्चाई और सम्मान के साथ',
        tiles: [
          { icon: '👂', title: 'पूरी बात सुनूँगा', desc: 'बिना किसी सफाई के आपकी भावनाओं को समझूँगा।' },
          { icon: '🤝', title: 'अपनी भूल मानता हूँ', desc: 'बिना किसी बहाने के पूरी ज़िम्मेदारी स्वीकार है।' },
          { icon: '🕯️', title: 'व्यवहार से साबित करूँगा', desc: 'सिर्फ शब्दों में नहीं, हर कदम पर बदलाव दिखेगा।' },
          { icon: '💛', title: 'आपका मान सबसे ऊपर', desc: 'आपकी मुस्कान और शांति मेरे लिए सबसे कीमती है।' }
        ]
      }
    },
    thankyou: {
      en: {
        banner: 'THE GRATITUDE GALA',
        ornam: '🙏 Standing Ovation · Thank You 🙏',
        heroTitle: 'Thank You So Much,',
        defaultName: 'Wonderful Soul',
        nameSub: 'A standing ovation under golden spotlights for your kindness, generosity, and presence.',
        dearPrefix: 'With Deep Gratitude to ',
        defaultStory: 'Some people quietly make the entire world feel kinder just by being themselves. Your thoughtfulness, time, and generosity meant more than words can easily hold — thank you from the very bottom of my heart!',
        sig: 'With endless appreciation 🌿✨',
        act3Tag: 'ACT III · HALL OF GRATITUDE',
        act3Head: 'Honors Under the Spotlight',
        act3Sub: 'Every tap celebrates the difference your kindness made.',
        wishHead: 'Forever Appreciated',
        wishText: 'May the same warmth you so freely give away return to you multiplied tenfold.',
        celBtn: '👏 Give a Standing Ovation',
        encoreTitle: 'Curtain Call · Heartfelt Thanks',
        tiles: [
          { icon: '🌿', title: 'Pure Kindness', desc: 'Helping effortlessly when it truly mattered most.' },
          { icon: '🏆', title: 'Steady Support', desc: 'Standing by with encouragement that lifted everything.' },
          { icon: '☀️', title: 'Warm Presence', desc: 'Making every moment brighter just by showing up.' },
          { icon: '✨', title: 'Lasting Impact', desc: 'A generous gesture that will never be forgotten.' }
        ]
      },
      hi: {
        banner: 'कृतज्ञता सम्मान शो',
        ornam: '🙏 दिल से कोटि-कोटि धन्यवाद 🙏',
        heroTitle: 'तहे दिल से धन्यवाद,',
        defaultName: 'नेक इंसान',
        nameSub: 'आपकी उदारता, सहयोग और स्नेह के लिए आज का पूरा मंच तालियों के साथ आभार व्यक्त करता है।',
        dearPrefix: 'हार्दिक आभार, ',
        defaultStory: 'कुछ लोग अपने सरल व्यवहार और मदद से पूरी दुनिया को खूबसूरत बना देते हैं। सही समय पर आपके साथ और अपनापन ने जो फर्क डाला, उसके लिए शब्द कम पड़ जाते हैं — दिल से शुक्रिया!',
        sig: 'असीम सम्मान और धन्यवाद सहित 🌿✨',
        act3Tag: 'अंक III · सम्मान एवं आभार',
        act3Head: 'आपकी नेकी का सम्मान',
        act3Sub: 'आपकी मदद के लिए दिल से तालियाँ बजाएँ।',
        wishHead: 'सदा आभारी',
        wishText: 'ईश्वर करे जो खुशियाँ आप दूसरों को देते हैं, वे कई गुना होकर आपको मिलें।',
        celBtn: '👏 स्टैंडिंग ओवेशन दें',
        encoreTitle: 'दिल की गहराइयों से धन्यवाद',
        tiles: [
          { icon: '🌿', title: 'निस्वार्थ दया', desc: 'ज़रूरत के वक्त बिना कहे साथ निभाने का जज़्बा।' },
          { icon: '🏆', title: 'सच्चा हौसला', desc: 'आपके शब्दों और साथ ने हमेशा हिम्मत बढ़ाई।' },
          { icon: '☀️', title: 'सकारात्मक ऊर्जा', desc: 'आपकी मौजूदगी ही माहौल को खुशनुमा बना देती है।' },
          { icon: '✨', title: 'अमिट छाप', desc: 'आपका यह उपकार हमेशा याद रखा जाएगा।' }
        ]
      }
    }
  };

  function makeFallbackCardSvg(label, icon, accent1, accent2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#180820"/>
          <stop offset="55%" stop-color="${accent2}"/>
          <stop offset="100%" stop-color="#0b0311"/>
        </linearGradient>
        <radialGradient id="s" cx="50%" cy="42%" r="54%">
          <stop offset="0%" stop-color="${accent1}" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="${accent1}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="800" height="600" fill="url(#g)"/>
      <rect width="800" height="600" fill="url(#s)"/>
      <rect x="28" y="28" width="744" height="544" rx="22" fill="none" stroke="${accent1}" stroke-opacity="0.45" stroke-width="2"/>
      <text x="400" y="275" font-size="92" text-anchor="middle" dominant-baseline="middle">${icon}</text>
      <text x="400" y="385" font-family="Georgia, serif" font-size="30" font-weight="bold" fill="#fff6e5" text-anchor="middle">${label}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function safeAudioChime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = ctx.currentTime;
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.7);
      });
    } catch (e) { /* audio optional */ }
  }

  function fireFallbackCanvasConfetti(colors) {
    try {
      const cvs = document.createElement('canvas');
      cvs.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483050;';
      document.body.appendChild(cvs);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = window.innerWidth, H = window.innerHeight;
      cvs.width = Math.max(1, Math.floor(W * dpr));
      cvs.height = Math.max(1, Math.floor(H * dpr));
      const ctx = cvs.getContext('2d');
      if (!ctx) { cvs.remove(); return; }
      ctx.scale(dpr, dpr);
      const particles = [];
      const spawn = (ox, oy, count, minA, maxA) => {
        for (let i = 0; i < count; i++) {
          const ang = minA + Math.random() * (maxA - minA);
          const spd = 6 + Math.random() * 9;
          particles.push({
            x: ox * W, y: oy * H,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
            w: 6 + Math.random() * 6, h: 4 + Math.random() * 5,
            rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.24,
            color: colors[Math.floor(Math.random() * colors.length)],
            life: 1, decay: 0.008 + Math.random() * 0.006
          });
        }
      };
      spawn(0.5, 0.62, 85, -Math.PI * 0.92, -Math.PI * 0.08);
      setTimeout(() => {
        spawn(0.1, 0.72, 50, -Math.PI * 0.45, -Math.PI * 0.05);
        spawn(0.9, 0.72, 50, -Math.PI * 0.95, -Math.PI * 0.55);
      }, 220);
      const tick = () => {
        ctx.clearRect(0, 0, W, H);
        let alive = 0;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (p.life <= 0) continue;
          p.vx *= 0.985;
          p.vy = p.vy * 0.985 + 0.32;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vr;
          p.life -= p.decay;
          if (p.life > 0 && p.y < H + 40) {
            alive++;
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
          }
        }
        if (alive > 0) requestAnimationFrame(tick);
        else cvs.remove();
      };
      requestAnimationFrame(tick);
    } catch (e) {}
  }

  function fireCelebrationBursts() {
    safeAudioChime();
    const colors = ['#f6d365', '#e11d48', '#ffffff', '#fbbf24', '#c084fc'];
    if (typeof window.confetti === 'function') {
      try {
        window.confetti({ particleCount: 85, spread: 80, origin: { y: 0.62 }, zIndex: 2147483050, colors });
        setTimeout(() => {
          window.confetti({ particleCount: 55, angle: 60, spread: 60, origin: { x: 0.1, y: 0.7 }, zIndex: 2147483050, colors });
          window.confetti({ particleCount: 55, angle: 120, spread: 60, origin: { x: 0.9, y: 0.7 }, zIndex: 2147483050, colors });
        }, 240);
      } catch (e) {
        fireFallbackCanvasConfetti(colors);
      }
    } else {
      fireFallbackCanvasConfetti(colors);
    }
    try {
      window.dispatchEvent(new CustomEvent('greeterStageFireworks'));
    } catch (e) {}
  }

  function getLang() {
    try {
      const p = new URLSearchParams(window.location.search).get('lang');
      if (p === 'hi' || p === 'en') return p;
      const saved = localStorage.getItem('greeter_lang');
      if (saved === 'hi' || saved === 'en') return saved;
    } catch (e) {}
    return 'en';
  }

  function readUserData() {
    try {
      return JSON.parse(localStorage.getItem('userData') || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function resolveStrings(cfg) {
    const lang = getLang();
    const occasion = cfg.occasion || 'birthday';
    const basePack = OCCASION_I18N[occasion] || OCCASION_I18N.birthday;
    const t = Object.assign({}, basePack[lang] || basePack.en);

    const params = new URLSearchParams(window.location.search);
    const ud = readUserData();

    const pName = params.get('name');
    const recipient = (pName ? decodeURIComponent(pName) : '')
      || ud.recipientName
      || ud.name
      || (window._magicConfig && window._magicConfig.userName)
      || t.defaultName;

    // Occasion specific dynamic headlines
    if (occasion === 'proposal') {
      const pFor = (params.get('proposalFor') || ud.proposalFor || '').toLowerCase();
      const customQ = params.get('question') || ud.proposalQuestion;
      if (customQ) {
        let cleanQ = customQ.trim();
        if (cleanQ.endsWith('?')) cleanQ = cleanQ.slice(0, -1).trim();
        t.heroTitle = cleanQ + ',';
      } else if (lang !== 'hi' && pFor) {
        if (pFor === 'girlfriend') t.heroTitle = 'Will You Be My Girlfriend,';
        else if (pFor === 'boyfriend') t.heroTitle = 'Will You Be My Boyfriend,';
        else if (pFor === 'bestfriend') t.heroTitle = 'Will You Be My Best Friend,';
        else if (pFor === 'partner') t.heroTitle = 'Will You Be My Partner,';
      }
    } else if (occasion === 'festival') {
      const festName = params.get('festival') || ud.festivalName || '';
      if (festName) {
        t.heroTitle = lang === 'hi' ? `${festName} की शुभकामनाएँ,` : `Happy ${festName},`;
      }
    }

    const creatingFor = ud.creatingFor || ud.senderName || ud.creatingForInput || '';
    const nameSub = creatingFor
      ? (lang === 'hi' ? `${creatingFor} की तरफ़ से विशेष प्रस्तुति · ${t.nameSub}` : `Dedicated especially for ${creatingFor} · ${t.nameSub}`)
      : t.nameSub;

    const story = ud.story || ud.message || t.defaultStory;
    const wishes = ud.wishes || t.wishText;

    return { lang, occasion, ud, recipient, creatingFor, nameSub, story, wishes, t };
  }

  function renderOccasionWidget(state, cfg) {
    const host = document.getElementById('gs-occasion-widget');
    if (!host) return;

    const { occasion, lang, ud, t } = state;
    let html = '';

    // 1) Anniversary Live Counter
    if (occasion === 'anniversary') {
      html += `
        <div class="gs-counter-row" id="gs-anniv-counter">
          <div class="gs-counter-box"><div class="gs-counter-num" id="cYears">1</div><div class="gs-counter-lbl">${lang === 'hi' ? 'वर्ष' : 'Years'}</div></div>
          <div class="gs-counter-box"><div class="gs-counter-num" id="cMonths">4</div><div class="gs-counter-lbl">${lang === 'hi' ? 'माह' : 'Months'}</div></div>
          <div class="gs-counter-box"><div class="gs-counter-num" id="cDays">18</div><div class="gs-counter-lbl">${lang === 'hi' ? 'दिन' : 'Days'}</div></div>
          <div class="gs-counter-box"><div class="gs-counter-num" id="cHours">12</div><div class="gs-counter-lbl">${lang === 'hi' ? 'घंटे' : 'Hours'}</div></div>
        </div>
      `;
    }

    // 2) Interactive Tiles Grid (present for all occasions)
    const tiles = (occasion === 'anniversary' && Array.isArray(ud.memories) && ud.memories.length)
      ? ud.memories.slice(0, 4).map((m, i) => ({
          icon: ['💫', '💍', '🌙', '✨'][i % 4],
          title: m.year || (lang === 'hi' ? `अध्याय ${i + 1}` : `Chapter ${i + 1}`),
          desc: m.text || ''
        }))
      : t.tiles;

    html += `<div class="gs-interactive-grid">`;
    tiles.forEach((tile) => {
      html += `
        <div class="gs-magic-tile" tabindex="0" role="button">
          <span class="tile-icon">${tile.icon}</span>
          <div class="tile-title">${tile.title}</div>
          <div class="tile-desc">${tile.desc}</div>
        </div>
      `;
    });
    html += `</div>`;

    // 3) Occasion Signature Interactive Micro-Stage
    if (occasion === 'birthday') {
      const candleLabel = lang === 'hi' ? '🎂 मोमबत्तियों पर टैप करें और अपनी विश माँगें!' : '🎂 Tap each glowing candle to make your birthday wish!';
      html += `
        <div class="gs-candles-stage" id="gs-candles-box">
          <div style="font-size:14px;font-weight:700;color:var(--gs-accent-soft);" id="gs-candle-status">${candleLabel}</div>
          <div class="gs-candles-row">
            ${[1, 2, 3, 4, 5].map(n => `
              <button type="button" class="gs-candle-btn" data-candle="${n}" aria-label="Candle ${n}">
                <div class="gs-candle-flame"></div>
                <div class="gs-candle-body"></div>
              </button>
            `).join('')}
          </div>
          <button type="button" class="gs-btn-velvet" id="gs-relight-candles" style="font-size:12px;padding:7px 14px;display:none;">
            🔥 ${lang === 'hi' ? 'मोमबत्तियाँ फिर से जलाएँ' : 'Relight Stage Candles'}
          </button>
        </div>
      `;
    } else if (occasion === 'proposal') {
      html += `
        <div class="gs-proposal-box" id="gs-proposal-stage">
          <div style="font-size:34px;margin-bottom:8px;">💍✨</div>
          <div style="font-family:var(--gs-font-display);font-size:24px;font-weight:800;color:#fff;" id="gs-prop-q">
            ${lang === 'hi' ? 'क्या आप हमेशा मेरे साथ चलेंगे?' : 'Say Yes Under Every Spotlight Tonight?'}
          </div>
          <div class="gs-proposal-btns">
            <button type="button" class="gs-btn-gold" id="gs-prop-yes">💖 ${lang === 'hi' ? 'हाँ, हमेशा!' : 'Yes, Forever!'}</button>
            <button type="button" class="gs-btn-velvet" id="gs-prop-no">${lang === 'hi' ? 'सोचने दो 🙈' : 'Let Me Blush 🙈'}</button>
          </div>
        </div>
      `;
    } else if (occasion === 'festival') {
      const diyaNames = lang === 'hi'
        ? ['शांति', 'समृद्धि', 'उमंग', 'स्वास्थ्य', 'स्नेह']
        : ['Peace', 'Prosperity', 'Joy', 'Strength', 'Unity'];
      html += `
        <div class="gs-candles-stage" id="gs-diya-stage">
          <div style="font-size:14px;font-weight:700;color:var(--gs-accent-soft);" id="gs-diya-status">
            🪔 ${lang === 'hi' ? 'सभी 5 सुनहरे दीये जलाएँ' : 'Tap all 5 Golden Diyas to Illuminate the Stage'}
          </div>
          <div class="gs-candles-row" style="gap:14px;margin-top:14px;">
            ${diyaNames.map((nm, i) => `
              <button type="button" class="gs-btn-velvet gs-diya-btn" data-diya="${i}" style="border-radius:14px;padding:10px 14px;">
                <span style="font-size:20px;">🪔</span> <span>${nm}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (occasion === 'sorry') {
      html += `
        <div class="gs-proposal-box" id="gs-sorry-stage">
          <div style="font-size:15px;color:var(--gs-muted);margin-bottom:12px;">
            ${lang === 'hi' ? 'क्या हम फिर से मुस्कुरा कर नई शुरुआत कर सकते हैं?' : 'When your heart feels ready, tap below to send a peaceful signal:'}
          </div>
          <button type="button" class="gs-btn-gold" id="gs-peace-btn">🕊️ ${lang === 'hi' ? 'हग और माफ़ी स्वीकारें' : 'Accept Peace & Hug'}</button>
        </div>
      `;
    } else if (occasion === 'thankyou') {
      html += `
        <div class="gs-proposal-box" id="gs-thankyou-stage">
          <div style="font-size:15px;color:var(--gs-muted);margin-bottom:12px;">
            ${lang === 'hi' ? 'मंच पर अपने स्नेह की रोशनी स्वीकार करें' : 'Collect a golden spotlight applause for your kindness:'}
          </div>
          <button type="button" class="gs-btn-gold" id="gs-applause-btn">👏 ${lang === 'hi' ? 'तालियाँ और आभार' : 'Claim Standing Ovation'}</button>
        </div>
      `;
    }

    host.innerHTML = html;

    // Bind tile spotlight feedback
    host.querySelectorAll('.gs-magic-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        tile.classList.toggle('is-lit');
        safeAudioChime();
      });
    });

    // Bind Birthday candles
    if (occasion === 'birthday') {
      const candles = Array.from(host.querySelectorAll('.gs-candle-btn'));
      const relight = host.querySelector('#gs-relight-candles');
      const status = host.querySelector('#gs-candle-status');
      candles.forEach((btn) => {
        btn.addEventListener('click', () => {
          btn.classList.add('is-blown');
          const remaining = candles.filter(c => !c.classList.contains('is-blown')).length;
          if (remaining === 0) {
            if (status) status.textContent = lang === 'hi' ? '🎉 आपकी सारी दुआएँ कुबूल हों! हैप्पी बर्थडे!' : '🎉 Wish Sealed Under the Spotlights! Happy Birthday!';
            if (relight) relight.style.display = 'inline-flex';
            fireCelebrationBursts();
          } else {
            if (status) status.textContent = lang === 'hi' ? `✨ ${remaining} मोमबत्तियाँ बाकी हैं...` : `✨ ${remaining} stage candle${remaining > 1 ? 's' : ''} left to blow out...`;
          }
        });
      });
      if (relight) {
        relight.addEventListener('click', () => {
          candles.forEach(c => c.classList.remove('is-blown'));
          relight.style.display = 'none';
          if (status) status.textContent = lang === 'hi' ? '🎂 मोमबत्तियों पर टैप करें और अपनी विश माँगें!' : '🎂 Tap each glowing candle to make your birthday wish!';
        });
      }
    }

    // Bind Proposal buttons
    if (occasion === 'proposal') {
      const yesBtn = host.querySelector('#gs-prop-yes');
      const noBtn = host.querySelector('#gs-prop-no');
      const qEl = host.querySelector('#gs-prop-q');
      if (yesBtn && qEl) {
        yesBtn.addEventListener('click', () => {
          qEl.innerHTML = lang === 'hi' ? '💖 हमेशा की शुरुआत आज से! 💖' : '💖 Forever Begins Right Here! 💖';
          if (noBtn) noBtn.style.display = 'none';
          yesBtn.textContent = lang === 'hi' ? '🥂 जश्न शुरू!' : '🥂 Forever Sealed!';
          fireCelebrationBursts();
        });
      }
      if (noBtn) {
        const dodge = () => {
          const rx = (Math.random() - 0.5) * 90;
          const ry = (Math.random() - 0.5) * 32;
          noBtn.style.transform = `translate(${rx}px, ${ry}px)`;
        };
        noBtn.addEventListener('mouseenter', dodge);
        noBtn.addEventListener('click', dodge);
      }
    }

    // Bind Festival Diyas
    if (occasion === 'festival') {
      const diyas = Array.from(host.querySelectorAll('.gs-diya-btn'));
      const dStat = host.querySelector('#gs-diya-status');
      diyas.forEach((btn) => {
        btn.addEventListener('click', () => {
          btn.style.background = 'linear-gradient(135deg, #f59e0b, #ea580c)';
          btn.style.color = '#1a0605';
          btn.dataset.lit = '1';
          const litCount = diyas.filter(b => b.dataset.lit === '1').length;
          safeAudioChime();
          if (litCount === diyas.length) {
            if (dStat) dStat.textContent = lang === 'hi' ? '🪔✨ पूरा मंच दिव्य प्रकाश से जगमगा उठा!' : '🪔✨ The Whole Arena Shines Bright! Happy Celebrations!';
            fireCelebrationBursts();
          }
        });
      });
    }

    // Bind Sorry Peace button
    if (occasion === 'sorry') {
      const pBtn = host.querySelector('#gs-peace-btn');
      if (pBtn) {
        pBtn.addEventListener('click', () => {
          pBtn.textContent = lang === 'hi' ? '💛 दिल से धन्यवाद · मुस्कान लौटी!' : '💛 Thank You for Your Grace & Warmth';
          fireCelebrationBursts();
        });
      }
    }

    // Bind Thank You applause button
    if (occasion === 'thankyou') {
      const aBtn = host.querySelector('#gs-applause-btn');
      if (aBtn) {
        aBtn.addEventListener('click', () => {
          aBtn.textContent = lang === 'hi' ? '🌟 तालियों की गूँज के साथ धन्यवाद!' : '🌟 Spotlight Applause Claimed · Thank You!';
          fireCelebrationBursts();
        });
      }
    }

    // Bind Anniversary live ticker
    if (occasion === 'anniversary') {
      updateAnniversaryClock(ud.annivDate);
    }
  }

  function updateAnniversaryClock(annivDateStr) {
    const start = annivDateStr ? new Date(annivDateStr) : null;
    const refDate = (start && !isNaN(start.getTime()))
      ? start
      : new Date(Date.now() - (425 * 24 * 60 * 60 * 1000));
    const tick = () => {
      const diff = Math.max(0, Date.now() - refDate.getTime());
      const totalDays = Math.floor(diff / (24 * 60 * 60 * 1000));
      const years = Math.floor(totalDays / 365);
      const months = Math.floor((totalDays % 365) / 30);
      const days = (totalDays % 365) % 30;
      const hours = Math.floor((diff / (60 * 60 * 1000)) % 24);
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
      set('cYears', years);
      set('cMonths', months);
      set('cDays', days);
      set('cHours', hours);
    };
    tick();
    if (!window._gsAnnivTimer) {
      window._gsAnnivTimer = setInterval(tick, 60000);
    }
  }

  function renderGallery(state, cfg) {
    const gallery = document.getElementById('gallery');
    if (!gallery) return;

    const { ud, lang } = state;
    if (window.__IS_GENERATED_PAGE__ && gallery.querySelectorAll('img').length > 0) {
      gallery.querySelectorAll('img').forEach((img) => {
        const card = img.closest('.gs-photo-card, .gallery-item, .mem-thumb') || img;
        card.addEventListener('click', () => openLightbox(img.src));
      });
      return;
    }

    const uploaded = (Array.isArray(ud.photos) && ud.photos.length)
      ? ud.photos.filter(Boolean).map((src, idx) => ({
          src,
          cap: (lang === 'hi' ? `यादगार पल #${idx + 1}` : `Golden Memory #${idx + 1}`)
        }))
      : (Array.isArray(window.userPhotos) && window.userPhotos.length)
        ? window.userPhotos.filter(Boolean).map((src, idx) => ({
            src,
            cap: (lang === 'hi' ? `यादगार पल #${idx + 1}` : `Golden Memory #${idx + 1}`)
          }))
        : (Array.isArray(ud.memories) && ud.memories.some(m => m && (m.img || m.src)))
          ? ud.memories.filter(m => m && (m.img || m.src)).map((m, idx) => ({
              src: m.img || m.src,
              cap: m.text || (lang === 'hi' ? `यादगार पल #${idx + 1}` : `Golden Memory #${idx + 1}`)
            }))
          : [];

    const items = uploaded.length > 0
      ? uploaded
      : [
          {
            src: makeFallbackCardSvg(lang === 'hi' ? 'सुनहरी यादें' : 'Starlit Spotlight', '✨', cfg.accent || '#f6d365', cfg.bgMid || '#230616'),
            cap: lang === 'hi' ? 'मंच की पहली झलक' : 'Act I · Spotlight Debut'
          },
          {
            src: makeFallbackCardSvg(lang === 'hi' ? 'दिल के करीब' : 'Cherished Moment', cfg.crown || '👑', cfg.accent || '#f6d365', cfg.bgMid || '#2b0920'),
            cap: lang === 'hi' ? 'खूबसूरत एहसास' : 'Act II · Cherished Memories'
          },
          {
            src: makeFallbackCardSvg(lang === 'hi' ? 'यादगार जश्न' : 'Grand Finale', '🎆', cfg.accent || '#f6d365', cfg.bgMid || '#1a0624'),
            cap: lang === 'hi' ? 'अंतिम जश्न' : 'Act III · Forever Encore'
          }
        ];

    gallery.innerHTML = '';
    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'gs-photo-card';
      card.innerHTML = `<img src="${item.src}" alt="${item.cap}" loading="lazy"><div class="gs-photo-cap">${item.cap}</div>`;
      card.addEventListener('click', () => openLightbox(item.src));
      gallery.appendChild(card);
    });
  }

  function openLightbox(src) {
    let lb = document.getElementById('gs-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'gs-lightbox';
      lb.className = 'gs-lightbox';
      lb.innerHTML = `
        <button type="button" class="gs-lightbox-close" aria-label="Close">×</button>
        <img src="" alt="Preview">
      `;
      lb.addEventListener('click', (e) => {
        if (e.target === lb || e.target.classList.contains('gs-lightbox-close')) {
          lb.classList.remove('is-open');
        }
      });
      document.body.appendChild(lb);
    }
    const img = lb.querySelector('img');
    if (img) img.src = src;
    lb.classList.add('is-open');
  }

  function hydrateDom(cfg) {
    const state = resolveStrings(cfg);
    const { recipient, nameSub, story, wishes, t } = state;

    if (!window.__IS_GENERATED_PAGE__) {
      const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };
      setTxt('gs-banner', t.banner);
      setTxt('gs-ornam', t.ornam);
      setTxt('heroTitle', t.heroTitle);
      setTxt('heroName', recipient);
      setTxt('nameSub', nameSub);
      setTxt('storyTop', `${t.dearPrefix}${recipient},`);
      setTxt('storyBody', story);
      setTxt('storySig', t.sig);
      setTxt('gs-act3-tag', t.act3Tag);
      setTxt('gs-act3-head', t.act3Head);
      setTxt('gs-act3-sub', t.act3Sub);
      setTxt('wishHead', t.wishHead);
      setTxt('wishText', wishes);
      setTxt('celBtn', t.celBtn);
      setTxt('gs-encore-sub', t.encoreTitle);
      setTxt('encoreTopBtn', state.lang === 'hi' ? (cfg.occasion === 'sorry' ? '🤍 प्यार भेजें' : '🎉 जश्न मनाएं') : (cfg.occasion === 'sorry' ? '🤍 Send Love' : '🎉 Celebrate'));
    }

    renderOccasionWidget(state, cfg);
    renderGallery(state, cfg);
  }

  function startAmbientCanvas(cfg) {
    const canvas = document.getElementById('gs-ambient-frame');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(W * dpr));
      canvas.height = Math.max(1, Math.floor(H * dpr));
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    };
    resize();
    window.addEventListener('resize', resize);

    const motes = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.9 + (i % 3) * 0.75,
      sp: 0.00018 + Math.random() * 0.00035,
      ph: Math.random() * Math.PI * 2,
      gold: i % 4 !== 0
    }));

    const accentHex = cfg.accent || '#f6d365';

    let rafId = null;
    const render = (now) => {
      rafId = requestAnimationFrame(render);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const liveCurtainFrame = document.body && document.body.dataset.curtainFrameActive === '1';

      // Ambient drifting golden stage stardust
      motes.forEach((m) => {
        m.y -= m.sp;
        if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.002 + m.ph));
        ctx.beginPath();
        ctx.arc(m.x * W, m.y * H, m.r, 0, Math.PI * 2);
        ctx.fillStyle = m.gold ? accentHex : '#ffffff';
        ctx.globalAlpha = pulse * 0.55;
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Subtle hairline proscenium frame fallback ONLY when curtainReveal frame is NOT active
      if (!liveCurtainFrame && W >= 320) {
        const pad = W < 640 ? 8 : 14;
        ctx.save();
        ctx.strokeStyle = accentHex;
        ctx.globalAlpha = 0.18;
        ctx.lineWidth = 1.25;
        ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

        // Soft glowing corner bulbs so standalone preview still feels theatrical without duplicating curtainReveal
        const step = W < 640 ? 54 : 68;
        for (let x = pad + 24; x < W - pad - 16; x += step) {
          const glow = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.004 + x * 0.05));
          ctx.globalAlpha = glow * 0.55;
          ctx.fillStyle = accentHex;
          ctx.beginPath();
          ctx.arc(x, pad, 2.2, 0, Math.PI * 2);
          ctx.arc(x, H - pad, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };
    rafId = requestAnimationFrame(render);
  }

  function spawnCelebrateShower(cfg) {
    if (!document.getElementById('gs-celebrate-shower-kf')) {
      const st = document.createElement('style');
      st.id = 'gs-celebrate-shower-kf';
      st.textContent = '@keyframes gsCelebrateRise { 0% { transform: translateY(0) scale(0.75) rotate(0deg); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateY(-78vh) scale(1.25) rotate(28deg); opacity: 0; } }';
      (document.head || document.body).appendChild(st);
    }
    const icons = cfg?.occasion === 'sorry' ? ['🤍', '🕊️', '✨', '💛'] : ['🎉', '✨', '💖', '🌸', '🥳'];
    for (let i = 0; i < 16; i++) {
      setTimeout(() => {
        const el = document.createElement('div');
        el.textContent = icons[Math.floor(Math.random() * icons.length)];
        el.style.cssText = `position:fixed; left:${8 + Math.random() * 84}%; bottom:-20px; font-size:${1.3 + Math.random() * 1.1}rem; pointer-events:none; z-index:2147483000; animation:gsCelebrateRise ${2.1 + Math.random() * 1.2}s ease-out forwards;`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 3500);
      }, i * 70);
    }
  }

  function bindGlobalActions() {
    const fwBtn = document.getElementById('heroFireworksBtn');
    const celBtn = document.getElementById('celBtn');
    const encoreFw = document.getElementById('encoreFireworksBtn');
    const encoreTop = document.getElementById('encoreTopBtn');
    const cfg = window.GREETER_GRAND_SHOW_CFG || {};

    [fwBtn, celBtn, encoreFw].forEach((b) => {
      if (b) b.addEventListener('click', fireCelebrationBursts);
    });

    if (encoreTop) {
      encoreTop.addEventListener('click', () => {
        fireCelebrationBursts();
        spawnCelebrateShower(cfg);
      });
    }
  }

  function init() {
    const cfg = window.GREETER_GRAND_SHOW_CFG || { occasion: 'birthday', accent: '#f6d365', bgMid: '#230616', crown: '👑' };
    document.documentElement.dataset.greeterGrandShow = '1';
    if (document.body) {
      document.body.dataset.gsOccasion = cfg.occasion || 'birthday';
    }
    hydrateDom(cfg);
    bindGlobalActions();
    startAmbientCanvas(cfg);

    window.addEventListener('storage', (e) => {
      if (e.key === 'userData' || e.key === 'greeter_lang') {
        hydrateDom(cfg);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
