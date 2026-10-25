import * as React from 'react'

import { prefsStore, type Language } from '@/lib/prefs'

/**
 * Lightweight UI language layer.
 *
 * The app ships with English copy and a conversational Nepali dictionary. The
 * dictionary is keyed by the English text itself, so components keep their
 * readable defaults and simply fall back to English when a phrase has not been
 * translated yet. That keeps the translation work incremental and prevents a
 * missing key from blanking out the interface.
 */
const NE: Record<string, string> = {
  // Navigation and page names
  Dashboard: 'ड्यासबोर्ड',
  Collections: 'दूध संकलन',
  Deliveries: 'डेलिभरी',
  Production: 'उत्पादन',
  Inventory: 'स्टक',
  Sales: 'बिक्री',
  Payments: 'भुक्तानी',
  Expenses: 'खर्च',
  Customers: 'ग्राहक',
  Farmers: 'किसान',
  Products: 'सामान',
  Reports: 'रिपोर्ट',
  'Audit log': 'गतिविधि',
  Settings: 'सेटिङ',
  Users: 'प्रयोगकर्ता',
  Overview: 'एक नजरमा',
  Operations: 'दैनिक काम',
  Commerce: 'कारोबार',
  Directory: 'जानकारी',
  Insight: 'विश्लेषण',
  Administration: 'व्यवस्थापन',
  'Daily deliveries': 'दैनिक डेलिभरी',
  'Delivery register': 'डेलिभरी रजिस्टर',
  'Milk collections': 'दूध संकलन',
  'Page not found': 'पृष्ठ भेटिएन',
  'Back to dashboard': 'ड्यासबोर्डमा फर्कनुहोस्',

  // Primary actions
  'New customer': 'नयाँ ग्राहक',
  'New farmer': 'नयाँ किसान',
  'New product': 'नयाँ सामान',
  'New collection': 'नयाँ संकलन',
  'Record payment': 'भुक्तानी लेख्नुहोस्',
  'Record expense': 'खर्च लेख्नुहोस्',
  'New batch': 'नयाँ ब्याच',
  'Adjust stock': 'स्टक मिलाउनुहोस्',
  'New invoice': 'नयाँ बिल',
  'New user': 'नयाँ प्रयोगकर्ता',
  'Add product': 'सामान थप्नुहोस्',
  'Add to register': 'रजिस्टरमा थप्नुहोस्',
  'Confirm register': 'रजिस्टर पक्का गर्नुहोस्',
  'Correct register': 'रजिस्टर सुधार्नुहोस्',
  'Manage regulars': 'नियमित ग्राहक',
  'Set as usual': 'सधैंको मात्रा',
  'Revert to usual': 'सधैंको मात्रामा फर्काउनुहोस्',
  'Remove extra product': 'थप सामान हटाउनुहोस्',
  'Discard draft': 'ड्राफ्ट हटाउनुहोस्',
  'Clear filters': 'फिल्टर हटाउनुहोस्',
  'Export CSV': 'CSV डाउनलोड',
  'Save changes': 'परिवर्तन सेभ गर्नुहोस्',
  Save: 'सेभ गर्नुहोस्',
  'Saving…': 'सेभ हुँदैछ…',
  Cancel: 'रद्द गर्नुहोस्',
  Reset: 'रिसेट',
  Close: 'बन्द गर्नुहोस्',
  Delete: 'हटाउनुहोस्',
  Remove: 'हटाउनुहोस्',
  Edit: 'सम्पादन',
  Add: 'थप्नुहोस्',
  Create: 'बनाउनुहोस्',
  Update: 'अपडेट गर्नुहोस्',
  Confirm: 'पक्का गर्नुहोस्',
  Continue: 'अगाडि बढ्नुहोस्',
  'View all': 'सबै हेर्नुहोस्',
  'View details': 'विवरण हेर्नुहोस्',
  View: 'हेर्नुहोस्',
  Back: 'फर्कनुहोस्',
  Next: 'अर्को',
  Previous: 'अघिल्लो',
  Retry: 'फेरि प्रयास',
  Refresh: 'रिफ्रेस',
  Search: 'खोज्नुहोस्',
  'Search…': 'खोज्नुहोस्…',
  Skip: 'छोड्नुहोस्',
  Restore: 'फर्काउनुहोस्',
  Complete: 'पूरा गर्नुहोस्',
  Reverse: 'उल्टाउनुहोस्',
  Deactivate: 'निष्क्रिय गर्नुहोस्',
  Activate: 'सक्रिय गर्नुहोस्',
  Done: 'भयो',
  Apply: 'लागू गर्नुहोस्',
  Clear: 'खाली गर्नुहोस्',

  // Shared labels
  Date: 'मिति',
  Time: 'समय',
  Amount: 'रकम',
  Total: 'जम्मा',
  Customer: 'ग्राहक',
  Farmer: 'किसान',
  Product: 'सामान',
  Quantity: 'मात्रा',
  Qty: 'मात्रा',
  'Qty (L)': 'मात्रा (लि)',
  Price: 'मूल्य',
  Rate: 'दर',
  'Rate / L': 'दर / लि',
  Unit: 'इकाइ',
  Description: 'विवरण',
  Category: 'श्रेणी',
  Type: 'प्रकार',
  Method: 'तरिका',
  Balance: 'बाँकी',
  Payment: 'भुक्तानी',
  Invoice: 'बिल',
  Receipt: 'रसिद',
  Expense: 'खर्च',
  Sale: 'बिक्री',
  Stock: 'स्टक',
  'On hand': 'स्टकमा',
  'Total cost': 'कुल लागत',
  Revenue: 'आम्दानी',
  Profit: 'नाफा',
  Loss: 'नोक्सान',
  Reason: 'कारण',
  Status: 'स्थिति',
  Role: 'भूमिका',
  Email: 'इमेल',
  Password: 'पासवर्ड',
  Name: 'नाम',
  Phone: 'फोन',
  Address: 'ठेगाना',
  Village: 'गाउँ',
  Notes: 'नोट',
  Active: 'सक्रिय',
  Inactive: 'निष्क्रिय',
  Draft: 'ड्राफ्ट',
  Completed: 'पूरा भयो',
  Reversed: 'उल्टाइयो',
  Paid: 'तिरियो',
  Unpaid: 'नतिरिएको',
  Partial: 'आंशिक',
  Cash: 'नगद',
  Credit: 'उधारो',
  Morning: 'बिहान',
  Evening: 'साँझ',
  Today: 'आज',
  Usual: 'सधैंको',
  Changed: 'परिवर्तन',
  Delivered: 'पुर्‍याइयो',
  'Not delivered': 'पुर्‍याइएन',
  Skipped: 'छोडियो',
  Extra: 'थप',
  Items: 'सामान',
  'Expected revenue': 'अनुमानित आम्दानी',
  'Only changes': 'परिवर्तन मात्र',
  Changes: 'परिवर्तन',
  admin: 'एडमिन',
  staff: 'स्टाफ',
  posted: 'पोस्ट भयो',
  draft: 'ड्राफ्ट',
  completed: 'पूरा भयो',
  reversed: 'उल्टाइयो',
  active: 'सक्रिय',
  inactive: 'निष्क्रिय',
  paid: 'तिरियो',
  partial: 'आंशिक',
  Low: 'कम',
  'At or below reorder level': 'रिअर्डर स्तरमा वा त्यसभन्दा तल',
  entry: 'प्रविष्टि',
  purchase: 'खरिद',
  'production in': 'उत्पादनबाट आएको',
  'return in': 'फिर्ता आएको',
  reversal: 'उल्टाइएको',
  adjustment: 'मिलाइएको',
  spoilage: 'नष्ट भएको',

  // Table / feedback
  'Nothing to show': 'देखाउन केही छैन',
  'No results': 'कुनै नतिजा भेटिएन',
  'No matches found.': 'केही भेटिएन।',
  'Loading…': 'लोड हुँदैछ…',
  'Loading configuration…': 'लोड हुँदैछ…',
  Updating: 'अपडेट हुँदैछ',
  Rows: 'पंक्ति',
  Columns: 'स्तम्भ',
  'Visible columns': 'देखिने स्तम्भ',
  'Something went wrong': 'केही गडबड भयो',
  'An unexpected error occurred. Please try again.': 'अप्रत्याशित समस्या आयो। फेरि प्रयास गर्नुहोस्।',
  'Could not load settings': 'सेटिङ लोड हुन सकेन',
  'Could not load the delivery register': 'डेलिभरी रजिस्टर लोड हुन सकेन',

  // Account and preferences
  'Sign in': 'साइन इन',
  'Sign out': 'साइन आउट',
  'Change password': 'पासवर्ड परिवर्तन',
  'Display preferences': 'देखावट सेटिङ',
  'Account menu': 'खाता मेनु',
  'Open navigation': 'मेनु खोल्नुहोस्',
  'Search or jump to…': 'खोज्नुहोस् वा सिधै जानुहोस्…',
  'Business date': 'आजको मिति',
  'Dairy operations': 'डेयरी व्यवस्थापन',
  Collapse: 'साँघुरो गर्नुहोस्',
  'Expand sidebar': 'साइडबार खोल्नुहोस्',
  'Collapse sidebar': 'साइडबार बन्द गर्नुहोस्',
  Navigation: 'मेनु',
  Home: 'गृहपृष्ठ',
  Theme: 'थिम',
  Light: 'उज्यालो',
  Dark: 'अँध्यारो',
  System: 'सिस्टम',
  'Table density': 'तालिकाको आकार',
  Compact: 'साँघुरो',
  Comfortable: 'फराकिलो',
  Language: 'भाषा',
  'App language': 'एपको भाषा',
  'Choose the language you want to use.':
    'तपाईंले चलाउन चाहनुभएको भाषा छान्नुहोस्।',
  'This changes the app on this device only.':
    'यो परिवर्तन यही डिभाइसमा मात्र लागू हुन्छ।',

  // Settings
  'Business profile': 'व्यवसायको विवरण',
  'Business name': 'व्यवसायको नाम',
  Currency: 'मुद्रा',
  'Financial year starts': 'आर्थिक वर्ष सुरु हुने महिना',
  'Default milk rate': 'दूधको सामान्य दर',
  'Raw milk product': 'कच्चा दूधको सामान',
  'Low-stock alerts': 'स्टक कम भएको चेतावनी',
  'Access & security': 'पहुँच र सुरक्षा',
  'Signed in as': 'लगइन गरिएको',
  'Your account details and sign-in credentials.': 'तपाईंको खाता र लगइन विवरण।',
  'Additional settings': 'थप सेटिङ',
  'Only administrators can change the settings.':
    'सेटिङ परिवर्तन गर्न सक्ने अधिकार प्रशासकलाई मात्र छ।',
  'All changes saved.': 'सबै परिवर्तन सेभ भयो।',
  'Fix the highlighted fields to save.': 'सेभ गर्न रातो देखिएका फिल्ड ठीक गर्नुहोस्।',
  'None — disable stock intake': 'कुनै छैन',
  'Choose a product': 'सामान छान्नुहोस्',
  'Search products…': 'सामान खोज्नुहोस्…',
  'No products match.': 'कुनै सामान भेटिएन।',

  // Login
  'Use your workspace credentials to continue.':
    'जारी राख्न आफ्नो लगइन विवरण प्रयोग गर्नुहोस्।',
  'Demo workspace': 'डेमो वर्कस्पेस',
  'Fill demo credentials': 'डेमो लगइन भर्नुहोस्',
  'Run the whole dairy, from gate to ledger.':
    'डेयरीको सबै हिसाब, एउटै ठाउँमा।',
  'Milk collection, fat/SNF and farmer payables':
    'दूध संकलन, फ्याट/SNF र किसानको भुक्तानी',
  'Production batches with true input cost':
    'सही लागतसहित उत्पादन ब्याच',
  'Sales, credit control and daily reconciliation':
    'बिक्री, उधारो र दैनिक मिलान',
  'Inventory traceability down to the movement':
    'स्टकको प्रत्येक movement सम्मको हिसाब',

  // Notifications
  Notifications: 'सूचना',
  'Mark all read': 'सबै पढिएको',
  'You’re all caught up': 'अहिले कुनै नयाँ सूचना छैन',
  'Low stock, credit-limit and reconciliation alerts appear here.':
    'स्टक कम, उधारो सीमा र मिलानका सूचना यहाँ देखिन्छन्।',
  Unread: 'नपढिएको',
  new: 'नयाँ',

  // Dashboard
  'Low stock': 'स्टक कम',
  'Top debtors': 'धेरै बाँकी',
  'Recent sales': 'हालका बिक्री',
  'Stock value': 'स्टकको मूल्य',
  'Total payable': 'कुल तिर्नुपर्ने',
  'Open sales': 'खुला बिक्री',
  'Over limit': 'सीमा नाघेको',
  'Stock levels are healthy': 'स्टक ठीक छ',
  'No outstanding balances': 'कसैको बाँकी छैन',
  'No sales yet': 'अहिलेसम्म बिक्री छैन',
  'Revenue by product': 'सामानअनुसार आम्दानी',
  'Operating expenses by category': 'श्रेणीअनुसार खर्च',
  'Where the spend went in this range.': 'यो अवधिमा खर्च कहाँ गयो।',

  // Deliveries
  'Delivery date': 'डेलिभरी मिति',
  'Add a one-off product': 'एक पटकको सामान थप्नुहोस्',
  'Add a product to the register': 'रजिस्टरमा सामान थप्नुहोस्',
  'Regular delivery customers': 'नियमित डेलिभरी ग्राहक',
  'Change usual daily quantity': 'सधैंको दैनिक मात्रा परिवर्तन',
  'No regular customers yet': 'अहिले नियमित ग्राहक छैनन्',
  'No customers match': 'कुनै ग्राहक भेटिएन',
  'Search customer or product…': 'ग्राहक वा सामान खोज्नुहोस्…',
  'Choose customer': 'ग्राहक छान्नुहोस्',
  'Choose product': 'सामान छान्नुहोस्',
  'Usual qty': 'सधैंको मात्रा',
  Paused: 'रोकिएको',
  Expected: 'अनुमानित',
  'Optional — stored with the register.': 'चाहिएमा मात्र लेख्नुहोस्।',
  'A customer can have several products in one shift.':
    'एक ग्राहकले एउटै शिफ्टमा धेरै सामान लिन सक्छ।',
  'Decimal quantities such as 0.5 or 1.5 are supported.':
    '०.५ वा १.५ जस्तो दशमलव मात्रा पनि लेख्न सकिन्छ।',
  'Try a different search or turn off “Only changes”.':
    'अर्को शब्दले खोज्नुहोस् वा “परिवर्तन मात्र” बन्द गर्नुहोस्।',
  'Add the customers who receive a standing delivery. Their usual quantity will pre-fill every register.':
    'नियमित डेलिभरी लिने ग्राहक थप्नुहोस्। तिनको सधैंको मात्रा रजिस्टरमा आफैं आउनेछ।',

  // Dashboard details
  'Sales today': 'आजको बिक्री',
  'Gross profit today': 'आजको कुल नाफा',
  'Milk collected today': 'आज संकलित दूध',
  Receivables: 'लिनुपर्ने',
  Payables: 'तिर्नुपर्ने',
  'Inventory value': 'स्टकको मूल्य',
  'Outstanding from customers': 'ग्राहकबाट लिनुपर्ने',
  'Outstanding to farmers': 'किसानलाई तिर्नुपर्ने',
  'Net {net} after expenses': 'खर्चपछि नाफा {net}',
  '{count} invoices today': 'आज {count} बिल',
  '{count} collections · {cost} payable': '{count} संकलन · {cost} तिर्नुपर्ने',
  '{count} products · {low} low': '{count} सामान · {low} स्टक कम',
  'The page you were looking for doesn’t exist or has moved.':
    'तपाईंले खोज्नुभएको पृष्ठ भेटिएन वा सरेको छ।',

  // Settings copy
  'Your business identity and money settings.': 'व्यवसायको नाम र पैसासम्बन्धी सेटिङ।',
  'Defaults for milk collection and stock.': 'दूध संकलन र स्टकका सामान्य सेटिङ।',
  'Printed on invoices and reports.': 'बिल र रिपोर्टमा देखिन्छ।',
  'Currency used across the app.': 'एपभर प्रयोग हुने मुद्रा।',
  'First month of your financial year.': 'आर्थिक वर्षको पहिलो महिना।',
  'Used when a farmer has no special rate.': 'किसानको छुट्टै दर नभए यही दर प्रयोग हुन्छ।',
  'Product used for milk collections.': 'दूध संकलनका लागि प्रयोग हुने सामान।',
  'Show a warning when stock is low.': 'स्टक कम हुँदा चेतावनी देखाउनुहोस्।',
  'Change the password used to sign in to this account.':
    'यो खातामा लगइन गर्ने पासवर्ड परिवर्तन गर्नुहोस्।',
  'Current password': 'अहिलेको पासवर्ड',
  'New password': 'नयाँ पासवर्ड',
  'Confirm new password': 'नयाँ पासवर्ड फेरि',
  'At least 8 characters.': 'कम्तीमा ८ अक्षर।',
  'Enter at least 2 characters.': 'कम्तीमा २ अक्षर लेख्नुहोस्।',
  'Keep it under 120 characters.': '१२० अक्षरभित्र राख्नुहोस्।',
  'Enter a rate.': 'दर लेख्नुहोस्।',
  'Enter a valid number.': 'सही संख्या लेख्नुहोस्।',
  'Rate must be greater than zero.': 'दर शून्यभन्दा बढी हुनुपर्छ।',
  'Password changed.': 'पासवर्ड परिवर्तन भयो।',
  'Only administrators can change these settings. The current configuration is shown read-only.':
    'सेटिङ परिवर्तन गर्न सक्ने अधिकार प्रशासकलाई मात्र छ। अहिलेको सेटिङ मात्र हेर्न सकिन्छ।',

  // Delivery details
  'Delivery shift': 'डेलिभरी शिफ्ट',
  'Search customers or products': 'ग्राहक वा सामान खोज्नुहोस्',
  'Dismiss error': 'त्रुटि हटाउनुहोस्',
  Actions: 'काम',
  'At the saved price of each product': 'हरेक सामानको सुरक्षित मूल्यअनुसार',
  'All {count} regulars delivered': 'सबै {count} नियमित ग्राहकलाई पुर्‍याइयो',
  '{count} fully skipped this {shift}': '{count} ग्राहक यो {shift} पूरा छुटे',
  '{count} item across all products': 'सबै सामान गरेर {count} वस्तु',
  '{count} items across all products': 'सबै सामान गरेर {count} वस्तु',
  '{count} changed · {count2} extra': '{count} परिवर्तन · {count2} थप',
  '{count} extra product added': '{count} थप सामान थपियो',
  '{count} extra products added': '{count} थप सामान थपियो',
  '{count} skipped items': '{count} वस्तु छोडियो',
  'Quantities differing from usual': 'सधैंको मात्राभन्दा फरक',
  'Nothing is saved until you confirm.': 'पक्का नगरेसम्म केही सेभ हुँदैन।',
  'Confirmed registers cannot be edited.': 'पक्का भएको रजिस्टर सम्पादन गर्न मिल्दैन।',
  'Unsaved changes are kept on this device until you confirm.':
    'पक्का नगरेसम्म परिवर्तन यही डिभाइसमा रहन्छ।',
  'Unsaved draft restored from {time}.': '{time} को ड्राफ्ट फर्काइयो।',
  'Correction mode — edit the quantities below, then record why.':
    'सुधार मोड — तलको मात्रा बदलेर कारण लेख्नुहोस्।',
  'Save correction': 'सुधार सेभ गर्नुहोस्',
  'No {shift} regulars': '{shift} को नियमित ग्राहक छैनन्',
  'Nobody is set up for a {shift} delivery. Add one, or switch the shift above.':
    '{shift} डेलिभरीका लागि कोही छैन। थप्नुहोस् वा माथिबाट शिफ्ट बदल्नुहोस्।',
  'Restore delivery': 'डेलिभरी फर्काउनुहोस्',
  'Skip today': 'आज छोड्नुहोस्',
  changed: 'परिवर्तन',
  extra: 'थप',
  'Confirmed for {date} ({shift}) by {user} · {time}':
    '{date} ({shift}) मा {user} ले पक्का गर्नुभयो · {time}',
  '{count} customers · {count2} items · {qty} · {amount} expected':
    '{count} ग्राहक · {count2} सामान · {qty} · {amount} अनुमानित',
  '{count} customers · {count2} items · {qty} · {amount}':
    '{count} ग्राहक · {count2} सामान · {qty} · {amount}',

  // Months and currencies
  January: 'जनवरी',
  February: 'फेब्रुअरी',
  March: 'मार्च',
  April: 'अप्रिल',
  May: 'मे',
  June: 'जुन',
  July: 'जुलाई',
  August: 'अगस्ट',
  September: 'सेप्टेम्बर',
  October: 'अक्टोबर',
  November: 'नोभेम्बर',
  December: 'डिसेम्बर',
  'INR · Indian Rupee': 'INR · भारतीय रुपैयाँ',
  'USD · US Dollar': 'USD · अमेरिकी डलर',
  'EUR · Euro': 'EUR · युरो',
  'GBP · Pound Sterling': 'GBP · पाउन्ड स्टर्लिङ',
  'AED · UAE Dirham': 'AED · यूएई दिरहाम',
  'KES · Kenyan Shilling': 'KES · केन्याली शिलिङ',

  // Form and dialog actions
  'Add input': 'इनपुट थप्नुहोस्',
  'Add line': 'लाइन थप्नुहोस्',
  'Create & complete': 'बनाएर पूरा गर्नुहोस्',
  'Create invoice': 'बिल बनाउनुहोस्',
  'Keep editing': 'सम्पादन जारी राख्नुहोस्',
  'Record adjustment': 'मिलान लेख्नुहोस्',
  'Save as draft': 'ड्राफ्ट सेभ गर्नुहोस्',
  'Save as usual': 'सधैंको रूपमा सेभ गर्नुहोस्',
  'Save collection': 'संकलन सेभ गर्नुहोस्',
  'Update password': 'पासवर्ड अपडेट गर्नुहोस्',

  // Filters and shared table copy
  'All statuses': 'सबै स्थिति',
  'All types': 'सबै प्रकार',
  'All categories': 'सबै श्रेणी',
  'All shifts': 'सबै शिफ्ट',
  'All products': 'सबै सामान',
  'All roles': 'सबै भूमिका',
  'Show reversed': 'उल्टाइएका देखाउनुहोस्',
  'Sort: name': 'नामअनुसार',
  'No collections in this range': 'यो अवधिमा कुनै संकलन छैन',
  'No customers match these filters': 'यी फिल्टरसँग मिल्ने ग्राहक छैनन्',
  'Credit limit': 'उधारो सीमा',
  Opening: 'सुरुको',
  Account: 'खाता',
  'Walk-in': 'हिँडेर आउने',
  'Posted': 'पोस्ट भयो',
  'SHIFT': 'शिफ्ट',
  'FAT %': 'फ्याट %',
  'Search customers…': 'ग्राहक खोज्नुहोस्…',
  'Search farmers…': 'किसान खोज्नुहोस्…',
  'Search invoices…': 'बिल खोज्नुहोस्…',
  'Search payments…': 'भुक्तानी खोज्नुहोस्…',
  'Search expenses…': 'खर्च खोज्नुहोस्…',
  'Search batches…': 'ब्याच खोज्नुहोस्…',
  'Search users…': 'प्रयोगकर्ता खोज्नुहोस्…',
  'Search movements…': 'स्टक movement खोज्नुहोस्…',

  // Quick actions
  'Quick actions': 'छिटो काम',
  'Go to': 'यहाँ जानुहोस्',
  'New milk collection': 'नयाँ दूध संकलन',
  'New sale invoice': 'नयाँ बिक्री बिल',
  'Record customer payment': 'ग्राहकको भुक्तानी लेख्नुहोस्',
  'New production batch': 'नयाँ उत्पादन ब्याच',
  'Search actions, customers, farmers, products…':
    'काम, ग्राहक, किसान वा सामान खोज्नुहोस्…',

  'Start a correction to add a product to this register':
    'सामान थप्न यो रजिस्टर सुधार्न सुरु गर्नुहोस्',
  'e.g. Hotel Blue Lagoon returned 5 L': 'जस्तै: होटल ब्लु लगुनले ५ लि. फिर्ता गर्‍यो',
  'unknown user': 'अज्ञात प्रयोगकर्ता',
  ' · corrected {count}× — {reason}': ' · {count} पटक सुधारियो — {reason}',
  '{count} items delivered': '{count} सामान पुर्‍याइयो',
  '{count} customers': '{count} ग्राहक',
  '{count} changed': '{count} परिवर्तन',
  '{count} extras': '{count} थप',
  '{count} skipped': '{count} छोडियो',
  '{shift} deliveries for {date}': '{date} को {shift} डेलिभरी',
  expected: 'अनुमानित',
  morning: 'बिहान',
  evening: 'साँझ',
  cash: 'नगद',
  credit: 'उधारो',
}

