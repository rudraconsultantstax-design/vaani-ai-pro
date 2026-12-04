// Shared answers for the chat widget and the Vercel endpoint when the model is unavailable.
(function () {
  const replies = {
    "GSTR-3B due date?": "GSTR-3B ki due date monthly filers ke liye agle month ki 20 tarikh hai. QRMP filers 22 ya 24 tarikh par file karte hain, state group ke hisaab se.",
    "Pricing plans": "TCC ke paanch plans hain: Foundation Lite Rs 29,999 per year, Foundation Shield Rs 54,999, Compliance Control Rs 1,14,999, Financial Armour Rs 2,19,999, Governance Suite Rs 2,99,999. Kaunsa scope suit karta hai aapko?",
    "Digital marketing": "Hum Google Business Profile, Google Ads, Social Media, SEO, website development aur launch campaigns handle karte hain. Pricing project-wise customised hoti hai. Aap kaunsa goal target kar rahe hain?",
    "Book consultation": "Consultation book karne ke liye neeche Contact The Consulting Crew link kholen. Wahan se team ko apni enquiry bhej sakte hain.",
  };
  const contact = "Is sawal ka jawab dene ke liye team ki madad chahiye. Neeche Contact The Consulting Crew link se apni enquiry bhejein.";
  function lookup(message) {
    return Object.hasOwn(replies, message) ? replies[message] : null;
  }
  const answers = { lookup, contact };
  if (typeof module === 'object' && module.exports) module.exports = answers;
  if (typeof window !== 'undefined') window.VaaniChatReplies = answers;
})();
