const translations = new Map(Object.entries({
  "Hisab Barabar — Your money, in balance": "हिसाब बराबर — आपके पैसों का सही हिसाब",
  "A thoughtful personal finance companion for shared expenses, everyday spending, and saving goals.": "साझा खर्च, रोज़मर्रा के लेन-देन और बचत लक्ष्यों के लिए आपका वित्तीय साथी।",
  "Open settings": "सेटिंग्स खोलें",
  "Home": "होम",
  "Groups": "समूह",
  "Spending": "खर्च",
  "Goals": "लक्ष्य",
  "Settings": "सेटिंग्स",
  "Close": "बंद करें",
  "Keep shared expenses fair, daily spending clear, and your plans growing.": "साझा खर्च निष्पक्ष रखें, रोज़मर्रा का खर्च स्पष्ट रखें और अपने लक्ष्यों को आगे बढ़ाएँ।",
  "Trips and groups": "यात्राएँ और समूह",
  "Open a group to review its balance.": "बैलेंस देखने के लिए समूह खोलें।",
  "Recent activity": "हाल की गतिविधि",
  "Your latest shared and personal entries.": "आपके हाल के साझा और निजी लेन-देन।",
  "Your recent expenses and income will appear here.": "आपके हाल के खर्च और आय यहाँ दिखेंगे।",
  "TRIPS & HANGOUTS": "यात्राएँ और मिलन",
  "Make every rupee count": "हर रुपये का सही हिसाब रखें",
  "Share costs clearly and settle up fairly.": "खर्च साफ़ बाँटें और आसानी से हिसाब चुकाएँ।",
  "Trips & groups": "यात्राएँ और समूह",
  "Keep each group's spending separate": "हर समूह का खर्च अलग रखें",
  "Choose a trip or group": "यात्रा या समूह चुनें",
  "New Trip": "नई यात्रा",
  "Delete current trip": "मौजूदा यात्रा हटाएँ",
  "Add an expense": "खर्च जोड़ें",
  "Record the bill and choose how to share it.": "खर्च दर्ज करें और बाँटने का तरीका चुनें।",
  "What was it for?": "यह किसलिए था?",
  "Dinner, cab, groceries…": "खाना, टैक्सी, किराने का सामान…",
  "Paid by": "भुगतानकर्ता",
  "Date": "तारीख",
  "Split mode": "बाँटने का तरीका",
  "Equal": "बराबर",
  "Exact amounts": "सटीक राशि",
  "Percentages": "प्रतिशत",
  "Shares": "हिस्से",
  "Shared between": "इनके बीच बाँटें",
  "Add expense": "खर्च जोड़ें",
  "Your people": "आपके लोग",
  "Settle up": "हिसाब चुकाएँ",
  "Who pays whom to square things?": "कौन किसे भुगतान करेगा?",
  "Your balance in this trip": "इस यात्रा में आपका बकाया",
  "You owe": "आपको देना है",
  "You get": "आपको मिलना है",
  "Mark as paid": "भुगतान दर्ज करें",
  "Payment history": "भुगतान इतिहास",
  "Recorded payments will appear here.": "दर्ज किए गए भुगतान यहाँ दिखेंगे।",
  "Copy WhatsApp summary": "WhatsApp सारांश कॉपी करें",
  "Expense history": "खर्च का इतिहास",
  "Filter, search, or export": "फ़िल्टर करें, खोजें या निर्यात करें",
  "Month": "महीना",
  "Export CSV": "CSV निर्यात करें",
  "Edit": "बदलें",
  "Delete": "हटाएँ",
  "VOICE + SMART TRACKING": "आवाज़ और आसान हिसाब",
  "Private on this device": "इस डिवाइस पर निजी",
  "DAILY SAFE-TO-SPEND": "आज का सुरक्षित खर्च",
  "Monthly budget": "मासिक बजट",
  "Add a transaction": "लेन-देन जोड़ें",
  "Say it naturally or enter it yourself.": "बोलकर या खुद लिखकर दर्ज करें।",
  "Speak a transaction": "लेन-देन बोलें",
  "Voice language": "आवाज़ की भाषा",
  "Ready for voice input.": "आवाज़ सुनने के लिए तैयार।",
  "Listening... Speak now": "सुन रहे हैं... अब बोलें",
  "Description": "विवरण",
  "e.g. Chai with friends": "जैसे दोस्तों के साथ चाय",
  "Amount": "राशि",
  "Category": "श्रेणी",
  "Type": "प्रकार",
  "Expense": "खर्च",
  "Income": "आय",
  "Save transaction": "लेन-देन सहेजें",
  "Quick add": "झटपट जोड़ें",
  "My Quick-Add Chips": "मेरे झटपट बटन",
  "Add Preset": "बटन जोड़ें",
  "Categories": "श्रेणियाँ",
  "Manage Categories": "श्रेणियाँ व्यवस्थित करें",
  "Paste UPI / bank SMS": "UPI / बैंक SMS चिपकाएँ",
  "Selected month's income and expenses": "चुने हुए महीने की आय और खर्च",
  "Total income": "कुल आय",
  "Total expenses": "कुल खर्च",
  "Browse and search this month's personal transactions.": "इस महीने के निजी लेन-देन देखें और खोजें।",
  "Expense breakdown": "खर्च का ब्योरा",
  "Expenses recorded this month.": "इस महीने दर्ज खर्च।",
  "Add expenses to see your breakdown.": "ब्योरा देखने के लिए खर्च जोड़ें।",
  "Income breakdown": "आय का ब्योरा",
  "Income recorded this month.": "इस महीने दर्ज आय।",
  "Add income to see your breakdown.": "ब्योरा देखने के लिए आय जोड़ें।",
  "SAVINGS & WEALTH BUILDER": "बचत और संपत्ति",
  "Privacy": "गोपनीयता",
  "Privacy notice": "गोपनीयता सूचना",
  "Back to app": "ऐप पर लौटें",
  "Backups and device access": "बैकअप और डिवाइस तक पहुँच",
  "Offline use": "ऑफ़लाइन उपयोग",
  "Voice and pasted messages": "आवाज़ और चिपकाए गए संदेश",
  "External apps": "बाहरी ऐप",
  "This app stores trips, people, expenses, payments, budgets, goals, and settings in this browser using the": "यह ऐप यात्राएँ, लोग, खर्च, भुगतान, बजट, लक्ष्य और सेटिंग्स इसी ब्राउज़र में इस कुंजी से सहेजता है:",
  "localStorage key": "localStorage कुंजी",
  "The app does not create an account or send these records to a Hisab Barabar server.": "ऐप खाता नहीं बनाता और ये रिकॉर्ड Hisab Barabar सर्वर पर नहीं भेजता।",
  "Backup export creates a file on your device.": "बैकअप निर्यात करने पर आपके डिवाइस में फ़ाइल बनती है।",
  "Import replaces the current local app data after your confirmation.": "पुष्टि के बाद आयात मौजूदा स्थानीय ऐप डेटा बदल देता है।",
  "Anyone who can access your unlocked browser profile may also be able to access its saved data.": "आपके अनलॉक ब्राउज़र प्रोफ़ाइल तक पहुँच रखने वाला कोई भी व्यक्ति सहेजा डेटा देख सकता है।",
  "Use Settings to export a backup or reset local data when appropriate.": "ज़रूरत पड़ने पर सेटिंग्स से बैकअप निर्यात करें या स्थानीय डेटा रीसेट करें।",
  "The service worker caches application files so the app can open offline.": "ऐप ऑफ़लाइन खुल सके, इसलिए सर्विस वर्कर ऐप फ़ाइलें कैश करता है।",
  "It does not sync or upload your financial records.": "यह आपके वित्तीय रिकॉर्ड सिंक या अपलोड नहीं करता।",
  "Clearing browser site data removes local records; keep a backup if you need one.": "ब्राउज़र साइट डेटा मिटाने पर स्थानीय रिकॉर्ड हट जाते हैं; ज़रूरत हो तो बैकअप रखें।",
  "Voice entry uses your browser's speech-recognition feature after you press the microphone button.": "माइक्रोफ़ोन बटन दबाने के बाद आवाज़ दर्ज करने के लिए ब्राउज़र की वाक्-पहचान सुविधा उपयोग होती है।",
  "Browser and operating-system providers may process audio under their own privacy practices; availability and handling vary by device.": "ब्राउज़र और ऑपरेटिंग सिस्टम प्रदाता अपनी गोपनीयता नीतियों के अनुसार ऑडियो संसाधित कर सकते हैं; सुविधा और डेटा प्रबंधन डिवाइस के अनुसार बदलता है।",
  "Pasted bank or UPI messages are parsed in the app and are not sent to a Hisab Barabar server.": "चिपकाए गए बैंक या UPI संदेश ऐप में पढ़े जाते हैं और Hisab Barabar सर्वर पर नहीं भेजे जाते।",
  "UPI payment links are handed to a payment app you choose.": "UPI भुगतान लिंक आपके चुने हुए भुगतान ऐप में खुलते हैं।",
  "Check the recipient and amount in that app before confirming a payment.": "भुगतान की पुष्टि से पहले उस ऐप में प्राप्तकर्ता और राशि जाँचें।",
  "Hisab Barabar has no cloud sync configured.": "Hisab Barabar में क्लाउड सिंक सेट नहीं है।",
  "You control backups and any sharing from your device.": "बैकअप और डिवाइस से होने वाली साझेदारी आपके नियंत्रण में है।",
  "Grow steadily": "धीरे-धीरे बढ़ाएँ",
  "Small steps, big plans": "छोटे कदम, बड़े लक्ष्य",
  "Monthly budget split": "मासिक बजट का बँटवारा",
  "A flexible plan for your monthly take-home.": "मासिक आय के लिए अपनी सुविधानुसार योजना बनाएँ।",
  "Monthly take-home income (INR)": "मासिक आय (INR)",
  "Choose your percentages below. The defaults are 50 / 30 / 20.": "नीचे प्रतिशत चुनें। डिफ़ॉल्ट बँटवारा 50 / 30 / 20 है।",
  "Needs (%)": "ज़रूरतें (%)",
  "Wants (%)": "इच्छाएँ (%)",
  "Savings (%)": "बचत (%)",
  "Save budget split": "बजट बाँट सहेजें",
  "Needs": "ज़रूरतें",
  "Wants": "इच्छाएँ",
  "Savings & investing": "बचत और निवेश",
  "Step-up SIP calculator": "बढ़ती SIP कैलकुलेटर",
  "See how consistent investing can build over time.": "नियमित निवेश से समय के साथ बढ़त देखें।",
  "Monthly SIP (INR)": "मासिक SIP (INR)",
  "Annual step-up (%)": "सालाना बढ़ोतरी (%)",
  "Expected return (%)": "अनुमानित रिटर्न (%)",
  "Years": "वर्ष",
  "Adjust for 6% inflation": "6% महँगाई के अनुसार समायोजित करें",
  "Estimated future value": "अनुमानित भविष्य मूल्य",
  "invested": "निवेश किया",
  "Invested": "निवेश",
  "Estimated value": "अनुमानित मूल्य",
  "Start": "शुरुआत",
  "Year": "वर्ष",
  "Savings goals": "बचत लक्ष्य",
  "Make room for what matters to you.": "अपने ज़रूरी लक्ष्यों के लिए बचत करें।",
  "Goal name": "लक्ष्य का नाम",
  "New goal (e.g. Emergency Fund)": "नया लक्ष्य (जैसे आपातकालीन निधि)",
  "Goal target in rupees": "लक्ष्य राशि रुपये में",
  "Target ₹": "लक्ष्य ₹",
  "Add savings goal": "बचत लक्ष्य जोड़ें",
  "Create your first savings goal above.": "ऊपर अपना पहला बचत लक्ष्य बनाएँ।",
  "Your finances stay on this device": "आपकी वित्तीय जानकारी इसी डिवाइस पर रहती है",
  "Main navigation": "मुख्य नेविगेशन",
  "YOUR DATA, YOURS": "आपका डेटा, आपका नियंत्रण",
  "Appearance": "रूप-रंग",
  "Follow system": "सिस्टम के अनुसार",
  "Light": "हल्का",
  "Dark": "गहरा",
  "Interface language": "इंटरफ़ेस की भाषा",
  "English": "English",
  "हिन्दी": "हिन्दी",
  "Install or add to home screen": "इंस्टॉल करें या होम स्क्रीन पर जोड़ें",
  "Your records are saved locally in this browser. Keep a backup somewhere safe.": "आपका डेटा इसी ब्राउज़र में सहेजा जाता है। सुरक्षित जगह पर बैकअप रखें।",
  "Export Backup (.json)": "बैकअप निर्यात करें (.json)",
  "Import Backup (.json)": "बैकअप आयात करें (.json)",
  "Download unreadable-data recovery copy": "पढ़े न जा सकने वाले डेटा की प्रति डाउनलोड करें",
  "Importing replaces all current data on this device.": "आयात करने पर इस डिवाइस का मौजूदा डेटा बदल जाएगा।",
  "Reset data": "डेटा रीसेट करें",
  "TRIPS & GROUPS": "यात्राएँ और समूह",
  "New trip": "नई यात्रा",
  "Trip name": "यात्रा का नाम",
  "Currency": "मुद्रा",
  "Currency is locked after the first expense or payment so saved amounts are never reinterpreted.": "पहले खर्च या भुगतान के बाद मुद्रा लॉक हो जाती है, ताकि सहेजी गई राशियाँ न बदलें।",
  "Create trip": "यात्रा बनाएँ",
  "CLEAR SAVED DATA": "सहेजा डेटा मिटाएँ",
  "Reset Hisab Barabar": "हिसाब बराबर रीसेट करें",
  "Choose what to clear. You’ll be asked to confirm before anything is removed.": "क्या मिटाना है चुनें। डेटा हटाने से पहले पुष्टि माँगी जाएगी।",
  "Reset this trip": "यह यात्रा रीसेट करें",
  "Clear its people, expenses, and settlements": "लोग, खर्च और भुगतान हटाएँ",
  "Reset all app data": "ऐप का सारा डेटा रीसेट करें",
  "Clear all trips, personal records, and settings": "सभी यात्राएँ, निजी रिकॉर्ड और सेटिंग्स हटाएँ",
  "PLEASE CONFIRM": "कृपया पुष्टि करें",
  "Are you sure?": "क्या आप निश्चित हैं?",
  "Cancel": "रद्द करें",
  "Continue": "जारी रखें",
  "A QUICK START": "जल्दी शुरुआत",
  "Set up your first group": "अपना पहला समूह बनाएँ",
  "Three quick steps. You can skip setup and start with personal spending.": "तीन आसान चरण। इसे छोड़कर निजी खर्च से शुरू कर सकते हैं।",
  "Trip or group name": "यात्रा या समूह का नाम",
  "Weekend away": "सप्ताहांत की यात्रा",
  "Your name": "आपका नाम",
  "Friends": "दोस्त",
  "Optional — add names separated by commas or new lines.": "वैकल्पिक — नाम कॉमा या नई पंक्ति से अलग करें।",
  "Asha, Ravi": "आशा, रवि",
  "Back": "पीछे",
  "Finish": "पूरा करें",
  "Skip setup": "सेटअप छोड़ें",
  "QUICK ADD": "झटपट जोड़ें",
  "Save expense": "खर्च सहेजें",
  "More options": "और विकल्प",
  "Save as": "इस रूप में सहेजें",
  "Trip expense": "यात्रा का खर्च",
  "Personal spending": "निजी खर्च",
  "Split equally among everyone in the selected group.": "चुने हुए समूह के सभी लोगों में बराबर बाँटें।",
  "INSTALL THE APP": "ऐप इंस्टॉल करें",
  "If an install prompt is not available, use your browser menu:": "इंस्टॉल विकल्प न दिखे तो ब्राउज़र मेन्यू खोलें:",
  "Open the browser menu.": "ब्राउज़र मेन्यू खोलें।",
  "Tap “Install app” or “Add to Home screen”.": "“ऐप इंस्टॉल करें” या “होम स्क्रीन पर जोड़ें” चुनें।",
  "PASTE A BANK MESSAGE": "बैंक संदेश चिपकाएँ",
  "Paste a bank or UPI SMS to review the detected transaction.": "पहचाने गए लेन-देन की जाँच के लिए बैंक या UPI SMS चिपकाएँ।",
  "Paste the transaction message": "लेन-देन का संदेश चिपकाएँ",
  "Parse message": "संदेश पढ़ें",
  "Review transaction": "लेन-देन जाँचें",
  "Manage categories": "श्रेणियाँ व्यवस्थित करें",
  "Add a custom category for expenses or income.": "खर्च या आय के लिए अपनी श्रेणी जोड़ें।",
  "Emoji or icon": "इमोजी या आइकन",
  "Expense category": "खर्च की श्रेणी",
  "Income category": "आय की श्रेणी",
  "Add Category": "श्रेणी जोड़ें",
  "Add a quick preset": "झटपट बटन जोड़ें",
  "Preset name": "बटन का नाम",
  "Preset amount (INR)": "बटन की राशि (INR)",
  "Save preset": "बटन सहेजें",
  "Record a payment": "भुगतान दर्ज करें",
  "Payment amount": "भुगतान राशि",
  "Who paid?": "किसने भुगतान किया?",
  "Who received it?": "किसे मिला?",
  "Save payment": "भुगतान सहेजें",
  "Edit expense": "खर्च बदलें",
  "Save changes": "बदलाव सहेजें",
  "Undo": "वापस लें",
  "Food": "खाना",
  "Transport": "आवागमन",
  "Shopping": "खरीदारी",
  "Housing": "घर",
  "Bills": "बिल",
  "Health": "स्वास्थ्य",
  "Entertainment": "मनोरंजन",
  "Other": "अन्य",
  "Dinner": "रात का खाना",
  "Coffee, groceries…": "कॉफ़ी, किराने का सामान…",
  "Safe to spend today": "आज सुरक्षित खर्च",
  "Set a monthly budget in Spending for a daily guide.": "दैनिक सीमा के लिए खर्च में मासिक बजट तय करें।",
  "All settled up for now.": "अभी सभी हिसाब बराबर हैं।",
  "Mark yourself in a group to see your balance.": "बैलेंस देखने के लिए समूह में खुद को चुनें।",
  "Personal": "निजी",
  "No expenses yet": "अभी कोई खर्च नहीं",
  "No trips yet": "अभी कोई यात्रा नहीं",
  "Search transactions": "लेन-देन खोजें",
  "No matching transactions.": "कोई मिलता-जुलता लेन-देन नहीं।",
  "Export": "निर्यात करें",
  "Import": "आयात करें",
  "All settled up — nice.": "सभी हिसाब बराबर — बढ़िया।",
  "This field is required.": "यह जानकारी ज़रूरी है।",
  "shared expenses": "साझा खर्च",
  "expense": "खर्च",
  "expenses": "खर्च",
  "saved": "सहेजा गया",
  "left this month": "इस महीने शेष",
  "per day": "प्रतिदिन",
  "Monthly budget exceeded by": "मासिक बजट से अधिक",
  "No transactions match your search.": "आपकी खोज से कोई लेन-देन नहीं मिला।",
  "No transactions for": "इस अवधि में कोई लेन-देन नहीं:",
  "Add people to this group to get started.": "शुरू करने के लिए इस समूह में लोगों को जोड़ें।",
  "Add friends and their optional UPI details.": "दोस्त जोड़ें और चाहें तो उनकी UPI जानकारी दें।",
  "Person's name": "व्यक्ति का नाम",
  "UPI ID (optional)": "UPI ID (वैकल्पिक)",
  "Your group starts here. Add the people sharing expenses.": "आपका समूह यहाँ से शुरू होता है। साझा खर्च करने वाले लोगों को जोड़ें।",
  "Copy WhatsApp summary": "WhatsApp सारांश कॉपी करें",
  "total": "कुल",
  "Search": "खोजें",
  "Export CSV": "CSV निर्यात करें",
  "Shared expenses for this group will appear here.": "इस समूह के साझा खर्च यहाँ दिखेंगे।",
  "You've spent": "आपने खर्च किए",
  "this month": "इस महीने",
  "Add a budget for a daily guide.": "दैनिक मार्गदर्शन के लिए बजट जोड़ें।",
  "Add your own 1-tap daily shortcuts.": "अपने रोज़ के लिए एक-टैप शॉर्टकट जोड़ें।",
  "SMART IMPORT": "स्मार्ट आयात",
  "Paste a bank SMS": "बैंक SMS चिपकाएँ",
  "We’ll look for the transaction amount and suggest a category. Nothing is sent anywhere.": "हम लेन-देन की राशि पहचानकर श्रेणी सुझाएँगे। कोई जानकारी कहीं नहीं भेजी जाएगी।",
  "UPI or bank message": "UPI या बैंक संदेश",
  "Find amount": "राशि खोजें",
  "Use this transaction": "यह लेन-देन इस्तेमाल करें",
  "PERSONALIZE YOUR TRACKING": "अपना हिसाब व्यवस्थित करें",
  "Category name": "श्रेणी का नाम",
  "Your custom categories will appear here.": "आपकी बनाई श्रेणियाँ यहाँ दिखेंगी।",
  "YOUR DAILY SHORTCUTS": "आपके रोज़ के शॉर्टकट",
  "Button label": "बटन का नाम",
  "SETTLEMENT PAYMENT": "भुगतान दर्ज करें",
  "Amount paid": "भुगतान की राशि",
  "GOAL TRANSACTION": "लक्ष्य का लेन-देन",
  "Add to goal": "लक्ष्य में जोड़ें",
  "Add savings": "बचत जोड़ें",
  "INR · Indian rupee": "INR · भारतीय रुपया",
  "USD · US dollar": "USD · अमेरिकी डॉलर",
  "EUR · Euro": "EUR · यूरो",
  "GBP · British pound": "GBP · ब्रिटिश पाउंड",
  "AED · UAE dirham": "AED · यूएई दिरहम",
  "SGD · Singapore dollar": "SGD · सिंगापुर डॉलर",
  "AUD · Australian dollar": "AUD · ऑस्ट्रेलियाई डॉलर",
  "CAD · Canadian dollar": "CAD · कनाडाई डॉलर",
  "Add Hisab Barabar": "Hisab Barabar ऐप जोड़ें",
  "On iPhone or iPad, tap Share in Safari, then “Add to Home Screen”.": "iPhone या iPad पर Safari में Share दबाएँ, फिर “होम स्क्रीन पर जोड़ें” चुनें।",
  "Choose an expense to split.": "बाँटने के लिए खर्च चुनें।",
  "pays": "भुगतान करते हैं",
  "paid by": "भुगतानकर्ता",
  "Trip settings": "यात्रा सेटिंग्स",
  "Mark yourself": "खुद को चुनें",
  "People": "लोग",
  "Add person": "व्यक्ति जोड़ें",
  "Add a person": "व्यक्ति जोड़ें",
  "Add": "जोड़ें",
  "Save": "सहेजें",
  "Remove": "हटाएँ",
  "Retry": "फिर कोशिश करें",
  "Select": "चुनें",
  "Payment recorded.": "भुगतान दर्ज किया गया।",
  "Transaction deleted.": "लेन-देन हटाया गया।",
  "Transaction restored.": "लेन-देन वापस लाया गया।",
  "Backup restored successfully.": "बैकअप सफलतापूर्वक बहाल हुआ।",
  "Could not restore this backup.": "यह बैकअप बहाल नहीं हो सका।",
  "Your original saved data has not been overwritten.": "आपका मूल सहेजा डेटा बदला नहीं गया है।",
  "Today": "आज",
}));

