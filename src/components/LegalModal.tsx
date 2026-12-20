import React from 'react';
import { ShieldCheck, FileText, X } from 'lucide-react';

interface LegalModalProps {
  docType: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ docType, onClose }) => {
  if (!docType) return null;

  const isPrivacy = docType === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85dvh] rounded-3xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {isPrivacy ? (
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            ) : (
              <FileText className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            )}
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {isPrivacy ? 'गोपनीयता नीति (Privacy Policy)' : 'नियम एवं शर्तें (Terms & Conditions)'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="बंद करें"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {isPrivacy ? (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                प्रभावी तिथि: 2026–2027 · RBSE AI BOARD MASTER
              </p>
              <section className="space-y-1.5">
                <h3 className="font-bold text-slate-900 dark:text-white">1. Google लॉगिन एवं सुरक्षा</h3>
                <p>
                  यह ऐप सुरक्षित <strong>Firebase Authentication (Google OAuth)</strong> का उपयोग करता है। हम आपका Google पासवर्ड कभी भी न देखते हैं और न ही सेव करते हैं। केवल आपका नाम, प्रोफ़ाइल फ़ोटो, ईमेल पता और विशिष्ट खाता आईडी लॉगिन तथा डेटा सिंक के लिए उपयोग होती है।
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-bold text-slate-900 dark:text-white">2. निजी विद्यार्थी डेटा अलगाव</h3>
                <p>
                  प्रत्येक विद्यार्थी की अध्ययन प्रगति (पूर्ण अध्याय, मॉक टेस्ट परिणाम, नोट्स, दैनिक कार्य और अपलोड किए गए दस्तावेज़) उसके अपने निजी खाते में सुरक्षित रहती है। कोई अन्य विद्यार्थी या उपयोगकर्ता आपका निजी डेटा नहीं देख सकता।
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-bold text-slate-900 dark:text-white">3. डेटा नियंत्रण एवं हटाना</h3>
                <p>
                  आप सेटिंग्स में जाकर किसी भी समय अपना बैकअप डाउनलोड कर सकते हैं या अपनी सहेजी गई अध्ययन सामग्री रीसेट/हटा सकते हैं। आप किसी भी समय लॉग आउट कर सकते हैं।
                </p>
              </section>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                उपयोग की शर्तें · RBSE AI BOARD MASTER – कक्षा 10 (2027)
              </p>
              <section className="space-y-1.5">
                <h3 className="font-bold text-slate-900 dark:text-white">1. शैक्षणिक उद्देश्य</h3>
                <p>
                  यह ऐप राजस्थान बोर्ड (RBSE) कक्षा 10 के हिंदी माध्यम विद्यार्थियों की बोर्ड परीक्षा तैयारी में सहायता के लिए बनाया गया एक अभ्यास और अध्ययन उपकरण है।
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-bold text-slate-900 dark:text-white">2. आधिकारिक बोर्ड जानकारी</h3>
                <p>
                  हम कभी भी किसी अपलोड न किए गए आधिकारिक RBSE 2027 ब्लूप्रिंट, अंक वितरण या परीक्षा तिथि को काल्पनिक रूप से प्रस्तुत नहीं करते। AI द्वारा बनाए गए प्रश्न, नोट्स और PYQ विश्लेषण केवल अभ्यास हेतु हैं — किसी प्रश्न के परीक्षा में आने की गारंटी नहीं है।
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-bold text-slate-900 dark:text-white">3. खाता ज़िम्मेदारी</h3>
                <p>
                  कृपया केवल अपने मान्य Google खाते से लॉगिन करें और किसी अन्य के साथ अपना खाता साझा न करें। अपलोड किए गए PDF केवल आपके व्यक्तिगत अध्ययन हेतु उपयोग किए जाते हैं।
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
          >
            समझ गया / बंद करें
          </button>
        </div>
      </div>
    </div>
  );
};
