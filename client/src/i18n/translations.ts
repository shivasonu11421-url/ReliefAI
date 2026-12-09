export type LangCode = 'en' | 'te' | 'hi';

export const CITIZEN_I18N: Record<
  LangCode,
  {
    title: string;
    subtitle: string;
    oneClickSos: string;
    emergencyDesc: string;
    regionLabel: string;
    peopleLabel: string;
    vulnerableLabel: string;
    suppliesLabel: string;
    shareLocation: string;
    uploadPhoto: string;
    recordVoice: string;
    stopVoice: string;
    submitSos: string;
    offlineMode: string;
    offlineBanner: string;
    syncQueue: string;
    trackTitle: string;
    trackPlaceholder: string;
    trackBtn: string;
    nearbyShelters: string;
    supplies: Record<string, string>;
  }
> = {
  en: {
    title: 'Citizen Emergency SOS Portal',
    subtitle: 'Simple, low-bandwidth emergency assistance. Your exact location is never shown publicly.',
    oneClickSos: 'ONE-CLICK EMERGENCY SOS',
    emergencyDesc: 'Describe your situation (flooding, trapped, medical need)',
    regionLabel: 'Village / Area Name',
    peopleLabel: 'Total People',
    vulnerableLabel: 'Elderly / Infants / Injured',
    suppliesLabel: 'Select Needed Supplies',
    shareLocation: 'Share GPS Location (Permission Required)',
    uploadPhoto: 'Attach Photo (Optional)',
    recordVoice: 'Record Voice SOS',
    stopVoice: 'Stop Recording',
    submitSos: 'SEND EMERGENCY SOS',
    offlineMode: 'Low-Bandwidth / Offline Queue Mode',
    offlineBanner: 'OFFLINE CACHED DATA: Queued requests will automatically sync when connectivity returns.',
    syncQueue: 'Sync Queued Requests Now',
    trackTitle: 'Track Your SOS Status',
    trackPlaceholder: 'Enter tracking code (e.g. SOS-LK-901)',
    trackBtn: 'Check Status',
    nearbyShelters: 'Verified Nearby Relief Shelters',
    supplies: {
      water: 'Drinking Water',
      food: 'Food / Rations',
      medicine: 'Medicines',
      first_aid: 'First Aid',
      blankets: 'Blankets',
      rescue_gear: 'Rescue Boat / Gear',
      power_comms: 'Solar Light / Power',
    },
  },
  te: {
    title: 'పౌర అత్యవసర SOS సహాయ పోర్టల్',
    subtitle: 'సులభమైన అత్యవసర సహాయం. మీ ఖచ్చితమైన స్థానం బహిరంగంగా చూపబడదు.',
    oneClickSos: 'ఒక-క్లిక్ అత్యవసర SOS',
    emergencyDesc: 'మీ పరిస్థితిని వివరించండి (వరద, చిక్కుకుపోవడం, వైద్య అవసరం)',
    regionLabel: 'గ్రామం / ప్రాంతం పేరు',
    peopleLabel: 'మొత్తం వ్యక్తులు',
    vulnerableLabel: 'వృద్ధులు / పిల్లలు / గాయపడినవారు',
    suppliesLabel: 'అవసరమైన సామాగ్రిని ఎంచుకోండి',
    shareLocation: 'GPS స్థానం పంచుకోండి (అనుమతి అవసరం)',
    uploadPhoto: 'ఫోటో జతచేయండి (ఐచ్ఛికం)',
    recordVoice: 'వాయిస్ సందేశం రికార్డ్ చేయండి',
    stopVoice: 'రికార్డింగ్ ఆపండి',
    submitSos: 'అత్యవసర SOS పంపండి',
    offlineMode: 'తక్కువ నెట్‌వర్క్ / ఆఫ్‌లైన్ మోడ్',
    offlineBanner: 'ఆఫ్‌లైన్ క్యాష్ డేటా: నెట్‌వర్క్ వచ్చిన వెంటనే మీ అభ్యర్థనలు పంపబడతాయి.',
    syncQueue: 'క్యూలో ఉన్న SOS పంపండి',
    trackTitle: 'మీ SOS స్థితిని తనిఖీ చేయండి',
    trackPlaceholder: 'ట్రాకింగ్ కోడ్ నమోదు చేయండి (ఉదా: SOS-LK-901)',
    trackBtn: 'స్థితి చూడండి',
    nearbyShelters: 'సమీప సురక్షిత సహాయక కేంద్రాలు',
    supplies: {
      water: 'తాగునీరు',
      food: 'ఆహారం / రేషన్',
      medicine: 'మందులు',
      first_aid: 'ప్రథమ చికిత్స',
      blankets: 'దుప్పట్లు',
      rescue_gear: 'రక్షణ పడవ',
      power_comms: 'లైట్ / పవర్ బ్యాంక్',
    },
  },
  hi: {
    title: 'नागरिक आपातकालीन SOS पोर्टल',
    subtitle: 'सरल और कम नेटवर्क में चलने वाली आपातकालीन सहायता। आपका सटीक स्थान सार्वजनिक नहीं किया जाता।',
    oneClickSos: 'वन-क्लिक आपातकालीन SOS',
    emergencyDesc: 'अपनी स्थिति बताएं (बाढ़, फंसे हुए लोग, चिकित्सा आवश्यकता)',
    regionLabel: 'गाँव / क्षेत्र का नाम',
    peopleLabel: 'कुल लोग',
    vulnerableLabel: 'बुजुर्ग / शिशु / घायल',
    suppliesLabel: 'आवश्यक सामग्री चुनें',
    shareLocation: 'GPS स्थान साझा करें (अनुमति आवश्यक)',
    uploadPhoto: 'फोटो संलग्न करें (वैकल्पिक)',
    recordVoice: 'आवाज़ संदेश रिकॉर्ड करें',
    stopVoice: 'रिकॉर्डिंग रोकें',
    submitSos: 'आपातकालीन SOS भेजें',
    offlineMode: 'कम-बैंडविड्थ / ऑफलाइन मोड',
    offlineBanner: 'ऑफलाइन कैश्ड डेटा: नेटवर्क आते ही लंबित अनुरोध स्वचालित रूप से सिंक होंगे।',
    syncQueue: 'लंबित SOS सिंक करें',
    trackTitle: 'अपने SOS की स्थिति देखें',
    trackPlaceholder: 'ट्रैकिंग कोड दर्ज करें (जैसे SOS-LK-901)',
    trackBtn: 'स्थिति जांचें',
    nearbyShelters: 'नज़दीकी सुरक्षित राहत शिविर',
    supplies: {
      water: 'पीने का पानी',
      food: 'भोजन / राशन',
      medicine: 'दवाइयाँ',
      first_aid: 'प्राथमिक चिकित्सा',
      blankets: 'कंबल',
      rescue_gear: 'बचाव नाव / उपकरण',
      power_comms: 'सोलर लाइट / पावर',
    },
  },
};