const escapedPhrases = [...translations.entries()]
  .sort(([first], [second]) => second.length - first.length)
  .map(([source, translated]) => ({
    pattern: new RegExp(`(^|[^A-Za-z])(${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=$|[^A-Za-z])`, "gi"),
    translated,
  }));
const translatedNodes = new WeakMap();
const translatedAttributes = new WeakMap();
const userContentSelector = [
  "[data-user-content]",
  ".home-list-copy strong",
  ".trip-label strong",
  ".transaction-copy strong",
  ".person-details strong",
  ".person-choice",
  ".self-person",
  ".archive-person",
  ".person-avatar",
  ".person-choice",
  ".self-person",
  ".archive-person",
  ".person-avatar",
  ".settlement-copy strong",
  ".goal-details strong",
  ".custom-category-label",
  ".custom-quick-chip",
  "#group-select option",
  "#split-paid-by option",
  "#quick-add-payer option",
  "#language-mode option",
].join(",");

let language = "en";
let observer;
let pageTitle;

function isUserContent(element) {
  return Boolean(element?.closest(userContentSelector));
}

function translateText(value) {
  if (language !== "hi" || !value) return value;
  return escapedPhrases.reduce((text, { pattern, translated }) => (
    text.replace(pattern, (_match, prefix) => `${prefix}${translated}`)
  ), value);
}