const RULES: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^(\d+) unsaved changes?$/, (m) => `${m[1]} सेभ नगरिएको परिवर्तन`],
  [/^(\d+) settings? saved$/, (m) => `${m[1]} सेटिङ सेभ भयो`],
  [/^(\d+) setting saved$/, (m) => `${m[1]} सेटिङ सेभ भयो`],
  [/^(\d+) changed$/, (m) => `${m[1]} परिवर्तन`],
  [/^(\d+) skipped$/, (m) => `${m[1]} छोडिएको`],
  [/^(\d+) extra$/, (m) => `${m[1]} थप`],
  [/^(\d+) extra products? added$/, (m) => `${m[1]} थप सामान थपियो`],
  [/^(\d+) new$/, (m) => `${m[1]} नयाँ`],
  [/^(\d+) items?$/, (m) => `${m[1]} सामान`],
  [/^(\d+) customers?$/, (m) => `${m[1]} ग्राहक`],
  [/^(\d+) products?$/, (m) => `${m[1]} सामान`],
  [/^(\d+) records?$/, (m) => `${m[1]} रेकर्ड`],
  [/^Switch to (light|dark) theme$/, (m) =>
    m[1] === 'light' ? 'उज्यालो थिममा जानुहोस्' : 'अँध्यारो थिममा जानुहोस्'],
  [/^Toggle (compact|comfortable) density$/, (m) =>
    m[1] === 'compact' ? 'साँघुरो तालिकामा जानुहोस्' : 'फराकिलो तालिकामा जानुहोस्'],
]

