/* Starter board packs — fully deletable. Also exported to templates/*.json */
(function (global) {
  "use strict";
  function b(title, url, tags) { return { title: title, url: url, tags: tags || [] }; }
  var PACKS = [
    { id: "freelancer", name: "Freelancer", icon: "briefcase", color: "#cdeaff", bookmarks: [
      b("MD Omar Makki — Learn Digital Skills", "https://mdomarmakki.com", ["learn"]),
      b("Tech Makki", "https://techmakki.com", ["agency"]),
      b("Upwork", "https://www.upwork.com", ["marketplace"]),
      b("Fiverr", "https://www.fiverr.com", ["marketplace"]),
      b("Wise", "https://wise.com", ["payment"]),
      b("Payoneer", "https://www.payoneer.com", ["payment"]),
      b("Notion", "https://www.notion.so", ["productivity"]),
      b("Canva", "https://www.canva.com", ["design"])
    ]},
    { id: "seo-marketer", name: "SEO Marketer", icon: "chart", color: "#c9f2dd", bookmarks: [
      b("Google Search Console", "https://search.google.com/search-console", ["seo"]),
      b("Google Analytics", "https://analytics.google.com", ["analytics"]),
      b("PageSpeed Insights", "https://pagespeed.web.dev", ["speed"]),
      b("Ahrefs Free Tools", "https://ahrefs.com/free-seo-tools", ["seo"]),
      b("Meta Ads Manager", "https://adsmanager.facebook.com", ["ads"]),
      b("Google Ads", "https://ads.google.com", ["ads"]),
      b("ChatGPT", "https://chatgpt.com", ["ai"]),
      b("Claude", "https://claude.ai", ["ai"])
    ]},
    { id: "content-creator", name: "Content Creator", icon: "play", color: "#ffd9e2", bookmarks: [
      b("YouTube Studio", "https://studio.youtube.com", ["video"]),
      b("CapCut", "https://www.capcut.com", ["edit"]),
      b("Canva", "https://www.canva.com", ["design"]),
      b("Pexels", "https://www.pexels.com", ["stock"]),
      b("Pixabay", "https://pixabay.com", ["stock"]),
      b("TikTok", "https://www.tiktok.com", ["social"]),
      b("Instagram", "https://www.instagram.com", ["social"]),
      b("Facebook", "https://www.facebook.com", ["social"])
    ]},
    { id: "shop-owner", name: "Shop Owner", icon: "bag", color: "#ffe3c2", bookmarks: [
      b("Facebook Business Suite", "https://business.facebook.com", ["shop"]),
      b("WhatsApp Business", "https://business.whatsapp.com", ["shop"]),
      b("bKash", "https://www.bkash.com", ["payment"]),
      b("Nagad", "https://nagad.com.bd", ["payment"]),
      b("Pathao Courier", "https://pathao.com", ["courier"]),
      b("Steadfast Courier", "https://steadfast.com.bd", ["courier"]),
      b("Google Sheets", "https://sheets.google.com", ["orders"]),
      b("Canva", "https://www.canva.com", ["design"])
    ]},
    { id: "student", name: "Student", icon: "book", color: "#e4dcff", bookmarks: [
      b("Khan Academy", "https://www.khanacademy.org", ["learn"]),
      b("Coursera", "https://www.coursera.org", ["course"]),
      b("YouTube", "https://www.youtube.com", ["video"]),
      b("Wikipedia", "https://www.wikipedia.org", ["reference"]),
      b("Google Scholar", "https://scholar.google.com", ["research"]),
      b("Duolingo", "https://www.duolingo.com", ["language"]),
      b("ChatGPT", "https://chatgpt.com", ["ai"]),
      b("GitHub", "https://github.com", ["code"])
    ]}
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = PACKS;
  global.MSBM_PACKS = PACKS;
})(typeof window !== "undefined" ? window : globalThis);