function translateNode(node) {
  if (!node.nodeValue || isUserContent(node.parentElement)) return;
  let record = translatedNodes.get(node);
  if (!record || node.nodeValue !== record.output) {
    record = { source: node.nodeValue, output: node.nodeValue };
    translatedNodes.set(node, record);
  }
  const next = translateText(record.source);
  if (next !== node.nodeValue) node.nodeValue = next;
  record.output = next;
}

function translateAttribute(element, attribute) {
  if (isUserContent(element)) return;
  let records = translatedAttributes.get(element);
  if (!records) {
    records = new Map();
    translatedAttributes.set(element, records);
  }
  const current = element.getAttribute(attribute);
  let record = records.get(attribute);
  if (!record || current !== record.output) {
    record = { source: current, output: current };
    records.set(attribute, record);
  }
  const next = translateText(record.source);
  if (next !== current) element.setAttribute(attribute, next);
  record.output = next;
}

export function applyTranslations(root = document.documentElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) translateNode(node);

  root.querySelectorAll?.("[placeholder], [aria-label], [title]").forEach((element) => {
    ["placeholder", "aria-label", "title"].forEach((attribute) => {
      if (element.hasAttribute(attribute)) translateAttribute(element, attribute);
    });
  });
  if (root === document.documentElement) {
    pageTitle ||= document.title;
    const translatedTitle = translateText(pageTitle);
    if (document.title !== translatedTitle) document.title = translatedTitle;
    const description = document.querySelector('meta[name="description"]');
    if (description) translateAttribute(description, "content");
  }
}

export function setLanguage(nextLanguage) {
  language = nextLanguage === "hi" ? "hi" : "en";
  document.documentElement.lang = language;
  applyTranslations();
  if (!observer) {
    observer = new MutationObserver(() => applyTranslations());
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  }
  document.dispatchEvent(new CustomEvent("hisabbarabar:languagechange", { detail: { language } }));
}

export function getLanguage() {
  return language;
}

export { translateText };