function translate(text: string): string {
  const key = text.replace(/\s+/g, ' ').trim()
  if (!key) return text
  const exact = NE[key]
  if (exact) return exact
  for (const [pattern, render] of RULES) {
    const match = key.match(pattern)
    if (match) return render(match)
  }
  return text
}

export interface LanguageContextValue {
  language: Language
  setLanguage: (language: Language) => void
  t: (text: string, vars?: Record<string, string | number>) => string
}

const LanguageContext = React.createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => undefined,
  t: (text) => text,
})

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const prefs = prefsStore.use()
  const language = prefs.language

  const setLanguage = React.useCallback((next: Language) => {
    prefsStore.set({ language: next })
  }, [])

  const t = React.useCallback(
    (text: string, vars?: Record<string, string | number>) => {
      let value = language === 'ne' ? translate(text) : text
      if (vars) {
        for (const [key, replacement] of Object.entries(vars)) {
          value = value.replaceAll(`{${key}}`, String(replacement))
        }
      }
      return value
    },
    [language],
  )

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language === 'ne' ? 'ne' : 'en'
    }
  }, [language])

  const value = React.useMemo<LanguageContextValue>(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(): LanguageContextValue {
  return React.useContext(LanguageContext)
}

/** Translate direct string children while leaving elements (icons, links) alone. */
export function translateNode(
  node: React.ReactNode,
  t: (text: string) => string,
): React.ReactNode {
  if (typeof node === 'string') return t(node)
  if (Array.isArray(node)) {
    return node.map((child, index) => (
      <React.Fragment key={index}>{translateNode(child, t)}</React.Fragment>
    ))
  }
  return node
}
